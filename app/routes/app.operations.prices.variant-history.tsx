import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useNavigate, useSubmit, useNavigation, useActionData } from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  Text,
  Badge,
  InlineStack,
  Box,
  BlockStack,
  EmptyState,
  IndexTable,
  Banner,
  Button,
  Modal,
  Divider,
  Icon,
} from "@shopify/polaris";
import {
  ClockIcon,
  CashDollarIcon,
  EditIcon,
  ArrowUpIcon,
  ArrowDownIcon,
} from "@shopify/polaris-icons";
import { authenticate } from "~/shopify.server";
import { priceManagementService } from "~/services/price-management.server";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { GraphQL } from "~/utils.server";
import { formatBatchId } from "../utils/batch-id-formatter";
import type { PriceManagementOperation } from "../types/PriceManagement";
import { GET_VARIANT_INFO, UPDATE_VARIANT_PRICE, GET_PRODUCT_DEFAULT_VARIANT } from "../graphql/admin";
import { useState, useCallback } from "react";
import db from "../db.server";
import { Decimal } from "@prisma/client/runtime/library";
import { useActionToast } from "../hooks/useActionToast";
import type { ActionProcessor } from "../utils/remix-extension.server";
import { createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";

interface VariantInfo {
  id: string;
  title: string;
  sku: string | null;
  price: string;
  compareAtPrice: string | null;
  product: {
    id: string;
    title: string;
    featuredMedia: {
      preview: {
        image: {
          url: string;
          altText: string | null;
        } | null;
      } | null;
    } | null;
  };
}

interface LoaderData {
  variantInfo: VariantInfo | null;
  operations: PriceManagementOperation[];
  originalPrice?: string;
  originalCompareAtPrice?: string;
  errorMessage?: string;
}

const actionHandlers: ActionProcessor = {
  reset_price: async ({ admin, session, input }) => {
    try {
      const { variantId, productId, originalPrice, currentPrice, productTitle, variantTitle } = input;

      if (!variantId || !originalPrice || !productId) {
        return createErrorResponse("Missing required data: variantId, productId, or originalPrice");
      }

      // Prevent reset if prices are already the same
      if (parseFloat(currentPrice) === parseFloat(originalPrice)) {
        return createErrorResponse("Current price is already equal to the original price. No reset needed.");
      }

      // Update the variant price using GraphQL
      const result = await GraphQL.execute(admin, UPDATE_VARIANT_PRICE, {
        variables: {
          productId,
          variants: [{
            id: variantId,
            price: originalPrice,
          }]
        }
      });

      if (result?.productVariantsBulkUpdate?.userErrors?.length > 0) {
        return createErrorResponse(result.productVariantsBulkUpdate.userErrors[0].message);
      }

      // Record this reset operation in the database
      // Use single- prefix for individual variant operations
      const batchId = `single-${variantId.split('/').pop()}-${Date.now()}`;
      const priceChange = new Decimal(originalPrice).minus(new Decimal(currentPrice));
      const changePercentage = new Decimal(currentPrice).isZero()
        ? new Decimal(0)
        : priceChange.dividedBy(new Decimal(currentPrice)).times(100);

      await db.priceManagementOperation.create({
        data: {
          shop: session.shop,
          batchId,
          variantId,
          productId,
          operationType: "PRICE_UPDATE",
          operationAction: "RESET_TO_ORIGINAL",
          previousPrice: new Decimal(currentPrice),
          newPrice: new Decimal(originalPrice),
          priceChange,
          changePercentage,
          status: "COMPLETED",
          executedAt: new Date(),
          completedAt: new Date(),
          productTitle: productTitle || "Unknown",
          variantTitle: variantTitle || "Unknown",
          productTags: [],
        },
      });

      return createSuccessResponse(
        { batchId, variantId, newPrice: originalPrice },
        `Price successfully reset to ${originalPrice}`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to reset price: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "variant-price-history",
});

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);

  // Get the numeric ID from query params (Shopify only sends 'id' parameter)
  const rawId = url.searchParams.get('id');

  if (!rawId) {
    return {
      variantInfo: null,
      operations: [],
      errorMessage: "No ID provided. This page should be accessed from a variant's or product's 'More Actions' menu.",
    };
  }

  let resourceId = '';
  let variantInfo = null;

  try {
    // First, try as a variant ID (most common case)
    const variantGid = `gid://shopify/ProductVariant/${rawId}`;
    let data = await GraphQL.execute(admin, GET_VARIANT_INFO, {
      variables: { id: variantGid }
    });

    variantInfo = data?.productVariant || null;

    // If it worked, we have our variant
    if (variantInfo) {
      resourceId = variantGid;
    } else {
      // If variant fetch failed, try as a product ID and get its default variant
      const productGid = `gid://shopify/Product/${rawId}`;

      try {
        const productData = await GraphQL.execute(admin, GET_PRODUCT_DEFAULT_VARIANT, {
          variables: { id: productGid }
        });

        const defaultVariant = productData?.product?.defaultVariant?.edges?.[0]?.node;
        if (defaultVariant) {
          // Now fetch the full variant info for the default variant
          resourceId = defaultVariant.id;
          data = await GraphQL.execute(admin, GET_VARIANT_INFO, {
            variables: { id: resourceId }
          });
          variantInfo = data?.productVariant || null;
        }
      } catch (productError) {
        // Not a valid product ID either
      }
    }

    // If we couldn't find anything, return an error
    if (!variantInfo) {
      return {
        variantInfo: null,
        operations: [],
        errorMessage: "Could not find variant or product with ID: " + rawId,
      };
    }

    // Fetch price history for this variant
    const operations = await priceManagementService.getVariantPriceHistory(
      session.shop,
      resourceId
    );

    // Find the oldest price (original price) - the earliest operation's previous price
    let originalPrice: string | undefined;
    let originalCompareAtPrice: string | undefined;
    if (operations.length > 0) {
      // Operations are sorted by executedAt desc, so the last one is the oldest
      const oldestOperation = operations[operations.length - 1];
      originalPrice = typeof oldestOperation.previousPrice === 'string'
        ? oldestOperation.previousPrice
        : oldestOperation.previousPrice.toString();

      // Get original compare at price if it exists
      if (oldestOperation.previousCompareAtPrice) {
        originalCompareAtPrice = typeof oldestOperation.previousCompareAtPrice === 'string'
          ? oldestOperation.previousCompareAtPrice
          : oldestOperation.previousCompareAtPrice.toString();
      }
    }

    return {
      variantInfo,
      operations,
      originalPrice,
      originalCompareAtPrice,
    };
  } catch (error) {
    console.error("Error loading variant price history:", error);
    return {
      variantInfo: null,
      operations: [],
      errorMessage: "Failed to load price history for this variant.",
    };
  }
};

export default function VariantPriceHistory() {
  const { variantInfo, operations, originalPrice, originalCompareAtPrice, errorMessage } = useLoaderData<LoaderData>();
  const navigate = useNavigate();
  const submit = useSubmit();
  const navigation = useNavigation();
  const actionData = useActionData<typeof action>();
  const [showResetModal, setShowResetModal] = useState(false);

  const isSubmitting = navigation.state === "submitting";
  useAppBridgeLoading(false);
  useActionToast(actionData);

  const handleReset = useCallback(() => {
    if (!variantInfo || !originalPrice) return;

    const formData = new FormData();
    formData.append("action", "reset_price");
    formData.append("variantId", variantInfo.id);
    formData.append("productId", variantInfo.product.id);
    formData.append("originalPrice", originalPrice);
    formData.append("currentPrice", variantInfo.price);
    formData.append("productTitle", variantInfo.product.title);
    formData.append("variantTitle", variantInfo.title);

    submit(formData, { method: "post" });
    setShowResetModal(false);
  }, [variantInfo, originalPrice, submit]);

  const handleRowClick = useCallback((batchId: string | null) => {
    if (batchId) {
      navigate(`/app/operations/prices/history/${batchId}`);
    }
  }, [navigate]);

  const getStatusBadge = (status: string) => {
    const toneMap: Record<string, "info" | "success" | "warning" | "critical"> = {
      PENDING: "info",
      IN_PROGRESS: "warning",
      COMPLETED: "success",
      FAILED: "critical",
      ROLLED_BACK: "critical",
    };

    return <Badge tone={toneMap[status] || "info"}>{status.replace(/_/g, " ")}</Badge>;
  };

  const getActionLabel = (action?: string) => {
    if (!action) return "—";

    const labels: Record<string, string> = {
      INCREASE_FIXED: "Increase Fixed",
      DECREASE_FIXED: "Decrease Fixed",
      INCREASE_PERCENTAGE: "Increase %",
      DECREASE_PERCENTAGE: "Decrease %",
      SET_FIXED: "Set Fixed",
      APPLY_MARKUP: "Apply Markup",
    };

    return labels[action] || action.replace(/_/g, " ");
  };

  const formatCurrency = (value?: string | number | null) => {
    if (value === null || value === undefined) return "—";
    const numValue = typeof value === "string" ? parseFloat(value) : value;
    if (isNaN(numValue)) return "—";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numValue);
  };

  const formatDate = (date?: Date | string | null) => {
    if (!date) return "—";
    const dateObj = date instanceof Date ? date : new Date(date);
    if (isNaN(dateObj.getTime())) return "—";

    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(dateObj);
  };

  const formatPercentage = (value?: number | null) => {
    if (!value) return "—";
    return `${value.toFixed(2)}%`;
  };

  if (errorMessage) {
    return (
      <Page
        title="Price History"
        backAction={{ url: "/app/operations/prices" }}
      >
        <Layout>
          <Layout.Section>
            <Banner tone="critical">
              {errorMessage}
            </Banner>
          </Layout.Section>
        </Layout>
      </Page>
    );
  }


  if (!variantInfo) {
    return (
      <Page
        title="Price History"
        backAction={{ url: "/app/operations/prices" }}
      >
        <Layout>
          <Layout.Section>
            <EmptyState
              heading="Variant Not Found"
              image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
            >
              <p>The requested variant could not be found.</p>
            </EmptyState>
          </Layout.Section>
        </Layout>
      </Page>
    );
  }

  const getPriceChangeIcon = (change?: number | null) => {
    if (!change) return null;
    const numChange = typeof change === 'number' ? change : parseFloat(String(change));
    if (numChange > 0) return <Text as="span"><Icon source={ArrowUpIcon} tone="critical" /></Text>;
    if (numChange < 0) return <Text as="span"><Icon source={ArrowDownIcon} tone="success" /></Text>;
    return null;
  };

  const rowMarkup = operations.map((operation, index) => {
    // Calculate compare-at price change and percentage
    let compareAtChange: number | null = null;
    let compareAtChangePercentage: number | null = null;
    if (operation.previousCompareAtPrice && operation.newCompareAtPrice) {
      const prevCompareAt = Number(operation.previousCompareAtPrice);
      const newCompareAt = Number(operation.newCompareAtPrice);
      compareAtChange = newCompareAt - prevCompareAt;
      if (prevCompareAt !== 0) {
        compareAtChangePercentage = (compareAtChange / prevCompareAt) * 100;
      }
    }

    return (
      <IndexTable.Row id={operation.id || index.toString()} key={operation.id || index} position={index}>
        <IndexTable.Cell>
          {operation.batchId ? (
            <Button
              variant="plain"
              onClick={() => {
                if (operation.batchId) handleRowClick(operation.batchId);
              }}
            >
              {formatBatchId(operation.batchId, 'short')}
            </Button>
          ) : (
            <Text variant="bodyMd" as="span" tone="subdued">—</Text>
          )}
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Badge tone={operation.operationType === "PRICE_UPDATE" ? "info" : undefined}>
            {operation.operationType.replace(/_/g, " ")}
          </Badge>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text variant="bodyMd" as="span">
            {getActionLabel(operation.operationAction || undefined)}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text variant="bodyMd" as="span" tone="subdued">
            {formatCurrency(operation.previousPrice)}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text variant="bodyMd" as="span" fontWeight="semibold">
            {formatCurrency(operation.newPrice)}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <InlineStack gap="100" blockAlign="center" wrap={false}>
            {getPriceChangeIcon(operation.priceChange)}
            <Text
              variant="bodyMd"
              as="span"
              tone={operation.priceChange ? (parseFloat(String(operation.priceChange)) > 0 ? "critical" : "success") : undefined}
            >
              {operation.priceChange ? formatCurrency(operation.priceChange) : "—"}
            </Text>
          </InlineStack>
        </IndexTable.Cell>
        <IndexTable.Cell>
          {operation.changePercentage ? (
            <Badge
              tone={parseFloat(operation.changePercentage.toString()) > 0 ? "critical" : "success"}
            >
              {formatPercentage(operation.changePercentage)}
            </Badge>
          ) : (
            <Text variant="bodyMd" as="span" tone="subdued">—</Text>
          )}
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text variant="bodyMd" as="span" tone="subdued">
            {formatCurrency(operation.previousCompareAtPrice)}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text variant="bodyMd" as="span" fontWeight="semibold">
            {formatCurrency(operation.newCompareAtPrice)}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <InlineStack gap="100" blockAlign="center" wrap={false}>
            {getPriceChangeIcon(compareAtChange)}
            <Text
              variant="bodyMd"
              as="span"
              tone={compareAtChange !== null ? (compareAtChange > 0 ? "critical" : "success") : undefined}
            >
              {compareAtChange !== null ? formatCurrency(compareAtChange) : "—"}
            </Text>
          </InlineStack>
        </IndexTable.Cell>
        <IndexTable.Cell>
          {compareAtChangePercentage !== null ? (
            <Badge
              tone={compareAtChangePercentage > 0 ? "critical" : "success"}
            >
              {formatPercentage(compareAtChangePercentage)}
            </Badge>
          ) : (
            <Text variant="bodyMd" as="span" tone="subdued">—</Text>
          )}
        </IndexTable.Cell>
        <IndexTable.Cell>{getStatusBadge(operation.status)}</IndexTable.Cell>
        <IndexTable.Cell>
          <Text variant="bodySm" as="span" tone="subdued">
            {formatDate(operation.executedAt)}
          </Text>
        </IndexTable.Cell>
      </IndexTable.Row>
    );
  });

  // Only show reset button if there's an actual price difference
  // Use parseFloat comparison to handle any decimal precision issues
  const hasOriginalPriceDiff = originalPrice &&
    typeof originalPrice === 'string' &&
    parseFloat(variantInfo.price) !== parseFloat(originalPrice);

  return (
    <Page
      fullWidth
      title="Price History"
      titleMetadata={<Badge tone="info">Variant</Badge>}
      subtitle={`${variantInfo.product.title} - ${variantInfo.title}`}
      backAction={{ url: "/app/operations/prices" }}
      primaryAction={hasOriginalPriceDiff ? {
        content: "Reset to Original",
        onAction: () => setShowResetModal(true),
        loading: isSubmitting,
        disabled: isSubmitting,
        destructive: true,
      } : undefined}
      secondaryActions={[
        {
          content: "View All History",
          onAction: () => navigate("/app/operations/prices/history"),
        },
      ]}
    >
      <Layout>
        {/* Product and Variant Information Cards */}
        <Layout.Section variant="oneThird">
          <BlockStack gap="400">
            {/* Product Info Card with Image */}
            <Card>
              <BlockStack gap="300">
                <Text variant="headingSm" as="h3">Product Details</Text>
                {variantInfo.product.featuredMedia?.preview?.image && (
                  <Box>
                    <img
                      src={variantInfo.product.featuredMedia.preview.image.url}
                      alt={variantInfo.product.featuredMedia.preview.image.altText || variantInfo.product.title}
                      style={{
                        width: '100%',
                        height: 'auto',
                        objectFit: 'cover',
                        borderRadius: 'var(--p-border-radius-200)',
                      }}
                    />
                  </Box>
                )}
                <BlockStack gap="200">
                  <Box>
                    <Text variant="bodySm" as="p" tone="subdued">Product Name</Text>
                    <Text variant="bodyMd" as="p" fontWeight="semibold" breakWord>
                      {variantInfo.product.title}
                    </Text>
                  </Box>
                  <Box>
                    <Text variant="bodySm" as="p" tone="subdued">Variant</Text>
                    <Text variant="bodyMd" as="p" fontWeight="semibold">
                      {variantInfo.title}
                    </Text>
                  </Box>
                  {variantInfo.sku && (
                    <Box>
                      <Text variant="bodySm" as="p" tone="subdued">SKU</Text>
                      <Text variant="bodyMd" as="p" fontWeight="medium">
                        {variantInfo.sku}
                      </Text>
                    </Box>
                  )}
                </BlockStack>
              </BlockStack>
            </Card>

            {/* Price Summary Card */}
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between">
                  <Text variant="headingSm" as="h3">Price Summary</Text>
                  <Text as="span"><Icon source={CashDollarIcon} tone="base" /></Text>
                </InlineStack>
                <BlockStack gap="200">
                  <Box>
                    <Text variant="bodySm" as="p" tone="subdued">Current Price</Text>
                    <Text variant="headingMd" as="p" fontWeight="bold" tone="success">
                      {formatCurrency(variantInfo.price)}
                    </Text>
                  </Box>
                  {originalPrice && typeof originalPrice === 'string' && (
                    <Box>
                      <Text variant="bodySm" as="p" tone="subdued">Original Price</Text>
                      <Text variant="bodyLg" as="p">
                        {formatCurrency(originalPrice)}
                      </Text>
                    </Box>
                  )}
                  {variantInfo.compareAtPrice && (
                    <>
                      <Divider />
                      <Box>
                        <Text variant="bodySm" as="p" tone="subdued">Current Compare At Price</Text>
                        <Text variant="bodyLg" as="p" fontWeight="medium">
                          {formatCurrency(variantInfo.compareAtPrice)}
                        </Text>
                      </Box>
                    </>
                  )}
                  {originalCompareAtPrice && typeof originalCompareAtPrice === 'string' && (
                    <Box>
                      <Text variant="bodySm" as="p" tone="subdued">Original Compare At Price</Text>
                      <Text variant="bodyLg" as="p">
                        {formatCurrency(originalCompareAtPrice)}
                      </Text>
                    </Box>
                  )}
                  {hasOriginalPriceDiff && (
                    <>
                      <Divider />
                      <Box>
                        <Text variant="bodySm" as="p" tone="subdued">Total Price Change</Text>
                        <InlineStack gap="200" blockAlign="center">
                          {getPriceChangeIcon(parseFloat(variantInfo.price) - parseFloat(originalPrice))}
                          <Text
                            variant="bodyLg"
                            as="p"
                            fontWeight="semibold"
                            tone={parseFloat(variantInfo.price) > parseFloat(originalPrice) ? "critical" : "success"}
                          >
                            {formatCurrency(Math.abs(parseFloat(variantInfo.price) - parseFloat(originalPrice)))}
                          </Text>
                        </InlineStack>
                      </Box>
                    </>
                  )}
                </BlockStack>
              </BlockStack>
            </Card>

            {/* Statistics Card */}
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between">
                  <Text variant="headingSm" as="h3">Statistics</Text>
                  <Text as="span"><Icon source={EditIcon} tone="base" /></Text>
                </InlineStack>
                <BlockStack gap="200">
                  <InlineStack align="space-between">
                    <Text variant="bodySm" as="p" tone="subdued">Total Changes</Text>
                    <Badge tone="info">{operations.length.toString()}</Badge>
                  </InlineStack>
                  {operations.length > 0 && (
                    <BlockStack gap="200">
                      <InlineStack align="space-between">
                        <Text variant="bodySm" as="p" tone="subdued">Last Changed</Text>
                        <Text variant="bodySm" as="p">
                          {formatDate(operations[0].executedAt)}
                        </Text>
                      </InlineStack>
                      <InlineStack align="space-between">
                        <Text variant="bodySm" as="p" tone="subdued">First Changed</Text>
                        <Text variant="bodySm" as="p">
                          {formatDate(operations[operations.length - 1].executedAt)}
                        </Text>
                      </InlineStack>
                    </BlockStack>
                  )}
                </BlockStack>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>

        {/* Price Change History Table */}
        <Layout.Section>
          <Card padding="0">
            <Box padding="400">
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center">
                  <InlineStack gap="300" blockAlign="center">
                    <Text as="span"><Icon source={ClockIcon} tone="base" /></Text>
                    <Text variant="headingMd" as="h2">Change History</Text>
                    <Badge tone="info">{`${operations.length} ${operations.length === 1 ? "change" : "changes"}`}</Badge>
                  </InlineStack>
                </InlineStack>
              </BlockStack>
            </Box>

            <Box padding="0" borderBlockStartWidth="025" borderColor="border">
              {operations.length > 0 ? (
                <IndexTable
                  itemCount={operations.length}
                  headings={[
                    { title: "Batch" },
                    { title: "Type" },
                    { title: "Action" },
                    { title: "Previous Price", alignment: "end" },
                    { title: "New Price", alignment: "end" },
                    { title: "Price Change", alignment: "end" },
                    { title: "Price Change %", alignment: "end" },
                    { title: "Previous Compare At", alignment: "end" },
                    { title: "New Compare At", alignment: "end" },
                    { title: "Compare At Change", alignment: "end" },
                    { title: "Compare At Change %", alignment: "end" },
                    { title: "Status" },
                    { title: "Date" },
                  ]}
                  selectable={false}
                >
                  {rowMarkup}
                </IndexTable>
              ) : (
                <Box padding="1600">
                  <EmptyState
                    heading="No price changes yet"
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <Text variant="bodyMd" as="p" tone="subdued">
                      This variant hasn't had any price changes recorded.
                    </Text>
                  </EmptyState>
                </Box>
              )}
            </Box>
          </Card>
        </Layout.Section>
      </Layout>

      {/* Reset Confirmation Modal */}
      <Modal
        open={showResetModal}
        onClose={() => setShowResetModal(false)}
        title="Reset to Original Price"
        primaryAction={{
          content: "Confirm Reset",
          onAction: handleReset,
          loading: isSubmitting,
          disabled: isSubmitting,
          destructive: true,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setShowResetModal(false),
            disabled: isSubmitting,
          },
        ]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <Text variant="bodyMd" as="p">
              You are about to reset this variant's price to its original value.
            </Text>

            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between">
                  <BlockStack gap="100">
                    <Text variant="bodySm" as="p" tone="subdued">Current Price</Text>
                    <Text variant="headingMd" as="p">
                      {variantInfo && formatCurrency(variantInfo.price)}
                    </Text>
                  </BlockStack>
                  <Box paddingInline="800">
                    <Text as="span"><Icon source={ArrowDownIcon} tone="base" /></Text>
                  </Box>
                  <BlockStack gap="100">
                    <Text variant="bodySm" as="p" tone="subdued">Reset To</Text>
                    <Text variant="headingMd" as="p" tone="success">
                      {originalPrice && formatCurrency(originalPrice)}
                    </Text>
                  </BlockStack>
                </InlineStack>

                <Divider />

                <InlineStack align="center">
                  <Text variant="bodyMd" as="p" fontWeight="semibold">
                    Total Change: {variantInfo && originalPrice && formatCurrency(parseFloat(originalPrice) - parseFloat(variantInfo.price))}
                  </Text>
                </InlineStack>
              </BlockStack>
            </Card>

            <Banner tone="warning">
              This action will create a new price change entry in the history for audit purposes and cannot be undone.
            </Banner>
          </BlockStack>
        </Modal.Section>
      </Modal>
    </Page>
  );
}
