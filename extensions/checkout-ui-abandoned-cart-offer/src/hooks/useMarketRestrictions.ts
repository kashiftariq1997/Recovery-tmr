import { useCallback, useMemo } from "react";
import { useLocalizationCountry } from "@shopify/ui-extensions-react/checkout";
import { AbandonedCheckoutConfigJSON } from "../Types";
import { debugLog } from "../Utils";

export function useMarketRestrictions(config: AbandonedCheckoutConfigJSON | null, enableDebugLogs: boolean = false) {
  const country = useLocalizationCountry();
  const isoCode = country?.isoCode;

  const checkMarketRestrictions = useCallback((cartTotal: number): boolean => {
    if (!config?.marketsConfig || config.marketsConfig.length === 0) {
      debugLog('useMarketRestrictions', 'No market restrictions configured - offer available globally', undefined, enableDebugLogs);
      return true;
    }

    if (!isoCode) {
      debugLog('useMarketRestrictions', 'Market check failed: no ISO code available', undefined, enableDebugLogs);
      return false;
    }

    const marketConfig = config.marketsConfig.find(market => market.iso === isoCode);
    if (!marketConfig) {
      debugLog('useMarketRestrictions', 'Market not in allowed list', {
        isoCode,
        allowedMarkets: config.marketsConfig.map(m => m.iso)
      }, enableDebugLogs);
      return false;
    }

    if (marketConfig.min_cart_value > 0 && cartTotal < marketConfig.min_cart_value) {
      debugLog('useMarketRestrictions', 'Cart total below market minimum', {
        cartTotal,
        minCartValue: marketConfig.min_cart_value,
        isoCode
      }, enableDebugLogs);
      return false;
    }

    debugLog('useMarketRestrictions', 'Market check passed', {
      isoCode,
      cartTotal,
      minCartValue: marketConfig.min_cart_value
    }, enableDebugLogs);
    return true;
  }, [config?.marketsConfig, isoCode, enableDebugLogs]);

  const marketAllowed = useMemo(() => (cartTotal: number) => {
    return checkMarketRestrictions(cartTotal);
  }, [checkMarketRestrictions]);

  return {
    isoCode,
    checkMarketRestrictions,
    marketAllowed
  };
}
