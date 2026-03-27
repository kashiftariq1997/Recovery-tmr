import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useActionData, useNavigation, useSubmit, useNavigate } from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  Badge,
  InlineStack,
  Box,
  Banner,
  BlockStack,
  DataTable,
  EmptyState,
} from "@shopify/polaris";
import { authenticate } from "~/shopify.server";
import { priceManagementService } from "~/services/price-management.server";
import adminOperationsService from "~/services/admin-operations.server";
import { GraphQL } from "~/utils.server";
import { GET_SHOP_CURRENCY } from "~/graphql/admin/common/price-management";
import type { ActionProcessor } from "../utils/remix-extension.server";
import { createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { AdminOperationType } from "../types/Utils";
import type { PriceDashboardData } from "../types/PriceManagement";
import { formatBatchId } from "../utils/batch-id-formatter";
import type { GetShopCurrencyQuery, GetShopCurrencyQueryVariables } from "../types/codegen/admin/admin.generated";

interface LoaderData {
  shopCurrency: string;
  dashboardData: PriceDashboardData;
  hasRunningSync: boolean;
  hasRunningOperation: boolean;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);

  try {
    // Get shop currency
    const currencyResponse = await GraphQL.execute<GetShopCurrencyQuery, GetShopCurrencyQueryVariables>(
      admin,
      GET_SHOP_CURRENCY
    );
    const shopCurrency = currencyResponse?.shop?.currencyCode || "USD";

    // Get dashboard data
    const dashboardData = await priceManagementService.getDashboardData(session.shop);

    // Check for running operations
    const syncOps = await adminOperationsService.getRunningOperations(
      session.shop,
      [AdminOperationType.PRICE_SYNC]
    );
    const priceOps = await adminOperationsService.getRunningOperations(
      session.shop,
      [AdminOperationType.PRICE_UPDATE]
    );

    const loaderData: LoaderData = {
      shopCurrency,
      dashboardData,
      hasRunningSync: syncOps.length > 0,
      hasRunningOperation: priceOps.length > 0,
    };

    return loaderData;
  } catch (error) {
    console.error("Error loading price data:", error);
    return {
      shopCurrency: "USD",
      dashboardData: {
        stats: {
          totalVariants: 0,
          totalProducts: 0,
        },
        recentOperations: [],
        runningOperations: [],
      },
      hasRunningSync: false,
      hasRunningOperation: false,
    };
  }
};

const actionHandlers: ActionProcessor = {
  startPriceSync: async ({ admin, session }) => {
    try {
      const result = await priceManagementService.syncAllVariants(
        admin,
        session.shop,
        {
          includeComparePrice: true,
          includeCost: true,
          includeInventory: true,
        }
      );

      return createSuccessResponse(
        result,
        "Price sync started successfully. This may take a few minutes."
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to start price sync: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "price-management-dashboard",
});

export default function PriceManagementDashboard() {
  const { shopCurrency, dashboardData, hasRunningSync, hasRunningOperation } = useLoaderData<LoaderData>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const submit = useSubmit();
  const navigate = useNavigate();
  const isLoading = navigation.state === "loading";
  const isSubmitting = navigation.state === "submitting";

  useAppBridgeLoading(isLoading);
  useActionToast(actionData);

  const { stats, recentOperations, runningOperations } = dashboardData;

  // Prevent concurrent operations
  const hasAnyRunningOperation = hasRunningSync || hasRunningOperation;

  const handleStartSync = () => {
    const formData = new FormData();
    formData.append("action", "startPriceSync");
    submit(formData, { method: "post" });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: shopCurrency,
    }).format(amount);
  };

  const formatDate = (date: Date | string) => {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(date));
  };

  // Group operations by batch to avoid duplicates
  const batchedOperations = recentOperations.reduce((acc, op) => {
    const key = op.batchId || `single-${op.id}`;
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(op);
    return acc;
  }, {} as Record<string, typeof recentOperations>);

  // Prepare recent operations table data (grouped by batch)
  const operationsTableData = Object.entries(batchedOperations)
    .slice(0, 5)
    .map(([batchId, ops]) => {
      const firstOp = ops[0];
      const variantCount = ops.length;

      return [
        formatBatchId(batchId, 'short'),
        firstOp.operationType.replace("_", " "),
        firstOp.operationAction || "—",
        <Badge
          key={batchId}
          tone={
            firstOp.status === "COMPLETED" ? "success" :
              firstOp.status === "FAILED" ? "critical" :
                firstOp.status === "ROLLED_BACK" ? "warning" :
                  "info"
          }
        >
          {firstOp.status}
        </Badge>,
        variantCount === 1 ? "1 variant" : `${variantCount} variants`,
        formatDate(firstOp.executedAt),
      ];
    });

  return (
    <Page
      title="Price Management"
      subtitle={`${stats.totalVariants} variants across ${stats.totalProducts} products`}
      primaryAction={{
        content: "Execute Price Operation",
        onAction: () => navigate("/app/operations/prices/execute"),
        disabled: hasAnyRunningOperation,
      }}
      secondaryActions={[
        {
          content: "Sync Prices",
          onAction: handleStartSync,
          loading: isSubmitting,
          disabled: hasAnyRunningOperation,
        },
        {
          content: "View History",
          url: "/app/operations/prices/history",
        },
        {
          content: "Refresh Data",
          onAction: () => {
            navigate(window.location.pathname + window.location.search);
          },
        },
      ]}
    >
      <Layout>
        <Layout.Section variant="oneThird">
          <Card>
            <BlockStack gap="200">
              <InlineStack align="space-between">
                <Text variant="headingSm" as="h3" tone="subdued">Total Variants</Text>
                <Badge tone="info">{`${stats.totalProducts} products`}</Badge>
              </InlineStack>
              <Text variant="heading2xl" as="p" fontWeight="bold">
                {(stats.totalVariants || 0).toLocaleString()}
              </Text>
              <Box borderColor="border" borderBlockStartWidth="025" paddingBlockStart="200">
                <Text variant="bodySm" as="p" tone="subdued">
                  Active inventory items
                </Text>
              </Box>
            </BlockStack>
          </Card>
        </Layout.Section>

        <Layout.Section variant="oneThird">
          <Card>
            <BlockStack gap="200">
              <InlineStack align="space-between">
                <Text variant="headingSm" as="h3" tone="subdued">Pricing</Text>
                {stats.priceRange && (
                  <Badge tone="success">Active</Badge>
                )}
              </InlineStack>
              <Text variant="heading2xl" as="p" fontWeight="bold">
                {stats.averagePrice ? formatCurrency(stats.averagePrice) : "—"}
              </Text>
              <Box borderColor="border" borderBlockStartWidth="025" paddingBlockStart="200">
                {stats.priceRange ? (
                  <InlineStack gap="100">
                    <Text variant="bodySm" as="p" tone="subdued">Range:</Text>
                    <Text variant="bodySm" as="p" fontWeight="semibold">
                      {formatCurrency(stats.priceRange.min)} – {formatCurrency(stats.priceRange.max)}
                    </Text>
                  </InlineStack>
                ) : (
                  <Text variant="bodySm" as="p" tone="subdued">
                    No price data available
                  </Text>
                )}
              </Box>
            </BlockStack>
          </Card>
        </Layout.Section>

        <Layout.Section variant="oneThird">
          <Card>
            <BlockStack gap="200">
              <InlineStack align="space-between">
                <Text variant="headingSm" as="h3" tone="subdued">Sync Status</Text>
                {hasRunningSync ? (
                  <Badge tone="warning">In Progress</Badge>
                ) : stats.lastSyncAt ? (
                  <Badge tone="success">Synced</Badge>
                ) : (
                  <Badge>Never Synced</Badge>
                )}
              </InlineStack>
              <Text variant="heading2xl" as="p" fontWeight="bold">
                {stats.lastSyncAt ? (
                  new Date(stats.lastSyncAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric'
                  })
                ) : "—"}
              </Text>
              <Box borderColor="border" borderBlockStartWidth="025" paddingBlockStart="200">
                <Text variant="bodySm" as="p" tone="subdued">
                  {hasRunningSync ? (
                    <>Synchronizing prices...</>
                  ) : stats.lastSyncAt ? (
                    <>Last update {new Date(stats.lastSyncAt).toLocaleTimeString('en-US', {
                      hour: 'numeric',
                      minute: '2-digit'
                    })}</>
                  ) : (
                    <>No sync history</>
                  )}
                </Text>
              </Box>
            </BlockStack>
          </Card>
        </Layout.Section>

        {hasAnyRunningOperation && (
          <Layout.Section>
            <Banner
              title="Operation in Progress"
              tone="info"
            >
              {hasRunningSync && <p>A price sync operation is currently running.</p>}
              {hasRunningOperation && <p>A price update operation is currently in progress.</p>}
              <p>Please wait for the current operation to complete before starting a new one.</p>
            </Banner>
          </Layout.Section>
        )}

        {runningOperations.length > 0 && (
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Running Operations</Text>
                {runningOperations.map(op => (
                  <Box key={op.id} padding="200" background="bg-surface-secondary" borderRadius="200">
                    <InlineStack align="space-between">
                      <Text variant="bodyMd" as="p" fontWeight="semibold">
                        {op.operationType.replace("_", " ")}
                        {op.operationAction && ` - ${op.operationAction}`}
                      </Text>
                      <Badge tone="info">
                        {`${op.batchProcessed || 0}/${op.batchTotal || 0} processed`}
                      </Badge>
                    </InlineStack>
                  </Box>
                ))}
              </BlockStack>
            </Card>
          </Layout.Section>
        )}

        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <InlineStack align="space-between">
                <Text variant="headingMd" as="h2">Recent Operations</Text>
                <Button url="/app/operations/prices/history" variant="plain">
                  View All
                </Button>
              </InlineStack>

              {operationsTableData.length > 0 ? (
                <DataTable
                  columnContentTypes={["text", "text", "text", "text", "text", "text"]}
                  headings={["Batch ID", "Type", "Action", "Status", "Variants", "Date"]}
                  rows={operationsTableData}
                />
              ) : (
                <EmptyState
                  heading="No operations yet"
                  image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                >
                  <p>Start by syncing your product prices or executing a price operation.</p>
                  <Box paddingBlockStart="400">
                    <InlineStack gap="200">
                      <Button onClick={handleStartSync} disabled={hasAnyRunningOperation}>
                        Sync Prices
                      </Button>
                      <Button url="/app/operations/prices/execute" disabled={hasAnyRunningOperation}>
                        Execute Operation
                      </Button>
                    </InlineStack>
                  </Box>
                </EmptyState>
              )}
            </BlockStack>
          </Card>
        </Layout.Section>

      </Layout>
    </Page>
  );
}
