import { useCallback, useEffect, useState } from "react";
import { AdminOperation } from "@prisma/client";
import { useFetcher } from "@remix-run/react";

/**
 * Options for the useOperation hook
 */
interface UseOperationOptions {
  /** Operation ID to fetch if present */
  operationId?: string;
  /** Operation type to fetch the latest operation of this type */
  operationType?: string;
  /** Callback when an operation is successfully fetched or updated */
  onSuccess?: (operation: AdminOperation) => void;
  /** Callback when an error occurs */
  onError?: (error: Error) => void;
}

/**
 * Hook for managing and monitoring operations
 * Uses the centralized /api/operations endpoint for all operation-related actions
 */
export function useOperation({
  operationId,
  operationType,
  onSuccess,
  onError,
}: UseOperationOptions) {
  const [operation, setOperation] = useState<AdminOperation | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);

  // Use fetcher for AJAX form submissions without navigation
  const operationFetcher = useFetcher<{ success: boolean; data?: AdminOperation; error?: string }>();

  /**
   * Fetch an operation by ID
   */
  const fetchOperation = useCallback(() => {
    if (!operationId) return;

    setLoading(true);

    console.debug(`Fetching operation ${operationId}...`);
    operationFetcher.submit(
      { action: "getOperation", operationId },
      { method: "post", action: "/api/operations", encType: "application/json" }
    );
  }, [operationId, operationFetcher]);

  /**
   * Fetch the latest operation of a specific type
   */
  const fetchLatestOperationByType = useCallback(() => {
    if (!operationType) return;

    setLoading(true);

    operationFetcher.submit(
      { action: "getLatestOperationByType", operationType },
      { method: "post", action: "/api/operations", encType: "application/json" }
    );
  }, [operationType, operationFetcher]);

  /**
   * Start a new operation
   * @param type - The type of operation to start
   * @param data - Optional data to pass to the operation
   * @param options - Optional configuration options for the operation
   */
  const startOperation = useCallback((type: string, data?: Record<string, any>, options?: Record<string, any>) => {
    setLoading(true);

    operationFetcher.submit(
      {
        action: "startOperation",
        type,
        ...(data && { data: JSON.stringify(data) }),
        ...(options && { options: JSON.stringify(options) }),
      },
      { method: "post", action: "/api/operations", encType: "application/json" }
    );
  }, [operationFetcher]);

  /**
   * Cancel an operation
   * @param operationIdToCancel - ID of the operation to cancel
   */
  const cancelOperation = useCallback((operationIdToCancel: string) => {
    if (!operationIdToCancel) return;

    setLoading(true);

    operationFetcher.submit(
      { action: "cancelOperation", operationId: operationIdToCancel },
      { method: "post", action: "/api/operations", encType: "application/json" }
    );
  }, [operationFetcher]);

  /**
   * Effect to handle fetcher responses
   */
  useEffect(() => {
    if (operationFetcher.data) {
      setLoading(false);

      if (operationFetcher.data.success && operationFetcher.data.data) {
        const processedOperation = {
          ...operationFetcher.data.data,
          createdAt: new Date(operationFetcher.data.data.createdAt),
          updatedAt: new Date(operationFetcher.data.data.updatedAt),
        } as AdminOperation;

        setOperation(processedOperation);
        setError(null);

        // Always call onSuccess when we get data back, if the callback exists
        if (onSuccess) {
          onSuccess(processedOperation);
        }
      } else if (operationFetcher.data.error) {
        const errorObj = new Error(operationFetcher.data.error);
        setError(errorObj);

        if (onError) {
          onError(errorObj);
        }
      }
    }
  }, [operationFetcher.data, onSuccess, onError]);

  /**
   * Initial fetch when hook mounts
   */
  useEffect(() => {
    if (operationId) {
      fetchOperation();
    } else if (operationType) {
      fetchLatestOperationByType();
    }
  }, [operationId, operationType, fetchOperation, fetchLatestOperationByType]);

  return {
    operation,
    loading,
    error,
    fetchOperation,
    fetchLatestOperationByType,
    startOperation,
    cancelOperation,
  };
}