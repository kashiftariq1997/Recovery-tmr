import { Variant, AbandonedCheckoutConfigJSON, Settings, CartLine } from "./Types";

export function debugLog(component: string, message: string, data?: any, enableDebugLogs: boolean = false) {
  if (enableDebugLogs) {
    console.debug(`[${component}] ${message}`, data || '');
  }
}

export function getVariantsOnOffer(
  lines: CartLine[],
  variants: Variant[],
  config: AbandonedCheckoutConfigJSON | null,
  settings: Partial<Settings>
): Variant[] {
  const cartLineProductVariantIds = lines.map((item) => item.merchandise.id);
  let variantsToOffer = variants.filter(variant =>
    variant.availableForSale && !cartLineProductVariantIds.includes(variant.id)
  );

  // Debug logging for development
  debugLog('getVariantsOnOffer', 'Filtering variants', {
    totalVariants: variants.length,
    cartVariantIds: cartLineProductVariantIds,
    availableVariants: variants.filter(v => v.availableForSale).length,
    notInCartVariants: variants.filter(v => !cartLineProductVariantIds.includes(v.id)).length,
    afterInitialFilter: variantsToOffer.length,
    regexTest: config?.regexTest,
    excludedProducts: config?.excludedProducts
  }, settings.enable_debug_logs);

  if (config?.regexTest) {
    const regex = new RegExp(config.regexTest, 'i');
    if (!lines.some((line) => regex.test(line.merchandise.title))) {
      debugLog('getVariantsOnOffer', 'No cart items match regex test, returning empty variants', undefined, settings.enable_debug_logs);
      return [];
    }
  }

  if (config?.excludedProducts) {
    const excludedRegex = new RegExp(config.excludedProducts, 'i');
    const beforeExclusion = variantsToOffer.length;
    variantsToOffer = variantsToOffer.filter(variant =>
      !excludedRegex.test(variant.product.title) && !excludedRegex.test(variant.title)
    );

    debugLog('getVariantsOnOffer', 'After exclusion filter', {
      beforeExclusion,
      afterExclusion: variantsToOffer.length
    }, settings.enable_debug_logs);
  }

  debugLog('getVariantsOnOffer', 'Final variants to offer', {
    count: variantsToOffer.length,
    variants: variantsToOffer.map(v => ({
      id: v.id,
      title: v.title,
      available: v.availableForSale,
      productTitle: v.product.title
    }))
  }, settings.enable_debug_logs);

  return variantsToOffer;
}

export function calculateCartTotal(lines: CartLine[]): number {
  return lines.reduce((sum, line) => {
    const amount = typeof line.cost.totalAmount.amount === 'string'
      ? parseFloat(line.cost.totalAmount.amount)
      : line.cost.totalAmount.amount;
    return sum + (amount || 0);
  }, 0);
}

export function getThresholdValue(
  config: AbandonedCheckoutConfigJSON | null,
  isoCode: string | undefined
): number {
  if (!config?.marketsConfig || config.marketsConfig.length === 0) {
    return 0;
  }

  const currentMarketConfig = config.marketsConfig.find(market => market.iso === isoCode);
  return currentMarketConfig?.min_cart_value || 0;
}
