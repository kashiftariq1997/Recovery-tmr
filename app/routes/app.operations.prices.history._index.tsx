import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useActionData, useNavigation, useSubmit, useNavigate, useSearchParams } from "@remix-run/react";
import { useState, useCallback, useEffect } from "react";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  Badge,
  InlineStack,
  Box,
  BlockStack,
  IndexTable,
  Modal,
  Pagination,
  Select,
  EmptyState,
  IndexFilters,
  IndexFiltersMode,
} from "@shopify/polaris";
import { authenticate } from "~/shopify.server";
import { priceManagementService } from "~/services/price-management.server";
import type { ActionProcessor } from "../utils/remix-extension.server";
import { createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import type {
  PriceManagementOperation,
  HistoryFilters
} from "../types/PriceManagement";
import { formatBatchId } from "../utils/batch-id-formatter";

interface LoaderData {
  batches: Array<{ batchId: string; operations: PriceManagementOperation[] }>;
  filters: {
    operationType?: string;
    status?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
  };
  pagination: {
    currentPage: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);

  // Parse filters from URL
  const pageNumber = parseInt(url.searchParams.get("page") || "1", 10);
  const pageSize = parseInt(url.searchParams.get("pageSize") || "50", 10);
  const operationType = url.searchParams.get("operationType") || undefined;
  const status = url.searchParams.get("status") || undefined;
  const search = url.searchParams.get("search") || undefined;
  const dateFrom = url.searchParams.get("dateFrom") || undefined;
  const dateTo = url.searchParams.get("dateTo") || undefined;

  const filters: HistoryFilters = {
    operationType,
    status,
    dateFrom: dateFrom ? new Date(dateFrom) : undefined,
    dateTo: dateTo ? new Date(dateTo) : undefined,
    limit: pageSize,
    offset: (pageNumber - 1) * pageSize,
  };

  try {
    // Get batch history (grouped operations)
    const result = await priceManagementService.getBatchHistory(
      session.shop,
      { ...filters, search }
    );

    const totalPages = Math.max(1, Math.ceil(result.totalCount / pageSize));

    return {
      batches: result.batches,
      filters: {
        operationType,
        status,
        search,
        dateFrom,
        dateTo,
      },
      pagination: {
        currentPage: pageNumber,
        pageSize,
        totalCount: result.totalCount,
        totalPages,
      },
    };
  } catch (error) {
    console.error("Error loading operation history:", error);
    return {
      batches: [],
      filters: {
        operationType,
        status,
        search,
        dateFrom,
        dateTo,
      },
      pagination: {
        currentPage: 1,
        pageSize: 50,
        totalCount: 0,
        totalPages: 1,
      },
    };
  }
};

const actionHandlers: ActionProcessor = {
  rollbackOperation: async ({ admin, session, input }) => {
    try {
      const result = await priceManagementService.startRollbackOperation(
        admin,
        session.shop,
        input.batchId
      );

      return createSuccessResponse(
        result,
        `Rollback operation started. You can monitor progress on the Operations Status page.`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to start rollback operation: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "price-operation-history",
});

export default function PriceOperationHistory() {
  const { batches, filters, pagination } = useLoaderData<LoaderData>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const submit = useSubmit();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isLoading = navigation.state === "loading";
  const isSubmitting = navigation.state === "submitting";

  useAppBridgeLoading(isLoading);
  useActionToast(actionData);

  // Filter state
  const [selectedOperationType, setSelectedOperationType] = useState(filters.operationType || "");
  const [selectedStatus, setSelectedStatus] = useState(filters.status || "");
  const [searchValue, setSearchValue] = useState(filters.search || "");
  const [dateFrom, setDateFrom] = useState(filters.dateFrom || "");
  const [dateTo, setDateTo] = useState(filters.dateTo || "");

  // Rollback modal
  const [rollbackBatchId, setRollbackBatchId] = useState<string | null>(null);
  const [showRollbackModal, setShowRollbackModal] = useState(false);

  // Pagination
  const currentPage = pagination.currentPage;
  const totalPages = pagination.totalPages;

  // Check if any filters are applied
  const hasFilters = selectedOperationType || selectedStatus || searchValue || dateFrom || dateTo;

  // Apply filters with debouncing
  const handleFiltersChange = useCallback(() => {
    const params = new URLSearchParams();
    if (selectedOperationType) params.set("operationType", selectedOperationType);
    if (selectedStatus) params.set("status", selectedStatus);
    if (searchValue) params.set("search", searchValue);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    params.set("page", "1");
    navigate(`?${params.toString()}`);
  }, [selectedOperationType, selectedStatus, searchValue, dateFrom, dateTo, navigate]);

  // Auto-apply filters when they change (debounced)
  useEffect(() => {
    const timeoutId = setTimeout(handleFiltersChange, 300);
    return () => clearTimeout(timeoutId);
  }, [selectedOperationType, selectedStatus, searchValue, dateFrom, dateTo, handleFiltersChange]);

  const handleClearFilters = useCallback(() => {
    setSelectedOperationType("");
    setSelectedStatus("");
    setSearchValue("");
    setDateFrom("");
    setDateTo("");
    navigate('/app/operations/prices/history');
  }, [navigate]);

  // Pagination handlers
  const handlePageChange = useCallback((page: number) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", page.toString());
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

  const handleRollback = (batchId: string) => {
    setRollbackBatchId(batchId);
    setShowRollbackModal(true);
  };

  const confirmRollback = () => {
    if (rollbackBatchId) {
      const formData = new FormData();
      formData.append("action", "rollbackOperation");
      formData.append("batchId", rollbackBatchId);
      submit(formData, { method: "post" });
      setShowRollbackModal(false);
    }
  };

  // Removed unused formatDate function - using inline formatting instead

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
    return action.charAt(0) + action.slice(1).toLowerCase();
  };

  // Filter options
  const operationTypeOptions = [
    { label: 'All Types', value: '' },
    { label: 'Price Update', value: 'PRICE_UPDATE' },
    { label: 'Price Sync', value: 'PRICE_SYNC' },
    { label: 'Rollback', value: 'ROLLBACK' },
  ];

  const statusOptions = [
    { label: 'All Statuses', value: '' },
    { label: 'Pending', value: 'PENDING' },
    { label: 'Completed', value: 'COMPLETED' },
    { label: 'Failed', value: 'FAILED' },
    { label: 'Rolled Back', value: 'ROLLED_BACK' },
  ];

  // Filters for IndexFilters
  const indexFilters = [
    {
      key: 'operationType',
      label: 'Operation Type',
      filter: (
        <Select
          label="Operation Type"
          labelHidden
          options={operationTypeOptions}
          value={selectedOperationType}
          onChange={setSelectedOperationType}
        />
      ),
      shortcut: true,
    },
    {
      key: 'status',
      label: 'Status',
      filter: (
        <Select
          label="Status"
          labelHidden
          options={statusOptions}
          value={selectedStatus}
          onChange={setSelectedStatus}
        />
      ),
      shortcut: true,
    },
  ];

  const appliedFilters = [];
  if (selectedOperationType) {
    const typeLabel = operationTypeOptions.find(option => option.value === selectedOperationType)?.label || selectedOperationType;
    appliedFilters.push({
      key: 'operationType',
      label: `Type: ${typeLabel}`,
      onRemove: () => setSelectedOperationType(''),
    });
  }
  if (selectedStatus) {
    const statusLabel = statusOptions.find(option => option.value === selectedStatus)?.label || selectedStatus;
    appliedFilters.push({
      key: 'status',
      label: `Status: ${statusLabel}`,
      onRemove: () => setSelectedStatus(''),
    });
  }
  if (dateFrom) {
    appliedFilters.push({
      key: 'dateFrom',
      label: `From: ${dateFrom}`,
      onRemove: () => setDateFrom(''),
    });
  }
  if (dateTo) {
    appliedFilters.push({
      key: 'dateTo',
      label: `To: ${dateTo}`,
      onRemove: () => setDateTo(''),
    });
  }

  // Prepare table rows for IndexTable (already grouped by batch)
  const rowMarkup = batches.map(({ batchId, operations: ops }, index) => {
    const firstOp = ops[0];
    const isRollbackable = firstOp.status === "COMPLETED" &&
      firstOp.operationType === "PRICE_UPDATE" &&
      !batchId.startsWith("single-");

    const totalVariants = ops.length;

    return (
      <IndexTable.Row
        id={batchId}
        key={batchId}
        position={index}
      >
        <IndexTable.Cell>
          <Text variant="bodySm" as="span" fontWeight="semibold">
            {formatBatchId(batchId, 'medium')}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          {firstOp.operationType === "PRICE_UPDATE" ? (
            <Badge tone="info">
              {firstOp.operationType.replace(/_/g, " ")}
            </Badge>
          ) : (
            <Badge>
              {firstOp.operationType.replace(/_/g, " ")}
            </Badge>
          )}
        </IndexTable.Cell>
        <IndexTable.Cell>
          {firstOp.operationAction ? (
            <Text variant="bodySm" as="span">
              {getActionLabel(firstOp.operationAction)}
            </Text>
          ) : (
            <Text variant="bodySm" as="span" tone="subdued">—</Text>
          )}
        </IndexTable.Cell>
        <IndexTable.Cell>
          {getStatusBadge(firstOp.status)}
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text variant="bodySm" as="span">
            {totalVariants} {totalVariants === 1 ? "variant" : "variants"}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text variant="bodySm" as="span">
            {new Date(firstOp.executedAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit'
            })}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          {firstOp.completedAt ? (
            <Text variant="bodySm" as="span" tone="subdued">
              {new Date(firstOp.completedAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
              })}
            </Text>
          ) : (
            <Badge tone="warning">Pending</Badge>
          )}
        </IndexTable.Cell>
        <IndexTable.Cell>
          <InlineStack gap="200">
            <Button
              size="slim"
              variant="plain"
              url={`/app/operations/prices/history/${batchId}`}
            >
              View Details
            </Button>
            {isRollbackable && (
              <Button
                size="slim"
                variant="plain"
                tone="critical"
                onClick={() => handleRollback(batchId)}
                disabled={isSubmitting}
              >
                Rollback
              </Button>
            )}
          </InlineStack>
        </IndexTable.Cell>
      </IndexTable.Row>
    );
  });

  return (
    <Page
      fullWidth
      title="Price Operation History"
      subtitle={`${pagination.totalCount} batches${totalPages > 1 ? ` • Page ${currentPage} of ${totalPages}` : ''}`}
      backAction={{ url: "/app/operations/prices" }}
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
        <Layout.Section>
          <Card>
            <IndexFilters
              queryValue={searchValue}
              queryPlaceholder="Search by batch ID..."
              onQueryChange={setSearchValue}
              onQueryClear={() => setSearchValue('')}
              filters={indexFilters}
              appliedFilters={appliedFilters}
              onClearAll={() => {
                setSelectedOperationType('');
                setSelectedStatus('');
                setSearchValue('');
                setDateFrom('');
                setDateTo('');
                navigate('/app/operations/prices/history');
              }}
              mode={IndexFiltersMode.Filtering}
              setMode={() => undefined}
              selected={0}
              tabs={[]}
              canCreateNewView={false}
            />

            {batches.length === 0 ? (
              <EmptyState
                heading="No price operations found"
                image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                action={hasFilters ? {
                  content: 'Clear filters',
                  onAction: handleClearFilters,
                } : undefined}
              >
                <Text as="p">
                  {hasFilters
                    ? "Try adjusting your filters to find what you're looking for."
                    : "Price operations will appear here once you start managing product prices."}
                </Text>
              </EmptyState>
            ) : (
              <IndexTable
                resourceName={{
                  singular: 'price operation',
                  plural: 'price operations',
                }}
                itemCount={batches.length}
                selectable={false}
                headings={[
                  { title: 'Batch' },
                  { title: 'Type' },
                  { title: 'Action' },
                  { title: 'Status' },
                  { title: 'Variants' },
                  { title: 'Started' },
                  { title: 'Completed' },
                  { title: 'Actions' },
                ]}
                loading={isSubmitting}
              >
                {rowMarkup}
              </IndexTable>

            )}

            {totalPages > 1 && (
              <Box padding="400">
                <InlineStack align="center">
                  <Pagination
                    hasPrevious={currentPage > 1}
                    onPrevious={handlePreviousPage}
                    hasNext={currentPage < totalPages}
                    onNext={handleNextPage}
                    label={`Page ${currentPage} of ${totalPages} (${pagination.totalCount} total batches)`}
                  />
                </InlineStack>
              </Box>
            )}
          </Card>
        </Layout.Section>
      </Layout>

      <Modal
        open={showRollbackModal}
        onClose={() => setShowRollbackModal(false)}
        title="Confirm Rollback"
        primaryAction={{
          content: "Rollback",
          onAction: confirmRollback,
          loading: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setShowRollbackModal(false),
          },
        ]}
      >
        <Modal.Section>
          <BlockStack gap="300">
            <Text variant="bodyMd" as="p">
              Are you sure you want to rollback this price operation?
            </Text>
            <Text variant="bodyMd" as="p">
              This will restore the previous prices for all affected variants in this batch.
            </Text>
            <Text variant="bodyMd" as="p" tone="critical">
              This action cannot be undone.
            </Text>
          </BlockStack>
        </Modal.Section>
      </Modal>
    </Page>
  );
}
