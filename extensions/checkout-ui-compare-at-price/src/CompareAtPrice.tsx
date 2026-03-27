import { useEffect, useState, useCallback } from "react";
import { CompareAtPriceResponseData } from "./types";
import { CONFIG } from "./config";
import { Text, useApi, InlineLayout, useTranslate, reactExtension, useCartLineTarget, useApplyCartLinesChange, useDiscountCodes, useLocalizationCountry, useSettings, BlockLayout, Icon } from "@shopify/ui-extensions-react/checkout";

reactExtension("purchase.checkout.cart-line-item.render-after", () => (
  <CompareAtPrice />
));

reactExtension("customer-account.order-status.cart-line-item.render-after", () => (
  <CompareAtPrice />
));

reactExtension("purchase.thank-you.cart-line-item.render-after", () => (
  <CompareAtPrice />
));

function CompareAtPrice() {
  const translate = useTranslate();
  const { query, i18n } = useApi();
  const cartLine = useCartLineTarget();
  const applyCartLinesChange = useApplyCartLinesChange();
  const settings = useSettings();
  const [compareAtPriceState, setCompareAtPriceState] = useState<{
    compare_at_price: string;
    saved_percentage: string;
    discount_amount: string;
    discount_label: string;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const discountCodes = useDiscountCodes();
  const { isoCode } = useLocalizationCountry();

  // Debug logging helper
  const debugLog = useCallback((message: string, data?: any) => {
    if (CONFIG.DEBUG_ENABLED) {
      console.debug(`[CompareAtPrice] ${message}`, data || '');
    }
  }, []);

  // Helper to safely parse numbers
  const safeParseNumber = useCallback((value: string | number): number => {
    const parsed = typeof value === 'string' ? parseFloat(value) : value;
    return isNaN(parsed) ? 0 : parsed;
  }, []);

  // Main effect to fetch compare at price and add attribute
  useEffect(() => {
    // Create an abort controller for this specific effect run
    const abortController = new AbortController();
    let isCancelled = false;

    const fetchCompareAtPriceAndAddAttribute = async () => {
      // Don't fetch if we don't have an isoCode yet
      if (!isoCode) {
        debugLog('No isoCode available yet, skipping fetch');
        return;
      }

      // Check if this request was cancelled before we start
      if (isCancelled || abortController.signal.aborted) {
        debugLog('Request cancelled before starting');
        return;
      }

      setIsLoading(true);
      debugLog('Starting fetchCompareAtPriceAndAddAttribute', {
        merchandiseId: cartLine.merchandise.id,
        quantity: cartLine.quantity,
        currentPrice: cartLine.cost.totalAmount.amount,
        currency: cartLine.cost.totalAmount.currencyCode,
        isoCode
      });

      try {
        // Get compare at price WITH context for display and attribute
        const compareAtPriceResponse = await query(`
          query GetCompareAtPrice($merchandiseId: ID!) @inContext(country: ${isoCode}) {
            node(id: $merchandiseId) {
              ... on ProductVariant {
                price {
                  amount
                  currencyCode
                }
                compareAtPrice {
                  amount
                  currencyCode
                }
              }
            }
          }
        `, { variables: { merchandiseId: cartLine.merchandise.id } });

        debugLog('Context-aware query response', compareAtPriceResponse);

        // Check if this request was cancelled while we were waiting
        if (isCancelled || abortController.signal.aborted) {
          debugLog('Request cancelled after query completed');
          return;
        }

        if (compareAtPriceResponse.errors?.length) {
          debugLog('Query errors found', compareAtPriceResponse.errors);
          return;
        }

        const compareAtPriceData = compareAtPriceResponse.data as CompareAtPriceResponseData;

        // Validate response data
        if (!compareAtPriceData?.node || !compareAtPriceData.node.compareAtPrice) {
          debugLog('No compare at price data found');
          return;
        }

        const contextualCurrency = compareAtPriceData.node.compareAtPrice.currencyCode;

        const contextPrice = safeParseNumber(compareAtPriceData.node.price.amount);
        const contextCompareAtPrice = safeParseNumber(compareAtPriceData.node.compareAtPrice.amount);

        // Handle compare at price attribute based on discount codes presence
        if (discountCodes.length > 0 && contextCompareAtPrice > 0) {
          const existingAttribute = cartLine.attributes.find(
            attr => attr.key === CONFIG.COMPARE_AT_PRICE_ATTRIBUTE_KEY
          );

          const currentAttributeValue = existingAttribute?.value;
          const newAttributeValue = contextCompareAtPrice.toString();

          // Only update if attribute doesn't exist or value has changed
          const shouldUpdateAttribute = !existingAttribute || currentAttributeValue !== newAttributeValue;

          if (shouldUpdateAttribute) {
            debugLog('Adding/updating contextual compare at price attribute (per unit)', {
              compareAtPricePerUnit: contextCompareAtPrice,
              cartLineId: cartLine.id,
              existingValue: currentAttributeValue,
              newValue: newAttributeValue,
              action: existingAttribute ? 'update' : 'add'
            });

            // Final check if this request was cancelled before making the cart update
            if (!isCancelled && !abortController.signal.aborted) {
              await applyCartLinesChange({
                id: cartLine.id,
                type: "updateCartLine",
                attributes: [
                  ...cartLine.attributes.filter(attr => attr.key !== CONFIG.COMPARE_AT_PRICE_ATTRIBUTE_KEY),
                  {
                    key: CONFIG.COMPARE_AT_PRICE_ATTRIBUTE_KEY,
                    value: newAttributeValue // Per unit, using contextual price
                  }
                ]
              });

              debugLog('Successfully added/updated contextual compare at price attribute');
            }
          } else {
            debugLog('Compare at price attribute already has correct value, skipping update', {
              existingValue: currentAttributeValue,
              contextualValue: newAttributeValue
            });
          }
        }

        // Check if there's actually a savings to display
        if (contextCompareAtPrice <= contextPrice || contextCompareAtPrice <= 0) {
          debugLog('No savings to display', {
            contextPrice,
            contextCompareAtPrice
          });
          return;
        }

        // Calculate totals
        const totalContextCompareAtPrice = contextCompareAtPrice * cartLine.quantity;
        const totalContextPrice = contextPrice * cartLine.quantity; // Current selling price total (before discounts)

        debugLog('Price calculations', {
          contextCompareAtPrice,
          contextPrice,
          quantity: cartLine.quantity,
          totalContextCompareAtPrice,
          totalContextPrice,
          contextualCurrency,
          isoCode
        });

        // Format currency for display (using context-aware price and contextual currency)
        const formattedCompareAtPriceCurrency = i18n.formatCurrency(totalContextCompareAtPrice, {
          currency: contextualCurrency,
          currencyDisplay: CONFIG.CURRENCY_DISPLAY,
          currencySign: CONFIG.CURRENCY_SIGN
        });

        // Calculate savings percentage based on setting
        // Default to 'discounted_price' (current behavior) if setting is not specified
        const calculationMethod = settings.savings_calculation_method || 'discounted_price';

        let savedPercentage = 0;
        if (totalContextCompareAtPrice > 0) {
          if (calculationMethod === 'original_price') {
            // Compare against original selling price (before any discounts)
            savedPercentage = Math.round(((totalContextCompareAtPrice - totalContextPrice) / totalContextCompareAtPrice) * 100);
          } else {
            // Compare against current cart price (including discounts) - default behavior
            savedPercentage = Math.round(((totalContextCompareAtPrice - cartLine.cost.totalAmount.amount) / totalContextCompareAtPrice) * 100);
          }
        }

        // Calculate discount amount (compare at price - original price)
        const discountAmount = totalContextCompareAtPrice - totalContextPrice;
        const formattedDiscountAmount = i18n.formatCurrency(discountAmount, {
          currency: contextualCurrency,
          currencyDisplay: CONFIG.CURRENCY_DISPLAY,
          currencySign: CONFIG.CURRENCY_SIGN
        });

        debugLog('Final calculations', {
          formattedPrice: formattedCompareAtPriceCurrency,
          savedPercentage,
          discountAmount,
          formattedDiscountAmount
        });

        // Final check if this request was cancelled before setting state
        if (isCancelled || abortController.signal.aborted) {
          debugLog('Request cancelled before setting final state');
          return;
        }

        // Only show if there are actual savings
        if (savedPercentage > 0) {
          setCompareAtPriceState({
            compare_at_price: formattedCompareAtPriceCurrency,
            saved_percentage: translate("savedPercentage", {
              savedPercentage
            }),
            discount_amount: formattedDiscountAmount,
            discount_label: translate("discountLabel").toUpperCase()
          });
        } else {
          debugLog('No savings to display after final calculation');
          setCompareAtPriceState(null);
        }
      } catch (error) {
        // Only log errors if the request wasn't cancelled
        if (!isCancelled && !abortController.signal.aborted) {
          debugLog('Error in fetchCompareAtPriceAndAddAttribute', error);
          console.error('[CompareAtPrice] Error:', error);
          setCompareAtPriceState(null);
        } else {
          debugLog('Request was cancelled, ignoring error');
        }
      } finally {
        // Only update loading state if this request wasn't cancelled
        if (!isCancelled && !abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchCompareAtPriceAndAddAttribute();

    // Cleanup function to cancel the request when effect re-runs or component unmounts
    return () => {
      isCancelled = true;
      abortController.abort();
      debugLog('Effect cleanup: cancelled previous request');
    };
  }, [
    cartLine.cost.totalAmount.amount,
    // cartLine.attributes.find(attr => attr.key === CONFIG.COMPARE_AT_PRICE_ATTRIBUTE_KEY)?.value,
    discountCodes.length,
    isoCode,
  ]);

  // Don't render anything if loading (when enabled) or no compare at price data
  if ((CONFIG.ENABLE_LOADING_STATE && isLoading) || !compareAtPriceState) {
    debugLog('Not rendering', { isLoading, hasState: !!compareAtPriceState });
    return null;
  }

  debugLog('Rendering compare at price', compareAtPriceState);

  return (
    <BlockLayout rows={["auto", "auto"]} spacing="extraTight">
      {/* First line: Discount icon + label + amount */}
      <InlineLayout columns={"auto"} spacing={"extraTight"} blockAlignment={"center"}>
        <Icon source="discount" size="small" appearance="subdued" />
        <Text size="small" appearance="subdued">
          {compareAtPriceState.discount_label}
        </Text>
        <Text size="small" appearance="subdued">
          (-{compareAtPriceState.discount_amount})
        </Text>
      </InlineLayout>
      {/* Second line: Compare at price with percentage */}
      <InlineLayout columns={"auto"} spacing={"extraTight"} blockAlignment={"center"}>
        <Text size="small" appearance="subdued" accessibilityRole={"deletion"}>
          {compareAtPriceState.compare_at_price}
        </Text>
        <Text size="small" appearance="subdued">
          ({compareAtPriceState.saved_percentage})
        </Text>
      </InlineLayout>
    </BlockLayout>
  );
}