import { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Layout, IndexTable, Text, BlockStack, Card, EmptyState, Page, Filters, Button, Modal, Box, InlineStack, ButtonGroup, Badge, Icon, Tooltip, TextField, ChoiceList, ProgressBar, Banner } from "@shopify/polaris";
import type { IndexTableProps } from "@shopify/polaris";
import { AdminOperation, AdminOperationStatus } from "@prisma/client";
import { CheckCircleIcon, AlertCircleIcon, XCircleIcon, ViewIcon, DeleteIcon, InfoIcon, ClockIcon } from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";
import { useLoaderData, useActionData, useSubmit, useNavigate, useNavigation, useSearchParams } from "@remix-run/react";
import { useState, useCallback, useEffect, useMemo } from "react";
import adminOperationsService from "../services/admin-operations.server";
import { OperationProgress } from "../components/OperationProgress";
import { HttpStatusCode } from "axios";
import { AdminOperationType } from "../types/Utils";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import React from "react";


/**
 * Handle React useLayoutEffect SSR warnings with useEffect
 * This follows the recommendation from React team for handling useLayoutEffect in SSR
 */
React.useLayoutEffect = React.useEffect;

/**
 * Define filter options type
 */
interface OperationsFilterState {
  type: string[];
  status: string[];
  timeRange?: string;
}

/**
 * Custom FilterControl component since Polaris v12+ doesn't have ConnectedFilterControl
 */
interface FilterControlProps {
  label: string;
  defaults: { label: string; value: string }[];
  selected: string[];
  onSelect: (value: string[]) => void;
  onClear: () => void;
}

function FilterControl({
  label,
  defaults,
  selected,
  onSelect,
  onClear
}: FilterControlProps) {
  const handleFilterChange = useCallback((value: string[]) => {
    onSelect(value);
  }, [onSelect]);

  return (
    <div>
      <BlockStack gap="200">
        <Text as="p" variant="bodyMd" fontWeight="bold">{label}</Text>
        <ChoiceList
          title={`Filter ${label}`}
          titleHidden
          choices={defaults.map(item => ({
            label: item.label,
            value: item.value,
          }))}
          selected={selected}
          onChange={handleFilterChange}
          allowMultiple
        />
        {selected.length > 0 && (
          <Button onClick={onClear}>
            Clear
          </Button>
        )}
      </BlockStack>
    </div>
  );
}

/**
 * Loader for the operations status page
 * All filtering and pagination is handled server-side in the loader
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);

  // Parse query parameters
  const typeFilter = url.searchParams.get('type')?.split(',') || [];
  const statusFilter = url.searchParams.get('status')?.split(',') || [];
  const timeRange = url.searchParams.get('timeRange') || undefined;
  const searchQuery = url.searchParams.get('search') || "";

  // Parse pagination parameters
  const pageNumber = parseInt(url.searchParams.get('page') || '1', 10);
  const pageSize = parseInt(url.searchParams.get('pageSize') || '10', 10);
  const offset = (pageNumber - 1) * pageSize;

  // Determine time filter based on timeRange
  let createdAtFilter: { gte: Date } | undefined = undefined;
  if (timeRange) {
    const now = new Date();
    if (timeRange === 'today') {
      const todayStart = new Date(now);
      todayStart.setHours(0, 0, 0, 0);
      createdAtFilter = { gte: todayStart };
    } else if (timeRange === 'week') {
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - 7);
      createdAtFilter = { gte: weekStart };
    } else if (timeRange === 'month') {
      const monthStart = new Date(now);
      monthStart.setMonth(now.getMonth() - 1);
      createdAtFilter = { gte: monthStart };
    }
  }

  // Build query options - including search query for server-side filtering
  const queryOptions = {
    type: typeFilter.length > 0 ? typeFilter as AdminOperationType[] : undefined,
    status: statusFilter.length > 0 ? statusFilter.map(status => status as AdminOperationStatus) : undefined,
    limit: pageSize,
    offset: offset,
    createdAt: createdAtFilter,
    search: searchQuery || undefined, // Add search to server-side filtering
  };

  // Fetch operations based on filters with pagination
  const operations = await adminOperationsService.getShopOperations(session.shop, queryOptions);

  // Get total count for pagination
  const totalCount = await adminOperationsService.countShopOperations(session.shop, queryOptions);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  // Get all unique operation types from the database to use in filters
  const dbTypes = await adminOperationsService.getUniqueOperationTypes(session.shop);

  // Get all possible operation types from the enum to ensure we show all types
  const allEnumTypes = Object.values(AdminOperationType);

  // Combine database types with enum types to ensure all types are available in filters
  const allTypes = Array.from(new Set([...dbTypes, ...allEnumTypes]));

  // Count operations by status for summary - get from all operations, not filtered ones
  const statusCounts = {
    RUNNING: 0,
    PENDING: 0,
    COMPLETED: 0,
    FAILED: 0,
    CANCELLED: 0
  };

  // Get status counts from the database for all operations in the shop
  const allStatusCounts = await Promise.all([
    adminOperationsService.countShopOperations(session.shop, { status: [AdminOperationStatus.RUNNING] }),
    adminOperationsService.countShopOperations(session.shop, { status: [AdminOperationStatus.PENDING] }),
    adminOperationsService.countShopOperations(session.shop, { status: [AdminOperationStatus.COMPLETED] }),
    adminOperationsService.countShopOperations(session.shop, { status: [AdminOperationStatus.FAILED] }),
    adminOperationsService.countShopOperations(session.shop, { status: [AdminOperationStatus.CANCELLED] }),
  ]);

  statusCounts.RUNNING = allStatusCounts[0];
  statusCounts.PENDING = allStatusCounts[1];
  statusCounts.COMPLETED = allStatusCounts[2];
  statusCounts.FAILED = allStatusCounts[3];
  statusCounts.CANCELLED = allStatusCounts[4];

  return {
    operations,
    availableFilters: {
      types: allTypes,
      statuses: Object.values(AdminOperationStatus)
    },
    appliedFilters: {
      type: typeFilter,
      status: statusFilter,
      timeRange
    },
    statusCounts,
    pagination: {
      totalCount,
      pageSize,
      currentPage: pageNumber,
      totalPages: totalPages // Use the calculated totalPages variable
    }
  };
};

// Types for our action handlers
interface GetOperationInput {
  operationId: string;
}

interface CancelOperationInput {
  operationId: string;
  reason: string;
}

interface DeleteOperationInput {
  operationId: string;
}

interface BulkDeleteOperationsInput {
  operationIds?: string[];
  types?: string[];
  deleteAll?: boolean;
}

/**
 * Define operation action handlers with consistent error handling
 */
const handlers: ActionProcessor = {
  getOperation: async ({ input }: { input: GetOperationInput }) => {
    try {
      if (!input.operationId) {
        return createErrorResponse("Operation ID is required");
      }

      const operation = await adminOperationsService.getOperation(input.operationId);
      if (!operation) {
        return createErrorResponse(`Operation with ID ${input.operationId} not found`);
      }

      return createSuccessResponse({ operation });
    } catch (error) {
      console.error("Failed to get operation:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  cancelOperation: async ({ input }: { input: CancelOperationInput }) => {
    try {
      if (!input.operationId) {
        return createErrorResponse("Operation ID is required");
      }
      if (!input.reason) {
        return createErrorResponse("Cancellation reason is required");
      }

      const operation = await adminOperationsService.getOperation(input.operationId);
      if (!operation) {
        return createErrorResponse(`Operation with ID ${input.operationId} not found`);
      }

      const updatedOperation = await adminOperationsService.updateOperation(input.operationId, {
        status: AdminOperationStatus.CANCELLED,
        data: { cancellationReason: input.reason }
      });

      return createSuccessResponse({ operation: updatedOperation });
    } catch (error) {
      console.error("Failed to cancel operation:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  deleteOperation: async ({ input }: { input: DeleteOperationInput }) => {
    /**
     * Delete operation handler
     * @param input - The delete operation input containing operationId
     */
    try {
      if (!input.operationId) {
        return createErrorResponse("Operation ID is required");
      }

      await adminOperationsService.deleteOperation(input.operationId);
      return createSuccessResponse(null, "Operation deleted successfully");
    } catch (error) {
      console.error("Failed to delete operation:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  bulkDeleteOperations: async ({ session, input }: { session: any; input: BulkDeleteOperationsInput }) => {
    /**
     * Bulk delete operations handler
     * @param input - The bulk delete input containing operationIds, types, or deleteAll flag
     */
    try {
      const { operationIds, types, deleteAll } = input;

      if (!operationIds && !types && !deleteAll) {
        return createErrorResponse("At least one selection criteria is required");
      }

      let operationsToDelete: string[] = [];

      if (deleteAll) {
        // Get all operation IDs for the shop
        const allOperations = await adminOperationsService.getShopOperations(session.shop, { limit: 10000 });
        operationsToDelete = allOperations.map(op => op.id);
      } else if (operationIds && operationIds.length > 0) {
        operationsToDelete = operationIds;
      } else if (types && types.length > 0) {
        // Get operations by types
        const operationsByType = await adminOperationsService.getShopOperations(session.shop, {
          type: types as AdminOperationType[],
          limit: 10000
        });
        operationsToDelete = operationsByType.map(op => op.id);
      }

      if (operationsToDelete.length === 0) {
        return createSuccessResponse(null, "No operations found to delete");
      }

      // Delete operations in batches to avoid overwhelming the database
      const batchSize = 50;
      let deletedCount = 0;

      for (let i = 0; i < operationsToDelete.length; i += batchSize) {
        const batch = operationsToDelete.slice(i, i + batchSize);
        await Promise.all(batch.map(id => adminOperationsService.deleteOperation(id)));
        deletedCount += batch.length;
      }

      return createSuccessResponse(
        { deletedCount, totalRequested: operationsToDelete.length },
        `Successfully deleted ${deletedCount} operations`
      );
    } catch (error) {
      console.error("Failed to bulk delete operations:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  }
};

/**
 * Action function to handle AJAX requests to this route
 */
export const action = createAction(handlers, {
  source: "status"
});

/**
 * Main component for the operations status page
 *
 * This component provides a comprehensive dashboard for monitoring and managing
 * background operations in a Shopify shop. It includes:
 * - Server-side filtering and pagination
 * - Real-time operation status monitoring
 * - Operation management actions (view, cancel, delete)
 * - Active operations tracking
 * - Responsive UI with accessibility features
 *
 * @returns JSX.Element - The operations dashboard page
 */
export default function OperationsStatusPage() {
  const {
    operations,
    availableFilters,
    appliedFilters,
    statusCounts,
    pagination
  } = useLoaderData<typeof loader>();

  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const returnPath = searchParams.get('returnTo');

  // Track refresh loading state
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Loading states
  const isLoading = navigation.state === "loading";
  const isSubmitting = navigation.state === "submitting";

  /** State for the selected operation in the modal */
  const [selectedOperation, setSelectedOperation] = useState<AdminOperation | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  /** State for bulk delete modal */
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [bulkDeleteSelection, setBulkDeleteSelection] = useState<'all' | 'types'>('all');
  const [selectedTypesForBulkDelete, setSelectedTypesForBulkDelete] = useState<string[]>([]);

  /** Filter state - synchronized with URL parameters */
  const [queryValue, setQueryValue] = useState<string>(searchParams.get('search') || "");
  const [appliedFilterState, setAppliedFilterState] = useState<OperationsFilterState>(() => ({
    type: appliedFilters.type || [],
    status: appliedFilters.status || [],
    timeRange: appliedFilters.timeRange
  }));

  // Add return button if returnTo is present
  const backAction = returnPath ? {
    content: "Back",
    onAction: () => navigate(returnPath)
  } : undefined;

  // Use the new custom hook instead of inline useEffect
  useActionToast(actionData);

  // App Bridge loading with proper timing and cleanup
  useAppBridgeLoading(isLoading);

  /** Update selectedOperation when action returns an operation */
  useEffect(() => {
    if (actionData?.operation) {
      setSelectedOperation(actionData.operation);
    }
  }, [actionData]);

  /** Reset refresh loading state when navigation completes */
  useEffect(() => {
    if (navigation.state === 'idle' && isRefreshing) {
      setIsRefreshing(false);
      // Optional: Show a subtle success indication
      // You could add a toast here if desired
    }
  }, [navigation.state, isRefreshing]);

  /**
   * Handles page change for pagination - next page
   */
  const handleNextPage = useCallback(() => {
    const params = new URLSearchParams(searchParams);
    params.set('page', (pagination.currentPage + 1).toString());
    navigate(`?${params.toString()}`);
  }, [pagination.currentPage, navigate, searchParams]);

  /**
   * Handles page change for pagination - previous page
   */
  const handlePreviousPage = useCallback(() => {
    const params = new URLSearchParams(searchParams);
    params.set('page', (pagination.currentPage - 1).toString());
    navigate(`?${params.toString()}`);
  }, [pagination.currentPage, navigate, searchParams]);

  /**
   * Refreshes all operations data
   */
  const handleRefreshAllOperations = useCallback(() => {
    setIsRefreshing(true);
    // Preserve all current URL parameters when refreshing
    const currentParams = new URLSearchParams(searchParams);
    navigate(`?${currentParams.toString()}`, { replace: true });
  }, [navigate, searchParams]);

  /**
   * Refreshes the selected operation
   */
  const handleRefreshOperation = useCallback(() => {
    if (selectedOperation?.id) {
      submit(
        { action: "getOperation", operationId: selectedOperation.id },
        { method: "post", encType: "application/json" }
      );
    }
  }, [selectedOperation, submit]);

  /**
   * Safely converts operation data with proper date handling
   */
  const createTypedOperation = useCallback((operation: AdminOperation): AdminOperation => {
    return {
      ...operation,
      createdAt: typeof operation.createdAt === 'string' ? new Date(operation.createdAt) : operation.createdAt,
      updatedAt: typeof operation.updatedAt === 'string' ? new Date(operation.updatedAt) : operation.updatedAt,
    };
  }, []);

  /**
   * Opens the modal with the selected operation using proper typing
   */
  const handleViewOperation = useCallback((operation: AdminOperation) => {
    setSelectedOperation(createTypedOperation(operation));
    setIsViewModalOpen(true);
  }, [createTypedOperation]);

  /**
   * Opens the delete confirmation modal using proper typing
   */
  const handleDeleteClick = useCallback((operation: AdminOperation) => {
    setSelectedOperation(createTypedOperation(operation));
    setIsDeleteModalOpen(true);
  }, [createTypedOperation]);

  /**
   * Opens the cancel confirmation modal using proper typing
   */
  const handleCancelClick = useCallback((operation: AdminOperation) => {
    setSelectedOperation(createTypedOperation(operation));
    setIsCancelModalOpen(true);
  }, [createTypedOperation]);

  /**
   * Performs the delete operation with proper error handling
   */
  const handleConfirmDelete = useCallback(() => {
    if (selectedOperation?.id) {
      submit(
        { action: "deleteOperation", operationId: selectedOperation.id },
        { method: "post", encType: "application/json" }
      );
      setIsDeleteModalOpen(false);
    }
  }, [selectedOperation, submit]);

  /**
   * Performs the cancel operation with proper error handling
   */
  const handleConfirmCancel = useCallback(() => {
    if (selectedOperation?.id) {
      submit(
        { action: "cancelOperation", operationId: selectedOperation.id, reason: cancelReason },
        { method: "post", encType: "application/json" }
      );
      setIsCancelModalOpen(false);
      setCancelReason("");
    }
  }, [selectedOperation, cancelReason, submit]);

  /**
   * Closes the operation modal
   */
  const handleCloseModal = useCallback(() => {
    setIsViewModalOpen(false);
  }, []);

  /**
   * Closes the delete modal
   */
  const handleCloseDeleteModal = useCallback(() => {
    setIsDeleteModalOpen(false);
  }, []);

  /**
   * Closes the cancel modal
   */
  const handleCloseCancelModal = useCallback(() => {
    setIsCancelModalOpen(false);
    setCancelReason("");
  }, []);

  /**
   * Opens the bulk delete modal
   */
  const handleBulkDeleteClick = useCallback(() => {
    setIsBulkDeleteModalOpen(true);
  }, []);

  /**
   * Closes the bulk delete modal
   */
  const handleCloseBulkDeleteModal = useCallback(() => {
    setIsBulkDeleteModalOpen(false);
    setBulkDeleteSelection('all');
    setSelectedTypesForBulkDelete([]);
  }, []);

  /**
   * Handles bulk delete selection change
   */
  const handleBulkDeleteSelectionChange = useCallback((value: string[]) => {
    setBulkDeleteSelection(value[0] as 'all' | 'types');
  }, []);

  /**
   * Handles type selection for bulk delete
   */
  const handleBulkDeleteTypeChange = useCallback((value: string[]) => {
    setSelectedTypesForBulkDelete(value);
  }, []);

  /**
   * Performs the bulk delete operation
   */
  const handleConfirmBulkDelete = useCallback(() => {
    const input: BulkDeleteOperationsInput = {};

    if (bulkDeleteSelection === 'all') {
      input.deleteAll = true;
    } else if (bulkDeleteSelection === 'types' && selectedTypesForBulkDelete.length > 0) {
      input.types = selectedTypesForBulkDelete;
    } else {
      return; // Invalid selection
    }

    submit(
      { action: "bulkDeleteOperations", ...input },
      { method: "post", encType: "application/json" }
    );
    setIsBulkDeleteModalOpen(false);
  }, [bulkDeleteSelection, selectedTypesForBulkDelete, submit]);

  /**
   * Applies filters to the URL
   */
  const applyFiltersToURL = useCallback((filters: OperationsFilterState) => {
    // Start with current search params to preserve non-filter parameters like returnTo
    const params = new URLSearchParams(searchParams);

    // Reset to page 1 when filters change
    params.set('page', '1');

    // Update filter parameters
    if (filters.type.length > 0) {
      params.set('type', filters.type.join(','));
    } else {
      params.delete('type');
    }

    if (filters.status.length > 0) {
      params.set('status', filters.status.join(','));
    } else {
      params.delete('status');
    }

    if (filters.timeRange) {
      params.set('timeRange', filters.timeRange);
    } else {
      params.delete('timeRange');
    }

    navigate(`?${params.toString()}`);
  }, [navigate, searchParams]);

  /**
   * Handles changes to operation type filter
   */
  const handleTypeChange = useCallback((value: string[]) => {
    const newFilters = { ...appliedFilterState, type: value };
    setAppliedFilterState(newFilters);
    applyFiltersToURL(newFilters);
  }, [appliedFilterState, applyFiltersToURL]);

  /**
   * Handles changes to operation status filter
   */
  const handleStatusChange = useCallback((value: string[]) => {
    const newFilters = { ...appliedFilterState, status: value };
    setAppliedFilterState(newFilters);
    applyFiltersToURL(newFilters);
  }, [appliedFilterState, applyFiltersToURL]);

  /**
   * Handles changes to time range filter
   */
  const handleTimeRangeChange = useCallback((value: string[]) => {
    const newFilters = { ...appliedFilterState, timeRange: value[0] };
    setAppliedFilterState(newFilters);
    applyFiltersToURL(newFilters);
  }, [appliedFilterState, applyFiltersToURL]);

  /**
   * Handles search query changes by updating the URL with debouncing
   */
  const handleQueryChange = useCallback((value: string) => {
    setQueryValue(value);
  }, []);

  /**
   * Effect to handle debounced search updates
   * Uses a ref to track if this is an internal update to prevent loops
   */
  useEffect(() => {
    const currentSearchQuery = searchParams.get('search') || '';

    // If query value matches current URL, don't update
    if (queryValue === currentSearchQuery) {
      return;
    }

    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (queryValue.trim()) {
        params.set('search', queryValue.trim());
      } else {
        params.delete('search');
      }
      // Only reset to page 1 when search changes
      params.set('page', '1');
      navigate(`?${params.toString()}`);
    }, 500);

    return () => clearTimeout(timer);
  }, [queryValue, navigate, searchParams]);

  /**
   * Handles removing the type filter
   */
  const handleTypeRemove = useCallback(() => {
    const newFilters = { ...appliedFilterState, type: [] };
    setAppliedFilterState(newFilters);
    applyFiltersToURL(newFilters);
  }, [appliedFilterState, applyFiltersToURL]);

  /**
   * Handles removing the status filter
   */
  const handleStatusRemove = useCallback(() => {
    const newFilters = { ...appliedFilterState, status: [] };
    setAppliedFilterState(newFilters);
    applyFiltersToURL(newFilters);
  }, [appliedFilterState, applyFiltersToURL]);

  /**
   * Handles removing the time range filter
   */
  const handleTimeRangeRemove = useCallback(() => {
    const newFilters = { ...appliedFilterState, timeRange: undefined };
    setAppliedFilterState(newFilters);
    applyFiltersToURL(newFilters);
  }, [appliedFilterState, applyFiltersToURL]);

  /**
   * Clears the search query by updating the URL
   */
  const handleQueryClear = useCallback(() => {
    setQueryValue("");
    const params = new URLSearchParams(searchParams);
    params.delete('search');
    // Reset to page 1 when search changes
    params.set('page', '1');
    navigate(`?${params.toString()}`);
  }, [navigate, searchParams]);

  /**
   * Clears all filters by navigating to the base URL
   * This will reset all search params and trigger a new page load with default filters
   * Preserves non-filter parameters like returnTo
   */
  const handleClearAll = useCallback(() => {
    setAppliedFilterState({ type: [], status: [], timeRange: undefined });
    setQueryValue("");

    // Preserve non-filter parameters like returnTo
    const params = new URLSearchParams(searchParams);
    const returnTo = params.get('returnTo');

    const newParams = new URLSearchParams();
    if (returnTo) {
      newParams.set('returnTo', returnTo);
    }

    const newUrl = newParams.toString() ? `?${newParams.toString()}` : '.';
    navigate(newUrl, { replace: true });
  }, [navigate, searchParams]);


  /**
   * Checks if a value is empty
   */
  const isEmpty = useCallback((value: string[] | string | null | undefined): boolean => {
    if (Array.isArray(value)) {
      return value.length === 0;
    } else {
      return value === '' || value == null;
    }
  }, []);

  /**
   * Gets a human-readable label for a time range
   */
  const getTimeRangeLabel = useCallback((timeRange: string): string => {
    switch (timeRange) {
      case 'today':
        return 'Today';
      case 'week':
        return 'Last 7 days';
      case 'month':
        return 'Last 30 days';
      default:
        return timeRange;
    }
  }, []);

  /**
   * Converts an operation type to a more readable format
   */
  const getOperationTypeLabel = useCallback((type: string) => {
    const typeWithSpaces = type.replace(/_/g, ' ');
    return typeWithSpaces
      .split(' ')
      .map(word => word.charAt(0) + word.slice(1).toLowerCase())
      .join(' ');
  }, []);

  /**
   * Creates a human-readable label for a filter
   */
  const disambiguateLabel = useCallback((key: string, value: string[] | string): string => {
    switch (key) {
      case 'type':
        return `Type: ${Array.isArray(value) ? value.map((val: string) => getOperationTypeLabel(val)).join(', ') : getOperationTypeLabel(value)}`;
      case 'status':
        return `Status: ${Array.isArray(value) ? value.join(', ') : value}`;
      case 'timeRange':
        return `Time: ${getTimeRangeLabel(typeof value === 'string' ? value : value[0])}`;
      default:
        return String(value);
    }
  }, [getOperationTypeLabel, getTimeRangeLabel]);

  /**
   * Gets a badge with the appropriate tone based on operation status
   */
  const getStatusBadge = useCallback((status: AdminOperationStatus) => {
    let tone: "success" | "critical" | "info" | "warning" | undefined;

    switch (status) {
      case AdminOperationStatus.COMPLETED:
        tone = "success";
        break;
      case AdminOperationStatus.FAILED:
        tone = "critical";
        break;
      case AdminOperationStatus.CANCELLED:
        tone = "warning";
        break;
      case AdminOperationStatus.RUNNING:
        tone = "info";
        break;
      case AdminOperationStatus.PENDING:
        tone = "info";
        break;
      default:
        tone = undefined;
    }

    return (
      <InlineStack gap="100" align="space-between" wrap={false}>
        {getStatusIcon(status)}
        <Badge tone={tone}>{status}</Badge>
      </InlineStack>
    );
  }, []);

  /**
   * Gets an icon for the operation status
   */
  const getStatusIcon = useCallback((status: AdminOperationStatus) => {
    switch (status) {
      case AdminOperationStatus.COMPLETED:
        return <Icon source={CheckCircleIcon} tone="success" />;
      case AdminOperationStatus.FAILED:
        return <Icon source={AlertCircleIcon} tone="critical" />;
      case AdminOperationStatus.CANCELLED:
        return <Icon source={XCircleIcon} tone="warning" />;
      case AdminOperationStatus.RUNNING:
        return <Icon source={ClockIcon} tone="info" />;
      case AdminOperationStatus.PENDING:
        return <Icon source={InfoIcon} tone="info" />;
      default:
        return <Icon source={InfoIcon} tone="caution" />;
    }
  }, []);

  /**
   * Formats a date for display
   */
  const formatDate = useCallback((date: string) => {
    return new Date(date).toLocaleString();
  }, []);

  /**
   * Filter definitions for the filter component
   */
  const filters = useMemo(() => [
    {
      key: 'type',
      label: 'Type',
      filter: (
        <FilterControl
          label="Type"
          defaults={availableFilters.types.map(type => ({
            label: getOperationTypeLabel(type),
            value: type
          }))}
          selected={appliedFilterState.type}
          onSelect={handleTypeChange}
          onClear={handleTypeRemove}
        />
      ),
      shortcut: true,
    },
    {
      key: 'status',
      label: 'Status',
      filter: (
        <FilterControl
          label="Status"
          defaults={availableFilters.statuses.map(status => ({
            label: status,
            value: status
          }))}
          selected={appliedFilterState.status}
          onSelect={handleStatusChange}
          onClear={handleStatusRemove}
        />
      ),
      shortcut: true,
    },
    {
      key: 'timeRange',
      label: 'Time Range',
      filter: (
        <FilterControl
          label="Time Range"
          defaults={[
            { label: 'Today', value: 'today' },
            { label: 'Last 7 days', value: 'week' },
            { label: 'Last 30 days', value: 'month' },
          ]}
          selected={appliedFilterState.timeRange ? [appliedFilterState.timeRange] : []}
          onSelect={handleTimeRangeChange}
          onClear={handleTimeRangeRemove}
        />
      ),
      shortcut: true,
    },
  ], [
    availableFilters.statuses,
    availableFilters.types,
    appliedFilterState.status,
    appliedFilterState.type,
    appliedFilterState.timeRange,
    handleStatusChange,
    handleStatusRemove,
    handleTimeRangeChange,
    handleTimeRangeRemove,
    handleTypeChange,
    handleTypeRemove,
    getOperationTypeLabel
  ]);

  /**
   * Applied filter items to display
   */
  const filterItems = useMemo(() => {
    const items = [];

    if (!isEmpty(appliedFilterState.type)) {
      items.push({
        key: 'type',
        label: disambiguateLabel('type', appliedFilterState.type),
        onRemove: handleTypeRemove,
      });
    }

    if (!isEmpty(appliedFilterState.status)) {
      items.push({
        key: 'status',
        label: disambiguateLabel('status', appliedFilterState.status),
        onRemove: handleStatusRemove,
      });
    }

    if (appliedFilterState.timeRange) {
      items.push({
        key: 'timeRange',
        label: disambiguateLabel('timeRange', appliedFilterState.timeRange),
        onRemove: handleTimeRangeRemove,
      });
    }

    return items;
  }, [
    appliedFilterState.status,
    appliedFilterState.timeRange,
    appliedFilterState.type,
    disambiguateLabel,
    handleStatusRemove,
    handleTimeRangeRemove,
    handleTypeRemove,
    isEmpty
  ]);

  /**
   * Get status counts for the summary
   */
  const operationStats = useMemo(() => {
    return [
      { status: 'RUNNING', count: statusCounts.RUNNING, label: 'Running' },
      { status: 'PENDING', count: statusCounts.PENDING, label: 'Pending' },
      { status: 'COMPLETED', count: statusCounts.COMPLETED, label: 'Completed' },
      { status: 'FAILED', count: statusCounts.FAILED, label: 'Failed' },
      { status: 'CANCELLED', count: statusCounts.CANCELLED, label: 'Cancelled' }
    ];
  }, [statusCounts]);

  /**
   * Helper to check if operation is active
   */
  const isOperationActive = useCallback((status: AdminOperationStatus) => {
    return status === AdminOperationStatus.RUNNING || status === AdminOperationStatus.PENDING;
  }, []);

  /**
   * Helper to check if operation is complete
   */
  const isOperationComplete = useCallback((status: AdminOperationStatus) => {
    return status === AdminOperationStatus.COMPLETED ||
      status === AdminOperationStatus.FAILED ||
      status === AdminOperationStatus.CANCELLED;
  }, []);

  return (
    <Page
      title="Operations Dashboard"
      backAction={backAction}
      primaryAction={{
        content: "Refresh All Operations",
        onAction: handleRefreshAllOperations,
        loading: isRefreshing || isSubmitting
      }}
      secondaryActions={[
        {
          content: "Bulk Delete",
          onAction: handleBulkDeleteClick,
          destructive: true,
          disabled: isSubmitting
        }
      ]}
    >
      <Layout>
        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <BlockStack gap="200">
                <Text as="h2" variant="headingMd">
                  Operations Status
                </Text>
                <Text as="p">
                  Monitor and manage background operations in your shop.
                </Text>
              </BlockStack>

              {/* Status summary */}
              <Card padding="400">
                <InlineStack gap="400" wrap={false} align="space-around">
                  {operationStats.map(stat => (
                    <Tooltip key={stat.status} content={`${stat.label} Operations`}>
                      <InlineStack
                        gap="100"
                        blockAlign="center"
                        wrap={false}
                        align="center"
                      >
                        {getStatusIcon(stat.status as AdminOperationStatus)}
                        <InlineStack gap="100">
                          <Text as="p" variant="bodyMd">{stat.count}</Text>
                          <Text as="p" variant="bodySm">{stat.label}</Text>
                        </InlineStack>
                      </InlineStack>
                    </Tooltip>
                  ))}
                </InlineStack>
              </Card>

              <Card padding="0">
                <Filters
                  queryValue={queryValue}
                  queryPlaceholder="Search operations"
                  filters={filters}
                  appliedFilters={filterItems}
                  onQueryChange={handleQueryChange}
                  onQueryClear={handleQueryClear}
                  onClearAll={handleClearAll}
                />

                {operations.length > 0 ? (
                  <IndexTable
                    itemCount={pagination.totalCount}
                    headings={[
                      { title: 'Type' },
                      { title: 'Status' },
                      { title: 'Progress' },
                      { title: 'Created/Updated' },
                      { title: 'Actions' }
                    ]}
                    selectable={false}
                    pagination={{
                      hasNext: pagination.currentPage < pagination.totalPages,
                      hasPrevious: pagination.currentPage > 1,
                      onNext: handleNextPage,
                      onPrevious: handlePreviousPage
                    }}
                  >
                    {operations.map((operation, index) => {
                      // Create a properly typed operation object
                      const typedOperation: AdminOperation = {
                        ...operation,
                        createdAt: typeof operation.createdAt === 'string' ? new Date(operation.createdAt) : operation.createdAt,
                        updatedAt: typeof operation.updatedAt === 'string' ? new Date(operation.updatedAt) : operation.updatedAt,
                      };

                      return (
                        <IndexTable.Row
                          id={operation.id}
                          key={operation.id}
                          position={index}
                        >
                          <IndexTable.Cell>
                            <Text as="p" fontWeight="bold">
                              {getOperationTypeLabel(operation.type)}
                            </Text>
                            {operation.name && (
                              <Text as="p" variant="bodySm" tone="subdued">
                                {operation.name}
                              </Text>
                            )}
                          </IndexTable.Cell>
                          <IndexTable.Cell>
                            {getStatusBadge(operation.status)}
                          </IndexTable.Cell>
                          <IndexTable.Cell>
                            <Box width="150px">
                              <InlineStack gap="100" blockAlign="center" align="end" wrap={false}>
                                <ProgressBar
                                  progress={operation.progress || 0}
                                  size="small"
                                  tone={(() => {
                                    switch (operation.status) {
                                      case AdminOperationStatus.COMPLETED:
                                        return "success";
                                      case AdminOperationStatus.FAILED:
                                        return "critical";
                                      case AdminOperationStatus.CANCELLED:
                                        return "primary";
                                      case AdminOperationStatus.RUNNING:
                                        return "highlight";
                                      case AdminOperationStatus.PENDING:
                                        return "highlight";
                                      default:
                                        return "highlight";
                                    }
                                  })()}
                                />
                                <Text as="span" variant="bodySm">
                                  {parseFloat((operation.progress || 0).toFixed(1))}%
                                </Text>
                              </InlineStack>
                            </Box>
                          </IndexTable.Cell>
                          <IndexTable.Cell>
                            <Tooltip content={`Created: ${typedOperation.createdAt.toLocaleString()}, Updated: ${typedOperation.updatedAt.toLocaleString()}`}>
                              <BlockStack gap="100">
                                <Text as="span" variant="bodySm">
                                  Created: {formatDate(typedOperation.createdAt.toString())}
                                </Text>
                                <Text as="span" variant="bodySm" tone="subdued">
                                  Updated: {formatDate(typedOperation.updatedAt.toString())}
                                </Text>
                              </BlockStack>
                            </Tooltip>
                          </IndexTable.Cell>
                          <IndexTable.Cell>
                            <InlineStack gap="200" wrap={false}>
                              <ButtonGroup>
                                <Button
                                  variant="tertiary"
                                  onClick={() => handleViewOperation(typedOperation)}
                                  icon={ViewIcon}
                                  accessibilityLabel={`View details for ${getOperationTypeLabel(operation.type)} operation`}
                                />
                                {isOperationActive(operation.status) && (
                                  <Button
                                    variant="tertiary"
                                    onClick={() => handleCancelClick(typedOperation)}
                                    icon={XCircleIcon}
                                    tone="critical"
                                    accessibilityLabel={`Cancel ${getOperationTypeLabel(operation.type)} operation`}
                                  />
                                )}
                                {isOperationComplete(operation.status) && (
                                  <Button
                                    variant="tertiary"
                                    onClick={() => handleDeleteClick(typedOperation)}
                                    icon={DeleteIcon}
                                    tone="critical"
                                    accessibilityLabel={`Delete ${getOperationTypeLabel(operation.type)} operation`}
                                  />
                                )}
                              </ButtonGroup>
                            </InlineStack>
                          </IndexTable.Cell>
                        </IndexTable.Row>
                      );
                    })}
                  </IndexTable>
                ) : (
                  <Box padding="500">
                    <EmptyState
                      heading="No operations found"
                      image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                    >
                      <p>No operations match the current filter criteria. Try adjusting your filters.</p>
                      {filterItems.length > 0 && (
                        <Box paddingBlockStart="400">
                          <Button onClick={handleClearAll}>Clear filters</Button>
                        </Box>
                      )}
                    </EmptyState>
                  </Box>
                )}
              </Card>
            </BlockStack>
          </Card>
        </Layout.Section>
      </Layout>

      {/* View Operation Modal */}
      <Modal
        open={isViewModalOpen}
        onClose={handleCloseModal}
        title="Operation Details"
        primaryAction={{
          content: 'Close',
          onAction: handleCloseModal,
        }}
      >
        <Modal.Section>
          {selectedOperation ? (
            <OperationProgress
              operation={selectedOperation}
              onRefresh={handleRefreshOperation}
              showDetails={true}
            />
          ) : (
            <Box padding="500">
              <Text as="p">Loading operation details...</Text>
            </Box>
          )}
        </Modal.Section>
      </Modal>

      {/* Delete Operation Modal */}
      <Modal
        open={isDeleteModalOpen}
        onClose={handleCloseDeleteModal}
        title="Delete Operation"
        primaryAction={{
          content: 'Delete',
          onAction: handleConfirmDelete,
          destructive: true
        }}
        secondaryActions={[
          {
            content: 'Cancel',
            onAction: handleCloseDeleteModal,
          }
        ]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <Text as="p">
              Are you sure you want to delete this operation? This action cannot be undone and all operation data will be permanently removed.
            </Text>

            {selectedOperation && (
              <Banner tone="warning">
                <BlockStack gap="200">
                  <Text as="p">
                    <Text as="span" fontWeight="bold">Operation:</Text> {selectedOperation.name || getOperationTypeLabel(selectedOperation.type)}
                  </Text>
                  <Text as="p">
                    <Text as="span" fontWeight="bold">Status:</Text> {selectedOperation.status}
                  </Text>
                  <Text as="p">
                    <Text as="span" fontWeight="bold">Created:</Text> {formatDate(selectedOperation.createdAt.toString())}
                  </Text>
                  {selectedOperation.progress !== undefined && (
                    <Text as="p">
                      <Text as="span" fontWeight="bold">Progress:</Text> {selectedOperation.progress}%
                    </Text>
                  )}
                </BlockStack>
              </Banner>
            )}
          </BlockStack>
        </Modal.Section>
      </Modal>

      {/* Cancel Operation Modal */}
      <Modal
        open={isCancelModalOpen}
        onClose={handleCloseCancelModal}
        title="Cancel Operation"
        primaryAction={{
          content: 'Cancel Operation',
          onAction: handleConfirmCancel,
          destructive: true,
          disabled: cancelReason.trim() === ""
        }}
        secondaryActions={[
          {
            content: 'Keep Running',
            onAction: handleCloseCancelModal,
          }
        ]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <Text as="p">
              Are you sure you want to cancel this operation? This action cannot be undone.
            </Text>

            {selectedOperation && (
              <Banner tone="warning">
                <BlockStack gap="200">
                  <Text as="p">
                    <Text as="span" fontWeight="bold">Operation:</Text> {selectedOperation.name || getOperationTypeLabel(selectedOperation.type)}
                  </Text>
                  <Text as="p">
                    <Text as="span" fontWeight="bold">Status:</Text> {selectedOperation.status}
                  </Text>
                  <Text as="p">
                    <Text as="span" fontWeight="bold">Created:</Text> {formatDate(selectedOperation.createdAt.toString())}
                  </Text>
                </BlockStack>
              </Banner>
            )}

            <TextField
              label="Cancellation Reason"
              value={cancelReason}
              onChange={setCancelReason}
              autoComplete="off"
              placeholder="Enter the reason for cancellation..."
              error={cancelReason.trim() === "" ? "Reason is required" : undefined}
              requiredIndicator
              helpText="Please provide a clear reason for cancelling this operation."
            />
          </BlockStack>
        </Modal.Section>
      </Modal>

      {/* Bulk Delete Operations Modal */}
      <Modal
        open={isBulkDeleteModalOpen}
        onClose={handleCloseBulkDeleteModal}
        title="Bulk Delete Operations"
        primaryAction={{
          content: 'Delete Operations',
          onAction: handleConfirmBulkDelete,
          destructive: true,
          disabled: bulkDeleteSelection === 'types' && selectedTypesForBulkDelete.length === 0
        }}
        secondaryActions={[
          {
            content: 'Cancel',
            onAction: handleCloseBulkDeleteModal,
          }
        ]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <Text as="p">
              Select which operations you want to delete. This action cannot be undone and all selected operation data will be permanently removed.
            </Text>

            <Banner tone="warning">
              <Text as="p">
                <Text as="span" fontWeight="bold">Warning:</Text> This will permanently delete all selected operations and cannot be undone.
              </Text>
            </Banner>

            <ChoiceList
              title="Delete Options"
              choices={[
                {
                  label: 'Delete all operations',
                  value: 'all',
                  helpText: 'This will delete all operations in your shop'
                },
                {
                  label: 'Delete operations by type',
                  value: 'types',
                  helpText: 'Select specific operation types to delete'
                }
              ]}
              selected={[bulkDeleteSelection]}
              onChange={handleBulkDeleteSelectionChange}
            />

            {bulkDeleteSelection === 'types' && (
              <BlockStack gap="200">
                <Text as="h3" variant="headingMd">Select Operation Types</Text>
                <ChoiceList
                  title="Operation Types"
                  titleHidden
                  choices={availableFilters.types.map(type => ({
                    label: getOperationTypeLabel(type),
                    value: type,
                  }))}
                  selected={selectedTypesForBulkDelete}
                  onChange={handleBulkDeleteTypeChange}
                  allowMultiple
                />
                {selectedTypesForBulkDelete.length === 0 && (
                  <Text as="p" variant="bodySm" tone="subdued">
                    Please select at least one operation type to delete.
                  </Text>
                )}
              </BlockStack>
            )}

            {bulkDeleteSelection === 'all' && (
              <Banner tone="critical">
                <BlockStack gap="200">
                  <Text as="p">
                    <Text as="span" fontWeight="bold">This will delete ALL operations</Text> in your shop, including:
                  </Text>
                  <BlockStack gap="100">
                    {operationStats.map(stat => (
                      <Text key={stat.status} as="p" variant="bodySm">
                        • {stat.label}: {stat.count} operations
                      </Text>
                    ))}
                  </BlockStack>
                </BlockStack>
              </Banner>
            )}

            {bulkDeleteSelection === 'types' && selectedTypesForBulkDelete.length > 0 && (
              <Banner tone="critical">
                <BlockStack gap="200">
                  <Text as="p">
                    <Text as="span" fontWeight="bold">This will delete all operations of the following types:</Text>
                  </Text>
                  <BlockStack gap="100">
                    {selectedTypesForBulkDelete.map(type => (
                      <Text key={type} as="p" variant="bodySm">
                        • {getOperationTypeLabel(type)}
                      </Text>
                    ))}
                  </BlockStack>
                </BlockStack>
              </Banner>
            )}
          </BlockStack>
        </Modal.Section>
      </Modal>
    </Page>
  );
}