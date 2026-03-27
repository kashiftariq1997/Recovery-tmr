import { useState, useCallback } from "react";
import { useApplyDiscountCodeChange } from "@shopify/ui-extensions-react/checkout";
import { AbandonedCheckoutConfigJSON } from "../Types";
import { debugLog } from "../Utils";

export function useDiscountCode(config: AbandonedCheckoutConfigJSON | null, enableDebugLogs: boolean = false) {
  const [discountCodeApplied, setDiscountCodeApplied] = useState(false);
  const [applyingDiscountCode, setApplyingDiscountCode] = useState(false);

  const applyDiscountCodeChange = useApplyDiscountCodeChange();

  const applyDiscountCodeHandler = useCallback(async () => {
    // Only apply discount code if one exists in config
    if (!config?.discountCode) {
      debugLog('useDiscountCode', 'No discount code configured - skipping application', undefined, enableDebugLogs);
      return;
    }

    if (discountCodeApplied || applyingDiscountCode) {
      debugLog('useDiscountCode', 'Skipping discount code application', {
        alreadyApplied: discountCodeApplied,
        isApplying: applyingDiscountCode
      }, enableDebugLogs);
      return;
    }

    debugLog('useDiscountCode', 'Attempting to apply discount code', { code: config.discountCode }, enableDebugLogs);
    setApplyingDiscountCode(true);
    try {
      const result = await applyDiscountCodeChange({
        type: 'addDiscountCode',
        code: config.discountCode,
      });

      if (result.type === 'success') {
        setDiscountCodeApplied(true);
        debugLog('useDiscountCode', 'Discount code applied successfully', { code: config.discountCode }, enableDebugLogs);
      } else {
        // Don't treat discount code failure as a blocking error - just log it
        debugLog('useDiscountCode', 'Discount code application failed - continuing with offer', {
          code: config.discountCode,
          result: result.type,
          message: result.message || 'Unknown error'
        }, enableDebugLogs);
      }
    } catch (error) {
      // Don't treat discount code failure as a blocking error - just log it
      debugLog('useDiscountCode', 'Error applying discount code - continuing with offer', {
        code: config.discountCode,
        error: error instanceof Error ? error.message : String(error)
      }, enableDebugLogs);
    } finally {
      setApplyingDiscountCode(false);
    }
  }, [config?.discountCode, discountCodeApplied, applyingDiscountCode, applyDiscountCodeChange, enableDebugLogs]);

  return {
    discountCodeApplied,
    applyingDiscountCode,
    applyDiscountCode: applyDiscountCodeHandler
  };
}
