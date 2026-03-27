import { useEffect } from "react";
import { useNavigation } from "@remix-run/react";

/**
 * Hook to show toast notifications for loader errors
 * Similar to useActionToast but specifically for loader data
 *
 * @param loaderData - The data from the loader
 * @param errorKey - The key in the loaderData that contains error information
 * @param options - Configuration options for the toast behavior
 * @returns void
 *
 * @example
 * // Basic usage
 * const loaderData = useLoaderData<typeof loader>();
 * useLoaderToast(loaderData, 'error');
 *
 * // With custom options
 * useLoaderToast(loaderData, 'error', {
 *   errorMessage: "Custom error message"
 * });
 */
export function useLoaderToast<T extends Record<string, any>>(
  loaderData: T | null | undefined,
  errorKey: keyof T,
  options: {
    /** Custom error message to show instead of the one from the response */
    errorMessage?: string;

    /** Custom function to handle the toast display */
    customToastHandler?: (message: string, isError: boolean) => void;
  } = {}
) {
  const nav = useNavigation();
  const isLoading = ["loading"].includes(nav.state);

  const {
    errorMessage,
    customToastHandler
  } = options;

  useEffect(() => {
    // Only proceed if we have data and we're not loading
    if (isLoading || !loaderData) return;

    // Check if there's an error in the loader data
    const error = loaderData[errorKey];
    if (!error) return;

    // Determine the message to show
    const message = errorMessage ||
      (typeof error === 'string' ?
        error :
        (Array.isArray(error) ? error.join(", ") : "An error occurred"));

    // Use custom toast handler if provided, otherwise use Shopify toast
    if (customToastHandler) {
      customToastHandler(message, true);
    } else if (typeof window !== 'undefined' && window.shopify?.toast) {
      window.shopify.toast.show(message, { isError: true });
    } else {
      // Fallback if shopify object is not available (e.g., in tests)
      console.log(`Toast error: ${message}`);
    }
  }, [loaderData, isLoading, errorKey, errorMessage, customToastHandler]);
}
