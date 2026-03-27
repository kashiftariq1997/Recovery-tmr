import { useEffect } from "react";
import { useNavigation } from "@remix-run/react";
import { SerializedActionResponse } from "./useActionProcessor";

/**
 * Hook to automatically show toast notifications based on action responses
 * @param actionResponse - The response from an action
 * @param options - Configuration options for the toast behavior
 * @returns void
 *
 * @example
 * // Basic usage
 * const actionData = useActionData<typeof action>();
 * useActionToast(actionData);
 *
 * // With custom options
 * useActionToast(actionData, {
 *   successMessage: "Custom success message",
 *   errorMessage: "Custom error message",
 *   showSuccessToast: true
 * });
 */
export function useActionToast<T = unknown>(
  actionResponse: SerializedActionResponse<T> | null | undefined,
  options: {
    /** Custom success message to show instead of the one from the response */
    successMessage?: string;

    /** Custom error message to show instead of the one from the response */
    errorMessage?: string;

    /** Whether to show a toast on success (true) or not (false) */
    showSuccessToast?: boolean;

    /** Custom function to handle the toast display */
    customToastHandler?: (message: string, isError: boolean) => void;
  } = {}
) {
  const nav = useNavigation();
  const isLoading = ["loading", "submitting"].includes(nav.state);

  const {
    successMessage,
    errorMessage,
    showSuccessToast = true,
    customToastHandler
  } = options;

  useEffect(() => {
    // Only proceed if we have a response and we're not loading
    if (isLoading || !actionResponse) return;

    // Determine if there was an error
    const hasError = !actionResponse.success ||
      (actionResponse.error !== undefined &&
        (typeof actionResponse.error === 'string' ?
          actionResponse.error.length > 0 :
          actionResponse.error.length > 0));

    // Only show success toast if configured to do so
    if (!hasError && !showSuccessToast) return;

    // Determine the message to show
    let message: string;

    if (hasError) {
      // Use custom error message, or from response
      message = errorMessage ||
        (typeof actionResponse.error === 'string' ?
          actionResponse.error :
          actionResponse.error?.join(", ") ||
          "An error occurred");
    } else {
      // Use custom success message, or from response
      message = successMessage ||
        actionResponse.message ||
        "Operation completed successfully";
    }

    // Use custom toast handler if provided, otherwise use Shopify toast
    if (customToastHandler) {
      customToastHandler(message, hasError);
    } else if (typeof window !== 'undefined' && window.shopify?.toast) {
      window.shopify.toast.show(message, { isError: hasError });
    } else {
      // Fallback if shopify object is not available (e.g., in tests)
      console.log(`Toast ${hasError ? 'error' : 'success'}: ${message}`);
    }
  }, [actionResponse, isLoading, successMessage, errorMessage, showSuccessToast, customToastHandler]);
}