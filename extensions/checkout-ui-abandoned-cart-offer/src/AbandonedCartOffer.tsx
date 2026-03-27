import {
  reactExtension,
  Divider,
  BlockStack,
  useCartLines,
  useApplyCartLinesChange,
  useApi,
  useApplyAttributeChange,
  useAppMetafields,
  useSettings
} from "@shopify/ui-extensions-react/checkout";
import { useEffect, useState, useCallback, useMemo } from "react";
import { AttributeKey, AttributeValue, Settings, Variant, AbandonedCheckoutConfigJSON, AppMetafieldEntry } from "./Types";
import { config as extensionConfig } from "./Config";
import { getVariantsOnOffer, calculateCartTotal, getThresholdValue, debugLog } from "./Utils";
import { useAbandonedCheckout } from "./hooks/useAbandonedCheckout";
import { useMarketRestrictions } from "./hooks/useMarketRestrictions";
import { useDiscountCode } from "./hooks/useDiscountCode";
import { useErrorHandler } from "./hooks/useErrorHandler";
import { ClaimedOffer } from "./components/ClaimedOffer";
import { UnclaimedOffer } from "./components/UnclaimedOffer";

reactExtension("purchase.checkout.cart-line-list.render-after", () => <AbandonedCheckoutRecovery />);

function AbandonedCheckoutRecovery() {
  const { query } = useApi();
  const appMetafields = useAppMetafields() as AppMetafieldEntry[];

  // Get UI settings from extension settings with fallback to config defaults
  const extensionSettings = useSettings<Partial<Settings>>();

  // Merge extension settings with config defaults
  const settings: Settings = useMemo(() => {
    return {
      max_products_display: extensionSettings.max_products_display ?? extensionConfig.defaultSettings.max_products_display,
      scroll_direction: extensionSettings.scroll_direction ?? extensionConfig.defaultSettings.scroll_direction,
      card_width: extensionSettings.card_width ?? extensionConfig.defaultSettings.card_width,
      peek_amount: extensionSettings.peek_amount ?? extensionConfig.defaultSettings.peek_amount,
      max_title_length: extensionSettings.max_title_length ?? extensionConfig.defaultSettings.max_title_length,
      scroll_height: extensionSettings.scroll_height ?? extensionConfig.defaultSettings.scroll_height,
      enable_debug_logs: extensionSettings.enable_debug_logs ?? extensionConfig.defaultSettings.enable_debug_logs,
      app_domain: extensionSettings.app_domain ?? extensionConfig.defaultSettings.app_domain,
    };
  }, [extensionSettings]);

  // State for parsed configuration
  const [config, setConfig] = useState<AbandonedCheckoutConfigJSON | null>(null);

  // Parse app configuration from metafields when they change
  useEffect(() => {
    const parseAppConfig = () => {
      debugLog('AbandonedCartOffer', 'Parsing app configuration from metafields', {
        metafieldsCount: appMetafields.length,
        metafields: appMetafields.map(m => ({ key: m.metafield.key, namespace: m.metafield.namespace, type: m.metafield.type }))
      }, settings.enable_debug_logs);

      try {
        const configMetafield = appMetafields.find((entry) =>
          entry.metafield.type === 'json' &&
          entry.metafield.key === 'abandoned_checkout_config_json' &&
          entry.metafield.namespace === '$app:tmr_app'
        );

        if (!configMetafield) {
          debugLog('AbandonedCartOffer', 'No config metafield found - extension will not render', undefined, settings.enable_debug_logs);
          setConfig(null);
          return;
        }

        const parsedConfig: AbandonedCheckoutConfigJSON = JSON.parse(configMetafield.metafield.value);
        debugLog('AbandonedCartOffer', 'Found config metafield', { parsedConfig }, settings.enable_debug_logs);

        if (parsedConfig.enabled && parsedConfig.variantIds && parsedConfig.variantIds.length > 0) {
          debugLog('AbandonedCartOffer', 'Config is valid - extension enabled', {
            enabled: parsedConfig.enabled,
            variantCount: parsedConfig.variantIds.length,
            hasDiscountCode: !!parsedConfig.discountCode,
            marketsConfigured: parsedConfig.marketsConfig?.length || 0
          }, settings.enable_debug_logs);
          setConfig(parsedConfig);
        } else {
          debugLog('AbandonedCartOffer', 'Config is invalid - extension disabled', {
            enabled: parsedConfig.enabled,
            variantCount: parsedConfig.variantIds?.length || 0,
            hasDiscountCode: !!parsedConfig.discountCode,
            reasons: {
              notEnabled: !parsedConfig.enabled,
              noVariants: !parsedConfig.variantIds || parsedConfig.variantIds.length === 0
            }
          }, settings.enable_debug_logs);
          setConfig(null);
        }

      } catch (error) {
        debugLog('AbandonedCartOffer', 'Error parsing config metafield', error, settings.enable_debug_logs);
        setConfig(null);
      }
    };

    parseAppConfig();
  }, [appMetafields, settings.enable_debug_logs]);

  const applyCartLinesChange = useApplyCartLinesChange();
  const applyAttributeChange = useApplyAttributeChange();
  const lines = useCartLines();

  // Custom hooks for separated concerns
  const { isAbandonedCheckout, checkingAbandonedStatus, checkAbandonedCheckout } = useAbandonedCheckout(settings);
  const { isoCode, checkMarketRestrictions } = useMarketRestrictions(config, settings.enable_debug_logs);
  const { discountCodeApplied, applyingDiscountCode, applyDiscountCode } = useDiscountCode(config, settings.enable_debug_logs);
  const { showError, handleError, clearError } = useErrorHandler();

  // Component state
  const [variants, setVariants] = useState<Variant[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isChangingSelection, setIsChangingSelection] = useState(false);
  const [isDisclosureOpen, setIsDisclosureOpen] = useState(false);
  const [isUnclaimedDisclosureOpen, setIsUnclaimedDisclosureOpen] = useState(true);
  const [isAbandonedQualified, setIsAbandonedQualified] = useState(false);

  // Helper functions
  const updateQualificationAttribute = useCallback(async (qualified: boolean) => {
    try {
      await applyAttributeChange({
        type: 'updateAttribute',
        key: AttributeKey.ABANDONED_CHECKOUT_QUALIFIED,
        value: qualified ? AttributeValue.TRUE : AttributeValue.FALSE,
      });
    } catch (error) {
      handleError(error, 'Failed to update qualification status');
    }
  }, [applyAttributeChange, handleError]);

  // Computed values
  const offerLine = lines.find(line =>
    line.attributes.some(attr => attr.key === AttributeKey.ABANDONED_CART_OFFER && attr.value === AttributeValue.TRUE)
  );

  const hasSelectedVariantInCart = !!offerLine;
  const currentOfferVariantId = offerLine?.merchandise.id;
  const cartTotal = useMemo(() => calculateCartTotal(lines), [lines]);
  const thresholdValue = useMemo(() => getThresholdValue(config, isoCode), [config, isoCode]);
  const isQualified = cartTotal >= thresholdValue;

  const variantsToOffer = useMemo(() => {
    return getVariantsOnOffer(lines, variants, config, settings);
  }, [lines, variants, config, settings]);

  const marketAllowed = useMemo(() => {
    return checkMarketRestrictions(cartTotal);
  }, [checkMarketRestrictions, cartTotal]);

  // Fetch variants function
  const fetchVariants = useCallback(async () => {
    if (!config?.variantIds || config.variantIds.length === 0) {
      setVariants([]);
      return;
    }

    setLoading(true);
    try {
      const variantIds = config.variantIds.filter(Boolean);

      if (variantIds.length === 0) {
        setVariants([]);
        return;
      }

      const variantQueries = variantIds.map((id, index) => `
        variant${index}: node(id: "${id}") {
          ... on ProductVariant {
            id
            title
            availableForSale
            product {
              id
              title
              featuredImage { url altText }
            }
            price { amount currencyCode }
            compareAtPrice { amount currencyCode }
          }
        }
      `).join('\n');

      const fetchVariantsQuery = isoCode
        ? `query @inContext(country: ${isoCode}) { ${variantQueries} }`
        : `query { ${variantQueries} }`;

      const fetchVariantsResponse = await query(fetchVariantsQuery);
      if (fetchVariantsResponse.errors) {
        throw new Error(fetchVariantsResponse.errors[0].message);
      }

      const variantData = Object.values(fetchVariantsResponse.data as Record<string, Variant>)
        .filter((variant): variant is Variant => variant !== null);

      setVariants(variantData);
    } catch (error) {
      handleError(error, 'Failed to load product variants');
    } finally {
      setLoading(false);
    }
  }, [config?.variantIds, isoCode, query, handleError]);

  // Cart handlers
  const handleAddToCart = useCallback(async () => {
    if (!selectedVariantId) return;

    setAdding(true);
    const result = await applyCartLinesChange({
      type: 'addCartLine',
      merchandiseId: selectedVariantId,
      quantity: 1,
      attributes: [{ key: AttributeKey.ABANDONED_CART_OFFER, value: AttributeValue.TRUE }]
    });

    setAdding(false);
    if (result.type === 'error') {
      handleError(new Error(result.message || 'Failed to add item to cart'), 'Failed to add item to cart');
    } else {
      setIsCollapsed(true);
      clearError();
    }
  }, [selectedVariantId, applyCartLinesChange, handleError, clearError]);

  const handleChangeSelection = useCallback(async () => {
    if (!selectedVariantId) return;

    setAdding(true);
    const existingLine = lines.find(line =>
      line.attributes.some(attr => attr.key === AttributeKey.ABANDONED_CART_OFFER && attr.value === AttributeValue.TRUE)
    );

    const cartAction = existingLine
      ? { type: 'updateCartLine' as const, id: existingLine.id }
      : { type: 'addCartLine' as const };

    const result = await applyCartLinesChange({
      ...cartAction,
      merchandiseId: selectedVariantId,
      quantity: 1,
      attributes: [{ key: AttributeKey.ABANDONED_CART_OFFER, value: AttributeValue.TRUE }]
    });

    setAdding(false);
    if (result.type === 'error') {
      handleError(new Error(result.message || 'Failed to update selection'), 'Failed to update selection');
    } else {
      setIsCollapsed(true);
      setIsChangingSelection(false);
      setIsDisclosureOpen(false);
      clearError();
    }
  }, [selectedVariantId, lines, applyCartLinesChange, handleError, clearError]);

  // Effects
  useEffect(() => {
    checkAbandonedCheckout();
  }, [checkAbandonedCheckout]);

  useEffect(() => {
    updateQualificationAttribute(false);
  }, [updateQualificationAttribute]);

  useEffect(() => {
    fetchVariants();
  }, [fetchVariants]);

  useEffect(() => {
    if (hasSelectedVariantInCart && currentOfferVariantId) {
      setSelectedVariantId(currentOfferVariantId);
      setIsCollapsed(true);
      if (!isChangingSelection) {
        setIsDisclosureOpen(false);
      }
    } else if (!hasSelectedVariantInCart && !isChangingSelection) {
      setIsCollapsed(false);
      setIsDisclosureOpen(false);
    }
  }, [hasSelectedVariantInCart, currentOfferVariantId, isChangingSelection]);



  // Qualification logic
  useEffect(() => {
    const qualifies = isAbandonedCheckout && variantsToOffer.length > 0 && marketAllowed;

    debugLog('AbandonedCartOffer', 'Qualification check', {
      isAbandonedCheckout,
      variantsToOfferCount: variantsToOffer.length,
      marketAllowed,
      cartTotal,
      isoCode,
      currentlyQualified: isAbandonedQualified,
      newQualifies: qualifies,
      willUpdate: qualifies !== isAbandonedQualified,
      hasDiscountCode: !!config?.discountCode,
      discountCodeApplied
    }, settings.enable_debug_logs);

    if (qualifies !== isAbandonedQualified) {
      setIsAbandonedQualified(qualifies);
      updateQualificationAttribute(qualifies);

      // Apply discount code if available and not already applied, but don't block the offer
      if (qualifies && !discountCodeApplied && config?.discountCode) {
        debugLog('AbandonedCartOffer', 'Customer now qualifies - attempting to apply discount code', { discountCode: config.discountCode }, settings.enable_debug_logs);
        applyDiscountCode();
      } else if (qualifies && !config?.discountCode) {
        debugLog('AbandonedCartOffer', 'Customer qualifies - no discount code configured', undefined, settings.enable_debug_logs);
      } else if (qualifies && discountCodeApplied) {
        debugLog('AbandonedCartOffer', 'Customer qualifies - discount code already applied', undefined, settings.enable_debug_logs);
      }
    }
  }, [isAbandonedCheckout, variantsToOffer.length, marketAllowed, isAbandonedQualified, updateQualificationAttribute, discountCodeApplied, applyDiscountCode, debugLog, cartTotal, isoCode, config?.discountCode, settings.enable_debug_logs]);

  // Early return conditions with debug logging
  const shouldRender = !checkingAbandonedStatus && isAbandonedCheckout && variantsToOffer.length > 0 && marketAllowed;

  debugLog('AbandonedCartOffer', 'Render decision', {
    shouldRender,
    checkingAbandonedStatus,
    isAbandonedCheckout,
    variantsToOfferCount: variantsToOffer.length,
    marketAllowed,
    cartTotal,
    thresholdValue,
    isoCode,
    configLoaded: !!config
  }, settings.enable_debug_logs);

  if (!shouldRender) {
    debugLog('AbandonedCartOffer', 'Extension will not render', {
      reasons: {
        stillChecking: checkingAbandonedStatus,
        notAbandonedCheckout: !isAbandonedCheckout,
        noVariantsToOffer: variantsToOffer.length === 0,
        marketNotAllowed: !marketAllowed
      }
    }, settings.enable_debug_logs);
    return null;
  }

  const selectedVariant = selectedVariantId ? variants.find(v => v.id === selectedVariantId) : null;

  return (
    <BlockStack spacing='tight'>
      <Divider />
      {hasSelectedVariantInCart && selectedVariant ? (
        <ClaimedOffer
          selectedVariant={selectedVariant}
          currentOfferVariantId={currentOfferVariantId}
          isDisclosureOpen={isDisclosureOpen}
          setIsDisclosureOpen={setIsDisclosureOpen}
          isChangingSelection={isChangingSelection}
          setIsChangingSelection={setIsChangingSelection}
          setIsCollapsed={setIsCollapsed}
          selectedVariantId={selectedVariantId}
          setSelectedVariantId={setSelectedVariantId}
          variantsToOffer={variantsToOffer}
          settings={settings}
          adding={adding}
          handleChangeSelection={handleChangeSelection}
        />
      ) : (
        <UnclaimedOffer
          isQualified={isQualified}
          isUnclaimedDisclosureOpen={isUnclaimedDisclosureOpen}
          setIsUnclaimedDisclosureOpen={setIsUnclaimedDisclosureOpen}
          cartTotal={cartTotal}
          thresholdValue={thresholdValue}
          selectedVariant={selectedVariant}
          variants={variants}
          isCollapsed={isCollapsed}
          setIsCollapsed={setIsCollapsed}
          selectedVariantId={selectedVariantId}
          setSelectedVariantId={setSelectedVariantId}
          variantsToOffer={variantsToOffer}
          settings={settings}
          adding={adding}
          handleAddToCart={handleAddToCart}
          handleChangeSelection={handleChangeSelection}
          hasSelectedVariantInCart={hasSelectedVariantInCart}
          showError={showError}
          applyingDiscountCode={applyingDiscountCode}
          discountCodeApplied={discountCodeApplied}
          config={config}
        />
      )}
    </BlockStack>
  );
}

