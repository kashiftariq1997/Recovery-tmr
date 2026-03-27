/* global shopify */
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { config } from './config.js';

function getSettings() {
  const extensionSettings = shopify.settings?.value || {};
  return { ...config.defaultSettings, ...extensionSettings };
}

function debugLog(message, data) {
  const settings = getSettings();
  if (settings.enable_debug_logs) {
    console.debug(`[ConditionalOffer] ${message}`, data !== undefined ? data : '');
  }
}

function parseJsonConfig(raw) {
  if (!raw || !raw.variantId || !raw.minCartTotal || !raw.discountedPrice || !raw.originalPrice) return null;
  return {
    enabled: !!raw.enabled,
    variantId: String(raw.variantId),
    minCartTotal: parseFloat(raw.minCartTotal) || 0,
    discountedPrice: parseFloat(raw.discountedPrice) || 0,
    originalPrice: parseFloat(raw.originalPrice) || 0,
  };
}

function parseMetaobjectFields(fields) {
  const getValue = (key) => fields.find((f) => f.key === key)?.value;
  const variantId = getValue('variant_id');
  const minCartTotal = getValue('min_cart_total');
  const discountedPrice = getValue('discounted_price');
  const originalPrice = getValue('original_price');
  if (!variantId || !minCartTotal || !discountedPrice || !originalPrice) return null;
  return {
    enabled: getValue('enabled') === 'true',
    variantId,
    minCartTotal: parseFloat(minCartTotal),
    discountedPrice: parseFloat(discountedPrice),
    originalPrice: parseFloat(originalPrice),
  };
}

function loadConfigFromAppMetafields() {
  const appMetafields = shopify.appMetafields?.value || [];
  debugLog('Checking appMetafields', { count: appMetafields.length });

  const entry = appMetafields.find(
    (e) => e.metafield.key === 'products_discounter_config_json' && e.metafield.namespace === '$app:tmr_app'
  );
  if (!entry) return null;

  try {
    const raw = typeof entry.metafield.value === 'string' ? JSON.parse(entry.metafield.value) : entry.metafield.value;
    return parseJsonConfig(raw);
  } catch (e) {
    return null;
  }
}

export default function () {
  render(<Offer />, document.body);
}

function Offer() {
  const [offerConfig, setOfferConfig] = useState(null);
  const [variant, setVariant] = useState(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [showError, setShowError] = useState(false);

  const lines = shopify.lines.value;
  const country = shopify.localization?.country?.value;
  const isoCode = country?.isoCode;
  const translate = shopify.i18n.translate;

  const loadConfig = useCallback(async () => {
    const metafieldConfig = loadConfigFromAppMetafields();
    if (metafieldConfig) {
      debugLog('Config loaded from appMetafields', metafieldConfig);
      setOfferConfig(metafieldConfig);
      setConfigLoaded(true);
      return;
    }

    debugLog('Falling back to Storefront API');
    try {
      const result = await shopify.query(
        `{ metaobjects(type: "${config.metaobject_type}", first: 1) { edges { node { fields { key value } } } } }`
      );

      debugLog('Storefront API result', { hasData: !!result?.data, hasErrors: !!result?.errors, edgeCount: result?.data?.metaobjects?.edges?.length });

      if (result?.errors) {
        debugLog('Storefront API errors', result.errors);
      }

      const edges = result?.data?.metaobjects?.edges;
      if (edges && edges.length > 0) {
        const parsed = parseMetaobjectFields(edges[0].node.fields);
        debugLog('Config loaded from Storefront API', parsed);
        setOfferConfig(parsed);
      } else {
        debugLog('No metaobject entries found');
      }
    } catch (e) {
      debugLog('Storefront API exception', { name: e?.name, message: e?.message });
    } finally {
      setConfigLoaded(true);
    }
  }, []);

  useEffect(() => { loadConfig(); }, [loadConfig]);

  const fetchVariant = useCallback(async () => {
    if (!offerConfig?.variantId) return;
    debugLog('Fetching variant', { variantId: offerConfig.variantId, isoCode });
    try {
      const contextDirective = isoCode ? `@inContext(country: ${isoCode})` : '';
      const result = await shopify.query(`
        query ${contextDirective} {
          variant: node(id: "${offerConfig.variantId}") {
            ... on ProductVariant {
              id
              title
              availableForSale
              product { id title }
              image { url altText }
              price { amount currencyCode }
            }
          }
        }
      `);

      if (result?.errors) {
        debugLog('Variant query errors', result.errors);
        return;
      }

      const variantData = result?.data?.variant || null;
      debugLog('Fetched variant', { id: variantData?.id, title: variantData?.title, available: variantData?.availableForSale });
      setVariant(variantData);
    } catch (e) {
      debugLog('fetchVariant error', { message: e?.message });
    }
  }, [offerConfig?.variantId, isoCode]);

  useEffect(() => { fetchVariant(); }, [fetchVariant]);

  useEffect(() => {
    if (showError) {
      const timer = setTimeout(() => setShowError(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [showError]);

  async function handleAddToCart() {
    if (!variant) return;
    setAdding(true);
    debugLog('Adding to cart', { variantId: variant.id });
    const result = await shopify.applyCartLinesChange({
      type: 'addCartLine',
      merchandiseId: variant.id,
      quantity: 1,
      attributes: [{ key: config.attribute_key, value: '' }],
    });
    setAdding(false);
    if (result.type === 'error') {
      debugLog('Add to cart error', result);
      setShowError(true);
    }
  }

  if (!configLoaded || !offerConfig || !offerConfig.enabled || !variant) {
    debugLog('Not rendering', { configLoaded, hasConfig: !!offerConfig, enabled: offerConfig?.enabled, hasVariant: !!variant });
    return null;
  }

  const cartLineVariantIds = lines.map((item) => item.merchandise.id);
  if (cartLineVariantIds.includes(variant.id)) {
    debugLog('Variant already in cart');
    return null;
  }

  if (!variant.availableForSale) {
    debugLog('Variant not available for sale');
    return null;
  }

  const cartTotal = lines.reduce((total, line) => {
    const amount = line.cost?.totalAmount?.amount;
    return total + (typeof amount === 'string' ? parseFloat(amount) : Number(amount || 0));
  }, 0);

  if (cartTotal < offerConfig.minCartTotal) {
    debugLog('Cart total below threshold', { cartTotal, minCartTotal: offerConfig.minCartTotal });
    return null;
  }

  const productTitle = variant.product.title;
  const variantTitle = variant.title !== 'Default Title' ? variant.title : null;
  const imageUrl = variant.image?.url ?? config.default_image_url;
  const formattedOriginalPrice = shopify.i18n.formatCurrency(offerConfig.originalPrice);
  const formattedDiscountedPrice = shopify.i18n.formatCurrency(offerConfig.discountedPrice);

  debugLog('Rendering offer', { productTitle, variantTitle, cartTotal, originalPrice: formattedOriginalPrice, discountedPrice: formattedDiscountedPrice });

  return (
    <s-stack gap="large">
      <s-divider />
      <s-heading>{translate('offer.heading')}</s-heading>
      <s-grid gridTemplateColumns="64px 1fr auto" gap="base" alignItems="center">
        <s-image
          border="base"
          borderWidth="base"
          borderRadius="large"
          src={imageUrl}
          alt={productTitle}
          aspectRatio="1/1"
        />
        <s-stack gap="none">
          <s-text type="strong">{productTitle}</s-text>
          {variantTitle && <s-text color="subdued" type="small">{variantTitle}</s-text>}
          <s-stack direction="inline" gap="small">
            <s-text color="subdued" type="redundant">{formattedOriginalPrice}</s-text>
            <s-text type="strong">{formattedDiscountedPrice}</s-text>
          </s-stack>
        </s-stack>
        <s-button
          variant="secondary"
          loading={adding}
          accessibilityLabel={translate('offer.addToCartLabel', { title: productTitle })}
          onClick={handleAddToCart}
        >
          {translate('offer.addToCart')}
        </s-button>
      </s-grid>
      {showError && (
        <s-banner tone="critical">{translate('offer.addError')}</s-banner>
      )}
    </s-stack>
  );
}
