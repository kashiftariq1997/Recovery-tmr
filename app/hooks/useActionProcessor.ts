import { useFetcher, useLocation } from "@remix-run/react";
import { useCallback, useRef } from "react";

/**
 * Generic type for action request
 */
export type ActionRequest<T = Record<string, unknown>> = T & {
  action: string;
};

/**
 * Type definition for the JSON form of ActionResponse
 * This is what we actually receive in the client after JSON serialization
 */
export type SerializedActionResponse<T = unknown> = {
  success?: boolean;
  message?: string;
  data?: T;
  error?: string | string[];
};

/**
 * Hook for using the action processor from components
 * @template RequestType - The expected parameters for the action (excluding the action name)
 * @template ResponseType - The expected data type in the response
 * @returns An object containing methods and state for interacting with actions
 */
export function useActionProcessor<
  RequestType = Record<string, unknown>,
  ResponseType = unknown
>() {
  const fetcher = useFetcher<SerializedActionResponse<ResponseType>>();
  const location = useLocation();
  const responseRef = useRef<SerializedActionResponse<ResponseType> | null>(null);

  /**
   * Submits an action to the server
   * @param action - The action name to call
   * @param payload - The payload data for the action
   */
  const submitAction = useCallback(
    (action: string, payload?: RequestType) => {
      const actionRequest: ActionRequest<RequestType> = {
        action,
        ...(payload || {} as RequestType)
      };

      fetcher.submit(
        actionRequest,
        { method: "post", encType: "application/json" }
      );
    },
    [fetcher]
  );

  // Store the response data in a ref when it changes
  if (fetcher.data) {
    responseRef.current = fetcher.data;
  }

  const isLoading = ["loading", "submitting"].includes(fetcher.state);

  // Use the ref to access response data safely
  const responseData = responseRef.current;
  const success = responseData?.success || false;
  const message = responseData?.message;
  const error = responseData?.error;
  const data = responseData?.data as ResponseType | undefined;

  /**
   * Resets the stored response data
   * Since fetcher.reset() is not available in this version of Remix,
   * we're implementing a manual reset approach using refs
   */
  const reset = useCallback(() => {
    // Clear our stored response data
    responseRef.current = null;

    // Submit a no-op action to the current URL to clear the fetcher state
    // This is a workaround since fetcher.reset() is not available
    fetcher.submit({}, { method: 'get', action: location.pathname });
  }, [fetcher, location.pathname]);

  return {
    submitAction,
    isLoading,
    data,
    success,
    message,
    error,
    reset
  };
}

/**
 * Creates a strongly typed action hook for a specific action
 * @template RequestType - The expected parameters for the action
 * @template ResponseType - The expected data type in the response
 * @param actionName - The name of the action
 * @returns A hook that provides the action executor and related data
 * 
 * @example
 * // Define an action hook with types
 * const useSelectPublication = createActionHook<{ publicationId: string }, { settings: ShopSettings }>('selectPublication');
 * 
 * // Use it in a component
 * function PublicationSelector() {
 *   const { execute, isLoading, data, error } = useSelectPublication();
 *   
 *   const handleSelect = (id) => {
 *     execute({ publicationId: id });
 *   };
 *   
 *   return (
 *     <Button onClick={handleSelect} loading={isLoading}>
 *       Select Publication
 *     </Button>
 *   );
 * }
 */
export function createActionHook<
  RequestType = Record<string, unknown>,
  ResponseType = unknown
>(actionName: string) {
  return function useAction() {
    const {
      submitAction,
      isLoading,
      data,
      success,
      message,
      error,
      reset
    } = useActionProcessor<RequestType, ResponseType>();

    /**
     * Executes the specific action with the given payload
     * @param payload - The data to send with the action
     */
    const execute = useCallback(
      (payload?: RequestType) => submitAction(actionName, payload),
      [submitAction]
    );

    return {
      execute,
      isLoading,
      data,
      success,
      message,
      error,
      reset
    };
  };
}