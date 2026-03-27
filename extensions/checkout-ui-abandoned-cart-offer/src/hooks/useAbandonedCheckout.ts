import { useState, useCallback } from "react";
import { useApi, useCheckoutToken } from "@shopify/ui-extensions-react/checkout";
import { AbandonedCheckoutResponse, Settings } from "../Types";
import { debugLog } from "../Utils";

export function useAbandonedCheckout(settings: Settings) {
  const [isAbandonedCheckout, setIsAbandonedCheckout] = useState(false);
  const [checkingAbandonedStatus, setCheckingAbandonedStatus] = useState(true);

  const { shop } = useApi();
  const checkoutToken = useCheckoutToken();

  const checkAbandonedCheckout = useCallback(async () => {
    if (!checkoutToken || !shop) {
      debugLog('useAbandonedCheckout', 'Missing required data', {
        hasCheckoutToken: !!checkoutToken,
        hasShop: !!shop
      }, settings.enable_debug_logs);
      return;
    }

    setCheckingAbandonedStatus(true);

    debugLog('useAbandonedCheckout', 'Checking abandoned checkout', {
      checkoutToken,
      appDomain: settings.app_domain
    }, settings.enable_debug_logs);

    try {
      const appDomain = settings.app_domain;
      const proxyUrl = `${appDomain}/api/abandoned-checkout`;

      const response = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkoutToken })
      });

      const data: AbandonedCheckoutResponse = await response.json();

      debugLog('useAbandonedCheckout', 'API response', {
        status: response.status,
        success: data.success,
        hasData: !!data.data,
        isValid: data.data?.isValid,
        debug: data.meta?.debug
      }, settings.enable_debug_logs);

      if (data.success && data.data?.isValid) {
        setIsAbandonedCheckout(true);

        debugLog('useAbandonedCheckout', 'Valid abandoned checkout found', {
          checkoutId: data.data.id,
          source: data.data.source
        }, settings.enable_debug_logs);
      } else {
        setIsAbandonedCheckout(false);
        debugLog('useAbandonedCheckout', 'No valid abandoned checkout found', undefined, settings.enable_debug_logs);
      }
    } catch (error) {
      setIsAbandonedCheckout(false);
      debugLog('useAbandonedCheckout', 'Error checking abandoned checkout', error, settings.enable_debug_logs);
    } finally {
      setCheckingAbandonedStatus(false);
    }
  }, [checkoutToken, shop, settings.app_domain, settings.enable_debug_logs]);

  return {
    isAbandonedCheckout,
    checkingAbandonedStatus,
    checkAbandonedCheckout
  };
}
