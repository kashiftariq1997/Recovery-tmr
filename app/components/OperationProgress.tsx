import { Card, ProgressBar, Banner, Text, BlockStack, Badge, Button, InlineStack, Box, Icon, Collapsible, Link } from "@shopify/polaris";
import { CheckCircleIcon, AlertCircleIcon, XCircleIcon, InfoIcon, PlayIcon, RefreshIcon, XSmallIcon } from "@shopify/polaris-icons";
import { AdminOperation, AdminOperationStatus } from "@prisma/client";
import { useState, useCallback, useEffect } from "react";
import { useNavigate, useFetcher } from "@remix-run/react";
import { AdminOperationType } from "../types/Utils";

/**
 * Props for the OperationProgress component
 */
interface OperationProgressProps {
  /** The operation object to display */
  operation: AdminOperation;
  /** Function to refresh the operation data */
  onRefresh: () => void;
  /** Whether to show operation details */
  showDetails?: boolean;
  /** Whether to display as a banner instead of a card */
  asBanner?: boolean;
  /** URL to navigate to operations page */
  operationsPageUrl?: string;
  /** Function called when clicking cancel button */
  onCancel?: (operationId: string) => void;
  /** Whether the operation is currently being refreshed */
  isRefreshing?: boolean;
  /** Optional action to perform when clicking a custom action button */
  customAction?: {
    label: string;
    onAction: () => void;
    disabled?: boolean;
    primary?: boolean;
  };
}

/**
 * Props for the LatestOperationBanner component
 */
interface LatestOperationBannerProps {
  /** The type of operation to fetch and display */
  operationType: AdminOperationType;
  /** Whether to show details by default */
  showDetails?: boolean;
  /** URL to navigate to operations page */
  operationsPageUrl?: string;
  /** Return path to navigate back after viewing operations */
  returnPath?: string;
}

/**
 * Component to display the latest operation of a specific type as a banner
 * Uses manual refresh only (no auto-refresh)
 * Shows operations at ANY stage (RUNNING, PENDING, COMPLETED, FAILED, CANCELLED)
 */
export function LatestOperationBanner({
  operationType,
  showDetails = false,
  operationsPageUrl = "/app/operations/status",
  returnPath,
}: LatestOperationBannerProps) {
  const [operation, setOperation] = useState<AdminOperation | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const operationFetcher = useFetcher<{ success: boolean; data?: AdminOperation; error?: string }>();

  // Fetch the latest operation of the specified type
  const fetchLatestOperation = useCallback(() => {
    setLoading(true);
    setError(null);

    operationFetcher.submit(
      { action: "getLatestOperationByType", operationType },
      { method: "post", action: "/api/operations", encType: "application/json" }
    );
  }, [operationType, operationFetcher.submit]);

  // Initial fetch of the latest operation - only run once
  useEffect(() => {
    fetchLatestOperation();
  }, []); // Empty deps - only run on mount

  // Handle fetcher response
  useEffect(() => {
    if (operationFetcher.data) {
      setLoading(false);

      if (operationFetcher.data.success) {
        if (operationFetcher.data.data) {
          const processedOperation = {
            ...operationFetcher.data.data,
            createdAt: new Date(operationFetcher.data.data.createdAt),
            updatedAt: new Date(operationFetcher.data.data.updatedAt),
          } as AdminOperation;

          // Store operation at ANY stage (RUNNING, PENDING, COMPLETED, FAILED, CANCELLED)
          setOperation(processedOperation);
        } else {
          // No operation found, clear state
          setOperation(null);
        }
      } else {
        // Handle API error
        setError(operationFetcher.data.error || "Failed to fetch operation");
        setOperation(null);
      }
    }
  }, [operationFetcher.data]);

  // Handle navigation to operations page
  const handleNavigateToOperations = useCallback(() => {
    const searchParams = new URLSearchParams();
    if (returnPath) {
      searchParams.set('returnTo', returnPath);
    }
    navigate(`${operationsPageUrl}?${searchParams.toString()}`);
  }, [navigate, operationsPageUrl, returnPath]);

  // Show loading state during fetch (with refresh indicator if operation exists)
  if (loading && !operation) {
    return (
      <Banner tone="info">
        <BlockStack gap="200">
          <Text as="p">Checking for operations...</Text>
        </BlockStack>
      </Banner>
    );
  }

  // Show error state if fetch failed
  if (error && !operation) {
    return (
      <Banner tone="critical">
        <BlockStack gap="200">
          <Text as="p">{error}</Text>
          <Button onClick={fetchLatestOperation} size="slim">
            Retry
          </Button>
        </BlockStack>
      </Banner>
    );
  }

  // Don't show banner if no operation found
  if (!operation) {
    return null;
  }

  return (
    <OperationProgress
      operation={operation}
      onRefresh={fetchLatestOperation}
      showDetails={showDetails}
      asBanner={true}
      operationsPageUrl={operationsPageUrl}
      isRefreshing={loading}
      customAction={{
        label: "View All Operations",
        onAction: handleNavigateToOperations,
        primary: true
      }}
    />
  );
}

/**
 * Component to display operation progress
 * Shows operation status, progress, and actions with manual refresh capability
 */
export function OperationProgress({
  operation,
  onRefresh,
  showDetails = false,
  asBanner = false,
  operationsPageUrl = "/app/operations/status",
  onCancel,
  isRefreshing = false,
  customAction,
}: OperationProgressProps) {
  const [showDetailsContent, setShowDetailsContent] = useState<boolean>(false);
  const navigate = useNavigate();

  // Navigate to operations page
  const handleViewOperations = useCallback(() => {
    navigate(operationsPageUrl);
  }, [navigate, operationsPageUrl]);

  // Toggle details visibility
  const toggleDetails = useCallback(() => {
    setShowDetailsContent(prev => !prev);
  }, []);

  // Handle cancel operation
  const handleCancelOperation = useCallback(() => {
    if (operation?.id && onCancel) {
      onCancel(operation.id);
    }
  }, [operation, onCancel]);

  const getStatusBadge = (status: AdminOperationStatus) => {
    let tone: "success" | "critical" | "warning" | "info" = "info";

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
      default:
        tone = "info";
    }

    return (
      <InlineStack gap="100" align="center">
        {getStatusIcon(status)}
        <Badge tone={tone}>{status}</Badge>
      </InlineStack>
    );
  };

  const getStatusIcon = (status: AdminOperationStatus) => {
    switch (status) {
      case AdminOperationStatus.COMPLETED:
        return <Icon source={CheckCircleIcon} tone="success" />;
      case AdminOperationStatus.FAILED:
        return <Icon source={AlertCircleIcon} tone="critical" />;
      case AdminOperationStatus.CANCELLED:
        return <Icon source={XCircleIcon} tone="warning" />;
      case AdminOperationStatus.RUNNING:
        return <Icon source={PlayIcon} tone="success" />;
      case AdminOperationStatus.PENDING:
        return <Icon source={InfoIcon} tone="info" />;
      default:
        return <Icon source={InfoIcon} tone="caution" />;
    }
  };

  const getOperationTypeLabel = (type: string) => {
    // Convert the operation type to a more readable format
    // e.g., PRODUCT_EXPORT_GET_PRODUCTS -> "Product Export Get Products"
    const typeWithSpaces = type.replace(/_/g, ' ');
    return typeWithSpaces
      .split(' ')
      .map(word => word.charAt(0) + word.slice(1).toLowerCase())
      .join(' ');
  };

  const isActive = operation.status === AdminOperationStatus.RUNNING ||
    operation.status === AdminOperationStatus.PENDING;

  const progress = operation.progress || 0;
  const progressFormatted = parseFloat(progress.toFixed(1));

  // Get the result URL from operation data if available
  const resultUrl = (() => {
    if (typeof operation.data === "object" && operation.data !== null && "result" in operation.data) {
      const result = (operation.data as Record<string, any>).result;
      return result?.url || operation.data?.url;
    }
    return undefined;
  })();

  // If displaying as a banner
  if (asBanner) {
    let bannerStatus: "info" | "success" | "warning" | "critical" = "info";

    switch (operation.status) {
      case AdminOperationStatus.COMPLETED:
        bannerStatus = "success";
        break;
      case AdminOperationStatus.FAILED:
        bannerStatus = "critical";
        break;
      case AdminOperationStatus.CANCELLED:
        bannerStatus = "warning";
        break;
      default:
        bannerStatus = "info";
    }

    return (
      <Banner
        title={getOperationTypeLabel(operation.type)}
        tone={bannerStatus}
      >
        <BlockStack gap="200">
          <InlineStack gap="100" blockAlign="center">
            {getStatusBadge(operation.status)}
          </InlineStack>

          <InlineStack gap="200" align="space-between" blockAlign="center">
            <Text as="span" variant="bodySm">
              {operation.processed || 0} of {operation.total || 0} processed
            </Text>
            <Text as="span" variant="bodySm">{progressFormatted}%</Text>
          </InlineStack>

          <ProgressBar
            progress={progress}
            size="small"
            tone={
              operation.status === AdminOperationStatus.COMPLETED ? "success" :
                operation.status === AdminOperationStatus.FAILED ? "critical" :
                  "highlight"
            }
          />

          {operation.error && (
            <Box paddingBlockStart="200">
              <Text as="p" tone="critical" variant="bodySm">{operation.error}</Text>
            </Box>
          )}

          {showDetails && (
            <>
              <Button
                onClick={toggleDetails}
                accessibilityLabel="Toggle operation details"
                size="micro"
              >
                {showDetailsContent ? "Hide details" : "Show details"}
              </Button>

              <Collapsible
                open={showDetailsContent}
                id={`details-${operation.id}`}
              >
                <Box paddingBlockStart="200">
                  <pre style={{
                    backgroundColor: '#f9fafb',
                    padding: '8px',
                    borderRadius: '4px',
                    overflowX: 'auto',
                    fontSize: '11px'
                  }}>
                    {JSON.stringify(operation, null, 2)}
                  </pre>
                </Box>
              </Collapsible>
            </>
          )}

          <InlineStack gap="200" align="end">
            {isActive && onCancel && (
              <Button
                size="slim"
                tone="critical"
                onClick={handleCancelOperation}
                icon={XSmallIcon}
              >
                Cancel
              </Button>
            )}

            {resultUrl && (
              <Button
                size="slim"
                url={resultUrl}
                download
              >
                Download results
              </Button>
            )}

            {customAction && (
              <Button
                size="slim"
                onClick={customAction.onAction}
                variant={customAction.primary ? "primary" : "plain"}
                disabled={customAction.disabled}
              >
                {customAction.label}
              </Button>
            )}

            <Button
              size="slim"
              onClick={onRefresh}
              icon={RefreshIcon}
              loading={isRefreshing}
              disabled={isRefreshing}
            >
              Refresh
            </Button>
          </InlineStack>
        </BlockStack>
      </Banner>
    );
  }

  // Regular card view (default)
  return (
    <Card>
      <BlockStack gap="400">
        <BlockStack gap="200">
          <InlineStack align="space-between">
            <Text as="h2" variant="headingMd">
              {operation.name || getOperationTypeLabel(operation.type)}
            </Text>

            <InlineStack gap="200">
              {operationsPageUrl && (
                <Link onClick={handleViewOperations}>View all operations</Link>
              )}
            </InlineStack>
          </InlineStack>

          <BlockStack gap="200">
            <InlineStack align="space-between" blockAlign="center">
              <div>{getStatusBadge(operation.status)}</div>
            </InlineStack>

            <ProgressBar
              progress={progress}
              size="medium"
              tone={
                operation.status === AdminOperationStatus.COMPLETED ? "success" :
                  operation.status === AdminOperationStatus.FAILED ? "critical" :
                    "highlight"
              }
            />

            <InlineStack align="space-between">
              <Text as="span" variant="bodySm">
                {operation.processed || 0} of {operation.total || 0} processed
              </Text>
              <Text as="span" variant="bodySm">{progressFormatted}%</Text>
            </InlineStack>
          </BlockStack>
        </BlockStack>

        {operation.error && (
          <Banner title="Error" tone="critical">
            <p>{operation.error}</p>
          </Banner>
        )}

        {showDetails && (
          <BlockStack gap="200">
            <Button
              onClick={toggleDetails}
              accessibilityLabel="Toggle operation details"
            >
              {showDetailsContent ? "Hide details" : "Show details"}
            </Button>

            <Collapsible
              open={showDetailsContent}
              id={`details-${operation.id}`}
            >
              <Box paddingBlockStart="200">
                <pre style={{
                  backgroundColor: '#f4f6f8',
                  padding: '12px',
                  borderRadius: '4px',
                  overflowX: 'auto',
                  fontSize: '12px'
                }}>
                  {JSON.stringify(operation, null, 2)}
                </pre>
              </Box>
            </Collapsible>
          </BlockStack>
        )}

        <InlineStack gap="200" align="end">
          {isActive && onCancel && (
            <Button
              tone="critical"
              onClick={handleCancelOperation}
              icon={XSmallIcon}
            >
              Cancel
            </Button>
          )}

          {resultUrl && (
            <Button
              url={resultUrl}
              download
            >
              Download results
            </Button>
          )}

          {customAction && (
            <Button
              onClick={customAction.onAction}
              disabled={customAction.disabled}
              variant={customAction.primary ? "primary" : "plain"}
            >
              {customAction.label}
            </Button>
          )}

          <Button
            onClick={onRefresh}
            icon={RefreshIcon}
            loading={isRefreshing}
            disabled={isRefreshing}
          >
            Refresh
          </Button>
        </InlineStack>
      </BlockStack>
    </Card>
  );
}