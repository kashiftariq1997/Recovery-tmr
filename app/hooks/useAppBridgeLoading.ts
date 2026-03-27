import { useEffect, useRef } from "react";

/**
 * Hook to manage App Bridge loading indicator with proper timing and cleanup
 * Fixes issues where loading animation starts late or gets stuck
 */
export function useAppBridgeLoading(isLoading: boolean) {
  const previousLoadingRef = useRef<boolean>(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const currentLoading = isLoading;
    const previousLoading = previousLoadingRef.current;

    // Clear any pending timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    // Only update if state actually changed
    if (currentLoading !== previousLoading) {
      if (typeof window !== 'undefined' && window.shopify?.loading) {
        try {
          if (currentLoading) {
            // Start loading immediately
            window.shopify.loading(true);
          } else {
            // Delay turning off loading to prevent flicker
            timeoutRef.current = setTimeout(() => {
              if (window.shopify?.loading) {
                try {
                  window.shopify.loading(false);
                } catch (error) {
                  // Fail silently
                }
              }
            }, 100); // Small delay to prevent flicker
          }
        } catch (error) {
          // Fail silently if App Bridge is not available
        }
      }
    }

    previousLoadingRef.current = currentLoading;

    // Cleanup function
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [isLoading]);

  // Component unmount cleanup
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.shopify?.loading) {
        try {
          window.shopify.loading(false);
        } catch (error) {
          // Fail silently
        }
      }
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);
}
