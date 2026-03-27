import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useNavigate, useSearchParams } from "@remix-run/react";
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
  IndexFilters,
  IndexFiltersMode,
  Pagination,
  useIndexResourceState,
} from "@shopify/polaris";
import { authenticate } from "~/shopify.server";
import { priceManagementService } from "~/services/price-management.server";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import type { PriceManagementOperation } from "../types/PriceManagement";
import { useState, useCallback, useEffect } from "react";
import { getBatchDisplayTitle } from "../utils/batch-id-formatter";

interface LoaderData {
  batchId: string;
  operations: PriceManagementOperation[];
  allOperations: PriceManagementOperation[];
  summary: {
    operationType: string;
    operationAction?: string;
    status: string;
    totalVariants: number;
    executedAt: Date;
    completedAt?: Date;
    totalPriceChange: number;
    averagePriceChange: number;
  };
  filters: {
    search?: string;
    status?: string;
  };
  pagination: {
    currentPage: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const { batchId } = params;
  const url = new URL(request.url);

  if (!batchId) {
    throw new Response("Batch ID is required", { status: 400 });
  }

  // Parse filters from URL params
  const urlFilters = {
    search: url.searchParams.get('search') || undefined,
    status: url.searchParams.get('status') || undefined,
  };

  // Parse pagination parameters
  const pageNumber = parseInt(url.searchParams.get('page') || '1', 10);
  const pageSize = parseInt(url.searchParams.get('pageSize') || '50', 10);

  try {
    // Get ALL batch details for summary calculation
    const allOperations = await priceManagementService.getBatchDetails(
      session.shop,
      batchId
    );

    if (allOperations.length === 0) {
      throw new Response("Batch not found", { status: 404 });
    }

    // Calculate summary from ALL operations
    const firstOp = allOperations[0];
    const totalPriceChange = allOperations.reduce((sum, op) => {
      const change = Number(op.newPrice) - Number(op.previousPrice);
      return sum + change;
    }, 0);

    const summary = {
      operationType: firstOp.operationType,
      operationAction: firstOp.operationAction,
      status: firstOp.status,
      totalVariants: allOperations.length,
      executedAt: firstOp.executedAt,
      completedAt: firstOp.completedAt,
      totalPriceChange,
      averagePriceChange: totalPriceChange / allOperations.length,
    };

    // Apply filters
    let filteredOperations = [...allOperations];

    // Search filter - search in product title, variant title, and tags
    if (urlFilters.search) {
      const searchLower = urlFilters.search.toLowerCase();
      filteredOperations = filteredOperations.filter(op =>
        op.productTitle?.toLowerCase().includes(searchLower) ||
        op.variantTitle?.toLowerCase().includes(searchLower) ||
        op.productTags?.toLowerCase().includes(searchLower)
      );
    }

    // Status filter
    if (urlFilters.status) {
      filteredOperations = filteredOperations.filter(op => op.status === urlFilters.status);
    }

    // Calculate pagination
    const totalCount = filteredOperations.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const startIndex = (pageNumber - 1) * pageSize;
    const endIndex = startIndex + pageSize;

    // Get paginated operations
    const paginatedOperations = filteredOperations.slice(startIndex, endIndex);

    return {
      batchId,
      operations: paginatedOperations,
      allOperations,
      summary,
      filters: urlFilters,
      pagination: {
        currentPage: pageNumber,
        pageSize,
        totalCount,
        totalPages,
      },
    };
  } catch (error) {
    console.error("Error loading batch details:", error);
    throw new Response("Error loading batch details", { status: 500 });
  }
};

export default function BatchDetails() {
  const { batchId, operations, summary, pagination, filters } = useLoaderData<LoaderData>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isLoading = false; // Since we're not navigating

  useAppBridgeLoading(isLoading);

  // State for filters
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [selectedStatus, setSelectedStatus] = useState(filters.status || '');

  // Pagination state
  const currentPage = pagination.currentPage;
  const totalPages = pagination.totalPages;

  // Index resource state for selection (even though we don't use it, for consistency)
  const resourceIDResolver = (op: typeof operations[0]) => op.id;
  const {
    selectedResources,
    allResourcesSelected,
    handleSelectionChange,
  } = useIndexResourceState(operations, { resourceIDResolver });

  // Pagination handlers
  // Apply filters with debouncing
  const handleFiltersChange = useCallback(() => {
    const params = new URLSearchParams();
    if (searchValue) params.set('search', searchValue);
    if (selectedStatus) params.set('status', selectedStatus);
    params.set('page', '1'); // Reset to first page when filtering
    navigate(`?${params.toString()}`);
  }, [searchValue, selectedStatus, navigate]);

  // Auto-apply filters when they change (debounced)
  useEffect(() => {
    const timeoutId = setTimeout(handleFiltersChange, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, selectedStatus, handleFiltersChange]);

  const handlePageChange = useCallback((page: number) => {
    const params = new URLSearchParams(searchParams);
    params.set('page', page.toString());
    navigate(`?${params.toString()}`);
  }, [navigate, searchParams]);

  const handlePreviousPage = useCallback(() => {
    if (currentPage > 1) {
      handlePageChange(currentPage - 1);
    }
  }, [currentPage, handlePageChange]);

  const handleNextPage = useCallback(() => {
    if (currentPage < totalPages) {
      handlePageChange(currentPage + 1);
    }
  }, [currentPage, totalPages, handlePageChange]);

  const getStatusBadge = (status: string) => {
    const toneMap: Record<string, "success" | "critical" | "warning" | "info"> = {
      COMPLETED: "success",
      FAILED: "critical",
      ROLLED_BACK: "warning",
      IN_PROGRESS: "info",
      PENDING: "info",
    };
    return <Badge tone={toneMap[status] || "info"}>{status}</Badge>;
  };

  const getActionLabel = (action?: string) => {
    if (!action) return "—";
    return action
      .split("_")
      .map(word => word.charAt(0) + word.slice(1).toLowerCase())
      .join(" ");
  };

  const formatCurrency = (amount: number | string) => {
    const num = typeof amount === 'string' ? parseFloat(amount) : amount;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(num);
  };

  const formatDate = (date: Date | string) => {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(date));
  };

  const formatPercentage = (value?: number | null) => {
    if (!value) return "—";
    return `${value.toFixed(2)}%`;
  };

  // Filters for IndexFilters
  const appliedFilters = [];
  if (searchValue) {
    appliedFilters.push({
      key: 'search',
      label: `Search: ${searchValue}`,
      onRemove: () => setSearchValue(''),
    });
  }
  if (selectedStatus) {
    appliedFilters.push({
      key: 'status',
      label: `Status: ${selectedStatus}`,
      onRemove: () => setSelectedStatus(''),
    });
  }

  // Prepare table rows using IndexTable.Row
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
      <IndexTable.Row
        id={operation.id}
        key={operation.id}
        selected={selectedResources.includes(operation.id)}
        position={index}
      >
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" truncate>
            {operation.productTitle || "—"}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" truncate>
            {operation.variantTitle || "—"}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" alignment="end">
            {formatCurrency(operation.previousPrice)}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" alignment="end" fontWeight="semibold">
            {formatCurrency(operation.newPrice)}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text
            as="span"
            variant="bodyMd"
            alignment="end"
            tone={operation.priceChange && operation.priceChange > 0 ? "success" : operation.priceChange && operation.priceChange < 0 ? "critical" : undefined}
          >
            {operation.priceChange ? formatCurrency(operation.priceChange) : "—"}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" alignment="end">
            {operation.changePercentage ? formatPercentage(operation.changePercentage) : "—"}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" alignment="end" tone="subdued">
            {operation.previousCompareAtPrice ? formatCurrency(operation.previousCompareAtPrice) : "—"}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" alignment="end" tone="subdued">
            {operation.newCompareAtPrice ? formatCurrency(operation.newCompareAtPrice) : "—"}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text
            as="span"
            variant="bodyMd"
            alignment="end"
            tone={compareAtChange !== null ? (compareAtChange > 0 ? "success" : compareAtChange < 0 ? "critical" : undefined) : undefined}
          >
            {compareAtChange !== null ? formatCurrency(compareAtChange) : "—"}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" alignment="end">
            {compareAtChangePercentage !== null ? formatPercentage(compareAtChangePercentage) : "—"}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          {getStatusBadge(operation.status)}
        </IndexTable.Cell>
      </IndexTable.Row>
    );
  });

  return (
    <Page
      fullWidth
      title={getBatchDisplayTitle(batchId)}
      subtitle={`${summary.totalVariants} variants updated${totalPages > 1 ? ` • Page ${currentPage} of ${totalPages}` : ''}`}
      backAction={{ url: "/app/operations/prices/history" }}
      secondaryActions={[
        {
          content: "Refresh Data",
          onAction: () => {
            navigate(window.location.pathname + window.location.search);
          },
        },
      ]}
    >
      <Layout>
        {/* Summary Card */}
        <Layout.Section variant="oneThird">
          <Card>
            <BlockStack gap="300">
              <Text variant="headingSm" as="h3">Operation Summary</Text>

              <Box borderColor="border" borderBlockStartWidth="025" paddingBlockStart="300">
                <BlockStack gap="200">
                  <InlineStack align="space-between">
                    <Text variant="bodyMd" tone="subdued" as={"p"}>Type</Text>
                    <Text variant="bodyMd" fontWeight="semibold" as={"p"}>
                      {summary.operationType.replace(/_/g, " ")}
                    </Text>
                  </InlineStack>

                  <InlineStack align="space-between">
                    <Text variant="bodyMd" tone="subdued" as={"p"}>Action</Text>
                    <Text variant="bodyMd" fontWeight="semibold" as={"p"}>
                      {getActionLabel(summary.operationAction)}
                    </Text>
                  </InlineStack>

                  <InlineStack align="space-between">
                    <Text variant="bodyMd" tone="subdued" as={"p"}>Status</Text>
                    {getStatusBadge(summary.status)}
                  </InlineStack>

                  <InlineStack align="space-between">
                    <Text variant="bodyMd" tone="subdued" as={"p"}>Variants</Text>
                    <Text variant="bodyMd" fontWeight="semibold" as={"p"}>
                      {summary.totalVariants}
                    </Text>
                  </InlineStack>
                </BlockStack>
              </Box>
            </BlockStack>
          </Card>
        </Layout.Section>

        {/* Price Changes Card */}
        <Layout.Section variant="oneThird">
          <Card>
            <BlockStack gap="300">
              <Text variant="headingSm" as="h3">Price Changes</Text>

              <Box borderColor="border" borderBlockStartWidth="025" paddingBlockStart="300">
                <BlockStack gap="200">
                  <InlineStack align="space-between">
                    <Text variant="bodyMd" tone="subdued" as={"p"}>Total Change</Text>
                    <Text variant="bodyMd" fontWeight="semibold" as={"p"}>
                      {formatCurrency(summary.totalPriceChange)}
                    </Text>
                  </InlineStack>

                  <InlineStack align="space-between">
                    <Text variant="bodyMd" tone="subdued" as={"p"}>Average Change</Text>
                    <Text variant="bodyMd" fontWeight="semibold" as={"p"}>
                      {formatCurrency(summary.averagePriceChange)}
                    </Text>
                  </InlineStack>

                  <InlineStack align="space-between">
                    <Text variant="bodyMd" tone="subdued" as={"p"}>Per Variant</Text>
                    <Text variant="bodyMd" fontWeight="semibold" as={"p"}>
                      {summary.totalVariants} items
                    </Text>
                  </InlineStack>
                </BlockStack>
              </Box>
            </BlockStack>
          </Card>
        </Layout.Section>

        {/* Timeline Card */}
        <Layout.Section variant="oneThird">
          <Card>
            <BlockStack gap="300">
              <Text variant="headingSm" as="h3">Timeline</Text>

              <Box borderColor="border" borderBlockStartWidth="025" paddingBlockStart="300">
                <BlockStack gap="200">
                  <InlineStack align="space-between">
                    <Text variant="bodyMd" tone="subdued" as={"p"}>Started</Text>
                    <Text variant="bodyMd" fontWeight="semibold" as={"p"}>
                      {formatDate(summary.executedAt)}
                    </Text>
                  </InlineStack>

                  {summary.completedAt && (
                    <InlineStack align="space-between">
                      <Text variant="bodyMd" tone="subdued" as={"p"}>Completed</Text>
                      <Text variant="bodyMd" fontWeight="semibold" as={"p"}>
                        {formatDate(summary.completedAt)}
                      </Text>
                    </InlineStack>
                  )}

                  <InlineStack align="space-between">
                    <Text variant="bodyMd" tone="subdued" as={"p"}>Duration</Text>
                    <Text variant="bodyMd" fontWeight="semibold" as={"p"}>
                      {summary.completedAt
                        ? `${Math.round(
                          (new Date(summary.completedAt).getTime() - new Date(summary.executedAt).getTime()) / 1000
                        )}s`
                        : "In Progress"}
                    </Text>
                  </InlineStack>
                </BlockStack>
              </Box>
            </BlockStack>
          </Card>
        </Layout.Section>

        {/* Detailed Operations Table */}
        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <InlineStack align="space-between">
                <Text variant="headingMd" as="h2">Variant Details</Text>
                <Text variant="bodyMd" tone="subdued" as={"p"}>
                  {appliedFilters.length > 0
                    ? `Showing ${operations.length} of ${pagination.totalCount} filtered variant${pagination.totalCount !== 1 ? "s" : ""}`
                    : `${summary.totalVariants} total variant${summary.totalVariants !== 1 ? "s" : ""}`
                  }
                </Text>
              </InlineStack>

              <IndexFilters
                queryValue={searchValue}
                queryPlaceholder="Search by product, variant, or tags..."
                onQueryChange={setSearchValue}
                onQueryClear={() => setSearchValue('')}
                filters={[]}
                appliedFilters={appliedFilters}
                onClearAll={() => {
                  setSearchValue('');
                  setSelectedStatus('');
                }}
                mode={IndexFiltersMode.Filtering}
                setMode={() => undefined}
                selected={0}
                tabs={[]}
                canCreateNewView={false}
              />

              {operations.length > 0 ? (
                <>
                  <IndexTable
                    resourceName={{
                      singular: 'variant',
                      plural: 'variants',
                    }}
                    itemCount={operations.length}
                    selectedItemsCount={allResourcesSelected ? 'All' : selectedResources.length}
                    onSelectionChange={handleSelectionChange}
                    headings={[
                      { title: 'Product' },
                      { title: 'Variant' },
                      { title: 'Previous Price', alignment: 'end' },
                      { title: 'New Price', alignment: 'end' },
                      { title: 'Price Change', alignment: 'end' },
                      { title: 'Price Change %', alignment: 'end' },
                      { title: 'Previous Compare At', alignment: 'end' },
                      { title: 'New Compare At', alignment: 'end' },
                      { title: 'Compare At Change', alignment: 'end' },
                      { title: 'Compare At Change %', alignment: 'end' },
                      { title: 'Status' },
                    ]}
                    selectable={false}
                  >
                    {rowMarkup}
                  </IndexTable>

                  {totalPages > 1 && (
                    <Box padding="400">
                      <InlineStack align="center">
                        <Pagination
                          hasPrevious={currentPage > 1}
                          onPrevious={handlePreviousPage}
                          hasNext={currentPage < totalPages}
                          onNext={handleNextPage}
                          label={`Page ${currentPage} of ${totalPages} (${pagination.totalCount} total variants)`}
                        />
                      </InlineStack>
                    </Box>
                  )}
                </>
              ) : (
                <EmptyState
                  heading="No variants found"
                  image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  action={appliedFilters.length > 0 ? {
                    content: 'Clear filters',
                    onAction: () => {
                      setSearchValue('');
                      setSelectedStatus('');
                    },
                  } : undefined}
                >
                  <Text as="p">
                    {appliedFilters.length > 0
                      ? "Try adjusting your search or filters to find what you're looking for."
                      : "This batch doesn't contain any operations."
                    }
                  </Text>
                </EmptyState>
              )}
            </BlockStack>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
