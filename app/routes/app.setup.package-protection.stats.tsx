import { json, type LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useNavigate, useNavigation } from "@remix-run/react";
import {
  BlockStack,
  Box,
  Card,
  DataTable,
  InlineStack,
  Layout,
  Page,
  Select,
  Text,
} from "@shopify/polaris";
import type { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import { useCallback, useMemo, useState } from "react";
import { GET_SHOP } from "~/graphql/admin/common/shop";
import { GET_PACKAGE_PROTECTION_ORDERS } from "~/graphql/admin/specialized/package-protection-stats";
import { useAppBridgeLoading } from "~/hooks/useAppBridgeLoading";
import { authenticate } from "~/shopify.server";
import type {
  GetPackageProtectionOrdersQuery,
  GetPackageProtectionOrdersQueryVariables,
  GetShopQuery,
} from "~/types/codegen/admin/admin.generated";
import { renderShopifyId } from "~/utils";
import { getShopSettings, GraphQL } from "~/utils.server";
import { GID } from "../types/Utils";

interface SalesStats {
  totalOrders: number;
  totalQuantity: number;
  totalRevenue: number;
  averageOrderValue: number;
  currencyCode: string;
}

interface TimeRangeStats {
  orders: number;
  quantity: number;
  revenue: number;
  averageOrderValue: number;
}

interface VariantStats {
  variantId: string;
  variantTitle: string;
  quantity: number;
  revenue: number;
  orderCount: number;
}

interface LoaderData {
  overallStats: SalesStats;
  timeRangeStats: {
    today: TimeRangeStats;
    week: TimeRangeStats;
    month: TimeRangeStats;
    allTime: TimeRangeStats;
  };
  variantStats: VariantStats[];
  productId: string | null;
  productName: string;
  hasData: boolean;
}

type OrderLineItem = {
  id: string;
  quantity: number;
  currentQuantity: number;
  originalTotalSet: { shopMoney: { amount: string; currencyCode: string } };
  discountedTotalSet: {
    shopMoney: { amount: string; currencyCode: string };
  };
  product: { id: string };
  variant: { id: string; title: string };
};

type ProcessedOrder = {
  id: string;
  name: string;
  createdAt: string;
  processedAt: string | null;
  lineItems: Array<OrderLineItem>;
};

type OrderEdge = NonNullable<
  GetPackageProtectionOrdersQuery["orders"]
>["edges"][number];
type OrderNode = OrderEdge["node"];
type LineItemEdge = OrderNode["lineItems"]["edges"][number];
type LineItemNode = LineItemEdge["node"];

async function fetchAllOrders(
  admin: AdminApiContextWithoutRest,
  productId: string,
): Promise<Array<ProcessedOrder>> {
  const allOrders: Array<ProcessedOrder> = [];

  let hasNextPage = true;
  let cursor: string | null = null;
  const pageSize = 250;

  while (hasNextPage) {
    const response: GetPackageProtectionOrdersQuery = await GraphQL.execute<
      GetPackageProtectionOrdersQuery,
      GetPackageProtectionOrdersQueryVariables
    >(admin, GET_PACKAGE_PROTECTION_ORDERS, {
      variables: {
        first: pageSize,
        ...(cursor && { after: cursor }),
      },
    });

    const orders = response.orders?.edges || [];
    const pageInfo = response.orders?.pageInfo;

    for (const edge of orders) {
      const order = edge.node;
      const packageProtectionLineItems = order.lineItems.edges
        .map((item: LineItemEdge) => item.node)
        .filter((item: LineItemNode) => item.product?.id === productId);

      if (packageProtectionLineItems.length > 0) {
        allOrders.push({
          id: order.id,
          name: order.name,
          createdAt: order.createdAt,
          processedAt: order.processedAt,
          lineItems: packageProtectionLineItems.map((item: LineItemNode) => ({
            id: item.id,
            quantity: item.quantity,
            currentQuantity: item.currentQuantity,
            originalTotalSet: item.originalTotalSet,
            discountedTotalSet: item.discountedTotalSet,
            product: { id: item.product?.id || "" },
            variant: {
              id: item.variant?.id || "",
              title: item.variant?.title || "",
            },
          })),
        });
      }
    }

    hasNextPage = pageInfo?.hasNextPage || false;
    cursor = pageInfo?.endCursor || null;

    if (orders.length < pageSize) {
      break;
    }
  }

  return allOrders;
}

function calculateStats(
  orders: Array<ProcessedOrder>,
  startDate: Date | null = null,
): TimeRangeStats {
  const filteredOrders = startDate
    ? orders.filter((order) => new Date(order.createdAt) >= startDate)
    : orders;

  let totalQuantity = 0;
  let totalRevenue = 0;
  const orderSet = new Set<string>();

  filteredOrders.forEach((order) => {
    orderSet.add(order.id);
    order.lineItems.forEach((item) => {
      totalQuantity += item.currentQuantity;
      const revenue = parseFloat(item.discountedTotalSet.shopMoney.amount);
      totalRevenue += revenue;
    });
  });

  const orderCount = orderSet.size;
  const averageOrderValue = orderCount > 0 ? totalRevenue / orderCount : 0;

  return {
    orders: orderCount,
    quantity: totalQuantity,
    revenue: totalRevenue,
    averageOrderValue,
  };
}

function calculateVariantStats(orders: Array<ProcessedOrder>): VariantStats[] {
  const variantMap = new Map<
    string,
    {
      variantId: string;
      variantTitle: string;
      quantity: number;
      revenue: number;
      orderIds: Set<string>;
    }
  >();

  orders.forEach((order) => {
    order.lineItems.forEach((item) => {
      const variantId = item.variant.id;
      if (!variantMap.has(variantId)) {
        variantMap.set(variantId, {
          variantId,
          variantTitle: item.variant.title || "Default Title",
          quantity: 0,
          revenue: 0,
          orderIds: new Set(),
        });
      }

      const stats = variantMap.get(variantId);
      if (stats) {
        stats.quantity += item.currentQuantity;
        stats.revenue += parseFloat(item.discountedTotalSet.shopMoney.amount);
        stats.orderIds.add(order.id);
      }
    });
  });

  return Array.from(variantMap.values())
    .map((stats) => ({
      variantId: stats.variantId,
      variantTitle: stats.variantTitle,
      quantity: stats.quantity,
      revenue: stats.revenue,
      orderCount: stats.orderIds.size,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const settings = await getShopSettings(session.shop);

  const packageProtection = settings?.packageProtection;
  const productId = packageProtection?.productId;

  if (!productId) {
    return json({
      overallStats: {
        totalOrders: 0,
        totalQuantity: 0,
        totalRevenue: 0,
        averageOrderValue: 0,
        currencyCode: "USD",
      },
      timeRangeStats: {
        today: { orders: 0, quantity: 0, revenue: 0, averageOrderValue: 0 },
        week: { orders: 0, quantity: 0, revenue: 0, averageOrderValue: 0 },
        month: { orders: 0, quantity: 0, revenue: 0, averageOrderValue: 0 },
        allTime: { orders: 0, quantity: 0, revenue: 0, averageOrderValue: 0 },
      },
      variantStats: [],
      productId: null,
      productName: "Package Protection",
      hasData: false,
    });
  }

  const shopResponse = await GraphQL.execute<GetShopQuery>(admin, GET_SHOP);
  const currencyCode = shopResponse.shop.currencyCode || "USD";

  const productGid = renderShopifyId(productId, GID.PRODUCT).gid;

  const allOrders = await fetchAllOrders(admin, productGid);

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 7);
  const monthStart = new Date(now);
  monthStart.setMonth(now.getMonth() - 1);

  const allTimeStats = calculateStats(allOrders);
  const todayStats = calculateStats(allOrders, todayStart);
  const weekStats = calculateStats(allOrders, weekStart);
  const monthStats = calculateStats(allOrders, monthStart);

  const variantStats = calculateVariantStats(allOrders);

  const overallStats: SalesStats = {
    totalOrders: allTimeStats.orders,
    totalQuantity: allTimeStats.quantity,
    totalRevenue: allTimeStats.revenue,
    averageOrderValue: allTimeStats.averageOrderValue,
    currencyCode,
  };

  return json({
    overallStats,
    timeRangeStats: {
      today: todayStats,
      week: weekStats,
      month: monthStats,
      allTime: allTimeStats,
    },
    variantStats,
    productId,
    productName: "Package Protection",
    hasData: allOrders.length > 0,
  });
}

function formatCurrency(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
  }).format(amount);
}

export default function PackageProtectionStats() {
  const {
    overallStats,
    timeRangeStats,
    variantStats,
    productId,
    productName,
    hasData,
  } = useLoaderData<LoaderData>();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const [timeRange, setTimeRange] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("timeRange") || "allTime";
    }
    return "allTime";
  });

  const isLoading = navigation.state === "loading";
  useAppBridgeLoading(isLoading);

  const currentTimeRangeStats = useMemo(() => {
    return timeRangeStats[timeRange as keyof typeof timeRangeStats];
  }, [timeRange, timeRangeStats]);

  const handleTimeRangeChange = useCallback(
    (value: string) => {
      setTimeRange(value);
      const params = new URLSearchParams(window.location.search);
      params.set("timeRange", value);
      navigate(`?${params.toString()}`, { replace: true });
    },
    [navigate],
  );

  const variantTableRows = useMemo(() => {
    return variantStats.map((stat) => [
      stat.variantTitle,
      stat.quantity.toLocaleString(),
      formatCurrency(stat.revenue, overallStats.currencyCode),
      stat.orderCount.toLocaleString(),
      formatCurrency(
        stat.orderCount > 0 ? stat.revenue / stat.orderCount : 0,
        overallStats.currencyCode,
      ),
    ]);
  }, [variantStats, overallStats.currencyCode]);

  if (!productId) {
    return (
      <Page
        backAction={{ url: "/app/setup/package-protection" }}
        title="Package Protection Analytics"
        subtitle="Sales and revenue statistics for package protection"
      >
        <Card>
          <Box padding="600">
            <BlockStack gap="300" align="center">
              <Text variant="headingMd" as="h2">
                Package Protection Not Configured
              </Text>
              <Text as="p" tone="subdued" alignment="center">
                Package protection must be configured before you can view sales
                statistics. Please set up package protection first.
              </Text>
            </BlockStack>
          </Box>
        </Card>
      </Page>
    );
  }

  return (
    <Page
      backAction={{ url: "/app/setup/package-protection" }}
      title="Package Protection Analytics"
      subtitle={`Sales and revenue statistics for ${productName}`}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            <Card>
              <Box padding="400">
                <BlockStack gap="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="headingMd" as="h2">
                      Time Range
                    </Text>
                    <Select
                      label=""
                      options={[
                        { label: "Today", value: "today" },
                        { label: "Last 7 Days", value: "week" },
                        { label: "Last 30 Days", value: "month" },
                        { label: "All Time", value: "allTime" },
                      ]}
                      value={timeRange}
                      onChange={handleTimeRangeChange}
                    />
                  </InlineStack>

                  <InlineStack gap="400" wrap>
                    <Card padding="400">
                      <BlockStack gap="200">
                        <Text variant="bodySm" as="span" tone="subdued">
                          Total Orders
                        </Text>
                        <Text variant="headingLg" as="span">
                          {currentTimeRangeStats.orders.toLocaleString()}
                        </Text>
                      </BlockStack>
                    </Card>

                    <Card padding="400">
                      <BlockStack gap="200">
                        <Text variant="bodySm" as="span" tone="subdued">
                          Items Sold
                        </Text>
                        <Text variant="headingLg" as="span">
                          {currentTimeRangeStats.quantity.toLocaleString()}
                        </Text>
                      </BlockStack>
                    </Card>

                    <Card padding="400">
                      <BlockStack gap="200">
                        <Text variant="bodySm" as="span" tone="subdued">
                          Total Revenue
                        </Text>
                        <Text variant="headingLg" as="span">
                          {formatCurrency(
                            currentTimeRangeStats.revenue,
                            overallStats.currencyCode,
                          )}
                        </Text>
                      </BlockStack>
                    </Card>

                    <Card padding="400">
                      <BlockStack gap="200">
                        <Text variant="bodySm" as="span" tone="subdued">
                          Average Order Value
                        </Text>
                        <Text variant="headingLg" as="span">
                          {formatCurrency(
                            currentTimeRangeStats.averageOrderValue,
                            overallStats.currencyCode,
                          )}
                        </Text>
                      </BlockStack>
                    </Card>
                  </InlineStack>
                </BlockStack>
              </Box>
            </Card>

            {hasData ? (
              <>
                {variantStats.length > 0 && (
                  <Card>
                    <Box padding="400">
                      <BlockStack gap="400">
                        <Text variant="headingMd" as="h2">
                          Performance by Variant
                        </Text>
                        <DataTable
                          columnContentTypes={[
                            "text",
                            "numeric",
                            "numeric",
                            "numeric",
                            "numeric",
                          ]}
                          headings={[
                            "Variant",
                            "Quantity Sold",
                            "Revenue",
                            "Orders",
                            "Avg Order Value",
                          ]}
                          rows={variantTableRows}
                        />
                      </BlockStack>
                    </Box>
                  </Card>
                )}

                <Card>
                  <Box padding="400">
                    <BlockStack gap="400">
                      <Text variant="headingMd" as="h2">
                        Time Range Comparison
                      </Text>
                      <DataTable
                        columnContentTypes={[
                          "text",
                          "numeric",
                          "numeric",
                          "numeric",
                          "numeric",
                        ]}
                        headings={[
                          "Period",
                          "Orders",
                          "Items Sold",
                          "Revenue",
                          "Avg Order Value",
                        ]}
                        rows={[
                          [
                            "Today",
                            timeRangeStats.today.orders.toLocaleString(),
                            timeRangeStats.today.quantity.toLocaleString(),
                            formatCurrency(
                              timeRangeStats.today.revenue,
                              overallStats.currencyCode,
                            ),
                            formatCurrency(
                              timeRangeStats.today.averageOrderValue,
                              overallStats.currencyCode,
                            ),
                          ],
                          [
                            "Last 7 Days",
                            timeRangeStats.week.orders.toLocaleString(),
                            timeRangeStats.week.quantity.toLocaleString(),
                            formatCurrency(
                              timeRangeStats.week.revenue,
                              overallStats.currencyCode,
                            ),
                            formatCurrency(
                              timeRangeStats.week.averageOrderValue,
                              overallStats.currencyCode,
                            ),
                          ],
                          [
                            "Last 30 Days",
                            timeRangeStats.month.orders.toLocaleString(),
                            timeRangeStats.month.quantity.toLocaleString(),
                            formatCurrency(
                              timeRangeStats.month.revenue,
                              overallStats.currencyCode,
                            ),
                            formatCurrency(
                              timeRangeStats.month.averageOrderValue,
                              overallStats.currencyCode,
                            ),
                          ],
                          [
                            "All Time",
                            timeRangeStats.allTime.orders.toLocaleString(),
                            timeRangeStats.allTime.quantity.toLocaleString(),
                            formatCurrency(
                              timeRangeStats.allTime.revenue,
                              overallStats.currencyCode,
                            ),
                            formatCurrency(
                              timeRangeStats.allTime.averageOrderValue,
                              overallStats.currencyCode,
                            ),
                          ],
                        ]}
                      />
                    </BlockStack>
                  </Box>
                </Card>
              </>
            ) : (
              <Card>
                <Box padding="600">
                  <BlockStack gap="300" align="center">
                    <Text variant="headingMd" as="h2">
                      No Sales Data
                    </Text>
                    <Text as="p" tone="subdued" alignment="center">
                      No orders containing package protection have been found.
                      Sales data will appear here once customers start
                      purchasing package protection.
                    </Text>
                  </BlockStack>
                </Box>
              </Card>
            )}
          </BlockStack>
        </Layout.Section>

        <Layout.Section variant="oneThird">
          <BlockStack gap="500">
            <Card>
              <Box padding="400">
                <BlockStack gap="300">
                  <Text variant="headingMd" as="h3">
                    Understanding Metrics
                  </Text>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p" fontWeight="medium">
                      Total Orders
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      Number of unique orders that included package protection.
                    </Text>
                  </BlockStack>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p" fontWeight="medium">
                      Items Sold
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      Total quantity of package protection items sold, excluding
                      refunded items.
                    </Text>
                  </BlockStack>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p" fontWeight="medium">
                      Total Revenue
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      Total revenue from package protection sales, including
                      discounts applied at checkout.
                    </Text>
                  </BlockStack>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p" fontWeight="medium">
                      Average Order Value
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      Average revenue per order containing package protection.
                    </Text>
                  </BlockStack>
                </BlockStack>
              </Box>
            </Card>

            <Card>
              <Box padding="400">
                <BlockStack gap="300">
                  <Text variant="headingMd" as="h3">
                    Data Collection
                  </Text>
                  <Text variant="bodySm" as="p" tone="subdued">
                    Statistics are calculated from all orders in your store that
                    include the package protection product. Data includes all
                    time periods and accounts for refunds by using current
                    quantities.
                  </Text>
                  <Text variant="bodySm" as="p" tone="subdued">
                    Revenue calculations use discounted totals to reflect the
                    actual amount customers paid, including any discounts
                    applied at checkout.
                  </Text>
                </BlockStack>
              </Box>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
