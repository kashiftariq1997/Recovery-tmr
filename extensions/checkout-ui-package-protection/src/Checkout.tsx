import {
  reactExtension,
  useApi,
  useTranslate,
  Switch,
  Checkbox,
  InlineLayout,
  Text,
  useApplyCartLinesChange,
  useCartLines,
  Icon,
  Pressable,
  InlineSpacer,
  useAppMetafields,
  Button,
  useSettings,
  useStorage,
  useLocalizationCountry,
  useAttributeValues
} from '@shopify/ui-extensions-react/checkout';
import { useEffect, useState, useCallback } from 'react';
import { ProtectionModal } from './ProtectionModal';
import { defaultSettings } from './config';
import type {
  ProtectionSettings,
  AppMetafieldEntry,
  PackageProtectionConfigJSON
} from './types';
import { CartLine } from '@shopify/ui-extensions/checkout';

export default reactExtension(
  'purchase.checkout.block.render',
  () => <Extension />,
);

function Extension() {
  const { i18n, query } = useApi();
  const translate = useTranslate();
  const applyCartLinesChange = useApplyCartLinesChange();
  const cartLines = useCartLines();
  const appMetafields = useAppMetafields() as AppMetafieldEntry[];
  const storage = useStorage();
  const localization = useLocalizationCountry();
  const { isoCode } = localization;
  const [isLoading, setIsLoading] = useState(false);
  const [optimisticState, setOptimisticState] = useState<boolean | null>(null);
  const [shippingProtection, setPackageProtection] = useState<PackageProtectionConfigJSON | null>(null);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [productTags, setProductTags] = useState<Map<string, string[]>>(new Map());
  const [variantPrices, setVariantPrices] = useState<Map<string, { price: number; compareAtPrice?: number; currencyCode: string }>>(new Map());
  const [previousCountry, setPreviousCountry] = useState<string | null>(null);
  const [wasProtectionEnabledBeforeMarketChange, setWasProtectionEnabledBeforeMarketChange] = useState(false);
  const [wasProtectionEnabledBeforePickup, setWasProtectionEnabledBeforePickup] = useState(false);
  const [isProcessingMarketChange, setIsProcessingMarketChange] = useState(false);
  const [isProcessingPickupChange, setIsProcessingPickupChange] = useState(false);

  // Get checkout type attribute to detect pickup orders
  const [checkoutType] = useAttributeValues(['__TMR_APP_CHECKOUT_TYPE']);
  const isPickupOrder = checkoutType === 'PICKUP';

  // Get settings from Shopify extension configuration with fallback to defaults
  const extensionSettings: Partial<ProtectionSettings> = useSettings();
  const settings: ProtectionSettings = { ...defaultSettings, ...extensionSettings };

  // Debug logging helper
  const debugLog = useCallback((message: string, data?: any) => {
    if (settings.debug_enabled) {
      console.debug(`[PackageProtection] ${message}`, data || '');
    }
  }, [settings.debug_enabled]);

  // Helper function to check if a market is valid for package protection
  const isMarketValid = useCallback((countryCode: string) => {
    if (!shippingProtection?.marketsConfig ||
      !Array.isArray(shippingProtection.marketsConfig) ||
      shippingProtection.marketsConfig.length === 0) {
      // No market restrictions, all markets are valid
      return true;
    }

    return shippingProtection.marketsConfig.some(market => market.iso === countryCode);
  }, [shippingProtection?.marketsConfig]);

  // Helper function to get market configuration for a country
  const getMarketConfig = useCallback((countryCode: string) => {
    if (!shippingProtection?.marketsConfig ||
      !Array.isArray(shippingProtection.marketsConfig) ||
      shippingProtection.marketsConfig.length === 0) {
      return null;
    }

    return shippingProtection.marketsConfig.find(market => market.iso === countryCode) || null;
  }, [shippingProtection?.marketsConfig]);

  // Helper function to update localStorage with protection state
  const updateProtectionStorage = useCallback(async (isEnabled: boolean) => {
    try {
      await storage.write('tmr-package-protection', isEnabled.toString());
      debugLog('Updated localStorage tmr-package-protection:', isEnabled);
    } catch (error) {
      debugLog('Error updating localStorage tmr-package-protection:', error);
    }
  }, [storage, debugLog]);

  // GraphQL query to fetch product tags and variant prices from Storefront API
  const PRODUCT_DATA_QUERY = `
    query getProductData($productIds: [ID!]!, $variantIds: [ID!]!) @inContext(country: ${isoCode}) {
      products: nodes(ids: $productIds) {
        ... on Product {
          id
          tags
        }
      }
      variants: nodes(ids: $variantIds) {
        ... on ProductVariant {
          id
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
  `;

  // Function to fetch product tags and variant prices from Storefront API using useApi query
  const fetchProductData = useCallback(async (productIds: string[], variantIds: string[]) => {
    if (productIds.length === 0 && variantIds.length === 0) {
      return;
    }

    // Don't fetch if we don't have an isoCode yet
    if (!isoCode) {
      debugLog('No isoCode available yet, skipping fetch');
      return;
    }

    try {
      debugLog('Fetching product data from Storefront API', { productIds, variantIds, isoCode });

      const result = await query(PRODUCT_DATA_QUERY, {
        variables: { productIds, variantIds }
      });

      if (result.errors) {
        throw new Error(`GraphQL errors: ${JSON.stringify(result.errors)}`);
      }

      const data = result.data as any;

      // Process product tags
      if (data?.products && productIds.length > 0) {
        const newProductTags = new Map(productTags);
        data.products.forEach((product: any) => {
          if (product && product.id && product.tags) {
            newProductTags.set(product.id, product.tags);
            debugLog(`Fetched tags for product ${product.id}:`, product.tags);
          }
        });
        setProductTags(newProductTags);
      }

      // Process variant prices
      if (data?.variants && variantIds.length > 0) {
        const newVariantPrices = new Map(variantPrices);
        data.variants.forEach((variant: any) => {
          if (variant && variant.id && variant.price) {
            const priceData = {
              price: parseFloat(variant.price.amount),
              compareAtPrice: variant.compareAtPrice ? parseFloat(variant.compareAtPrice.amount) : undefined,
              currencyCode: variant.price.currencyCode
            };
            newVariantPrices.set(variant.id, priceData);
            debugLog(`Fetched price for variant ${variant.id}:`, priceData);
          }
        });
        setVariantPrices(newVariantPrices);
      }
    } catch (error) {
      debugLog('Error fetching product data:', error);
    }
  }, [debugLog, productTags, variantPrices, PRODUCT_DATA_QUERY, query, isoCode]);

  // Effect to fetch product tags and variant prices when cart lines change
  useEffect(() => {
    const productIds = cartLines
      .map(line => line.merchandise.product?.id)
      .filter((id): id is string => !!id)
      .filter(id => !productTags.has(id)); // Only fetch tags we don't have yet

    const variantIds = cartLines
      .map(line => line.merchandise.id)
      .filter((id): id is string => !!id)
      .filter(id => !variantPrices.has(id)); // Only fetch prices we don't have yet

    if (productIds.length > 0 || variantIds.length > 0) {
      fetchProductData(productIds, variantIds);
    }
  }, [cartLines, productTags, variantPrices, fetchProductData, isoCode]);

  // Helper function to check if a cart line has the protection exempt tag
  // Uses product tags fetched from the Storefront API
  const hasProtectionExemptTag = useCallback((line: CartLine): boolean => {
    const productId = line.merchandise.product?.id;

    if (!productId) {
      debugLog('No product ID found for cart line:', line.merchandise.id);
      return false;
    }

    const tags = productTags.get(productId);

    if (!tags) {
      debugLog('No tags found for product:', productId);
      return false; // Tags not loaded yet or don't exist
    }

    const hasExemptTag = tags.includes(settings.exempt_tag);

    if (hasExemptTag) {
      debugLog('Found exempt tag for product:', {
        productId,
        exemptTag: settings.exempt_tag,
        allTags: tags
      });
    }

    return hasExemptTag;
  }, [productTags, debugLog, settings.exempt_tag]);

  // Parse app configuration from metafields when they change
  useEffect(() => {
    const parseAppConfig = () => {
      try {
        debugLog('Parsing app metafields', { metafieldCount: appMetafields.length });

        // Find the JSON metafield containing the package protection config
        const configMetafield = appMetafields.find((entry) =>
          entry.metafield.type === 'json' &&
          entry.metafield.key === 'package_protection_config_json' &&
          entry.metafield.namespace === '$app:tmr_app'
        );

        if (!configMetafield) {
          debugLog('No package protection config metafield found');
          setPackageProtection(null);
          return;
        }

        const parsedConfig: PackageProtectionConfigJSON = JSON.parse(configMetafield.metafield.value);
        debugLog('Parsed package protection configuration:', parsedConfig);

        // Validate required fields and enabled state
        if (parsedConfig.enabled && parsedConfig.variantId && parsedConfig.protectionPercentage) {
          debugLog('Setting package protection config:', parsedConfig);
          debugLog(`Using exempt tag from settings: '${settings.exempt_tag}' to exclude products from protection calculations`);

          if (parsedConfig.marketsConfig && parsedConfig.marketsConfig.length > 0) {
            debugLog('Package protection configured for specific markets:', parsedConfig.marketsConfig.map(m => `${m.iso}: ${m.maxOrderValue > 0 ? m.maxOrderValue : 'no limit'}`));
          } else {
            debugLog('Package protection configured for all markets (no restrictions)');
          }

          setPackageProtection(parsedConfig);
          setHasInitialized(false);
        } else {
          debugLog('Package protection is disabled or has invalid configuration');
          setPackageProtection(null);
        }

      } catch (error) {
        debugLog('Error parsing app configuration metafield:', error);
        setPackageProtection(null);
      }
    };

    parseAppConfig();
  }, [appMetafields, debugLog]);

  // Find all protection variant line items in cart
  const protectionLines = shippingProtection?.variantId ?
    cartLines.filter(line => line.merchandise.id === shippingProtection.variantId) :
    [];

  // Derive protection state from cart, but use optimistic state during loading
  const cartBasedState = protectionLines.length > 0;
  const isProtectionSelected = isLoading && optimisticState !== null ? optimisticState : cartBasedState;

  // Helper function to calculate original line total using queried price data
  const calculateOriginalLineTotal = useCallback((line: CartLine): number => {
    const variantPriceData = variantPrices.get(line.merchandise.id);

    if (variantPriceData) {
      // Use the original price from the GraphQL query (with proper context)
      return variantPriceData.price * line.quantity;
    } else {
      // Fallback to current cart price if we don't have the original price yet
      return Number(line.cost.totalAmount.amount);
    }
  }, [variantPrices]);

  // Effect to handle country/market changes
  useEffect(() => {
    const handleMarketChange = async () => {
      if (!shippingProtection?.variantId || !shippingProtection?.enabled || isLoading || isProcessingMarketChange) {
        return;
      }

      const currentCountry = localization.isoCode;

      // Initialize previous country on first run
      if (previousCountry === null) {
        setPreviousCountry(currentCountry);
        return;
      }

      // Check if country actually changed
      if (previousCountry === currentCountry) {
        return;
      }

      // Get current protection lines to check state
      const currentProtectionLines = cartLines.filter(line => line.merchandise.id === shippingProtection.variantId);

      debugLog('Country changed', {
        from: previousCountry,
        to: currentCountry,
        wasProtectionEnabled: currentProtectionLines.length > 0
      });

      const wasValidMarket = isMarketValid(previousCountry);
      const isValidMarket = isMarketValid(currentCountry);
      const hasProtection = currentProtectionLines.length > 0;

      // Prevent concurrent processing
      setIsProcessingMarketChange(true);
      setIsLoading(true);

      try {
        if (wasValidMarket && !isValidMarket) {
          // Moving from valid to invalid market - remove protection if present
          if (hasProtection) {
            debugLog(`Removing protection due to invalid market change: ${previousCountry} -> ${currentCountry}`);
            setWasProtectionEnabledBeforeMarketChange(true);

            // Remove all protection variants from cart
            for (const line of currentProtectionLines) {
              await applyCartLinesChange({
                type: 'removeCartLine',
                id: line.id,
                quantity: line.quantity,
              });
            }

            await updateProtectionStorage(false);
            debugLog('Protection removed due to market restriction');
          }
        } else if (!wasValidMarket && isValidMarket) {
          // Moving from invalid to valid market - add protection if it was enabled before
          if (wasProtectionEnabledBeforeMarketChange && !hasProtection) {
            debugLog(`Re-adding protection due to valid market change: ${previousCountry} -> ${currentCountry}`);

            // Check if there are eligible items and order value is within limits
            const eligibleLines = cartLines.filter(line =>
              line.merchandise.id !== shippingProtection.variantId &&
              !hasProtectionExemptTag(line)
            );

            if (eligibleLines.length > 0) {
              const marketConfig = getMarketConfig(currentCountry);
              let canAddProtection = true;

              // Check order value limits for the new market
              if (marketConfig &&
                marketConfig.maxOrderValue &&
                marketConfig.maxOrderValue > 0) {
                // Calculate eligible total using original prices from GraphQL query
                const eligibleTotal = eligibleLines.reduce((sum, line) => {
                  if (line.merchandise.id === shippingProtection.variantId) {
                    return sum; // Skip protection items
                  }
                  // Use original price from GraphQL query (with proper context)
                  const originalLineTotal = calculateOriginalLineTotal(line);
                  return sum + originalLineTotal;
                }, 0);

                if (eligibleTotal > marketConfig.maxOrderValue) {
                  canAddProtection = false;
                  debugLog(`Cannot re-add protection: cart total (${eligibleTotal}) exceeds max order value (${marketConfig.maxOrderValue}) for market ${currentCountry}`);
                }
              }

              if (canAddProtection) {
                await applyCartLinesChange({
                  type: 'addCartLine',
                  merchandiseId: shippingProtection.variantId,
                  quantity: 1,
                });

                await updateProtectionStorage(true);
                debugLog('Protection re-added after returning to valid market');
              }
            }

            setWasProtectionEnabledBeforeMarketChange(false);
          }
        }

        // Update previous country after successful processing
        setPreviousCountry(currentCountry);
      } catch (error) {
        debugLog('Error handling market change:', error);
      } finally {
        setIsLoading(false);
        setIsProcessingMarketChange(false);
      }
    };

    handleMarketChange();
  }, [
    localization.isoCode,
    previousCountry,
    shippingProtection?.variantId,
    shippingProtection?.enabled,
    isLoading,
    isProcessingMarketChange,
    isMarketValid,
    getMarketConfig,
    cartLines,
    hasProtectionExemptTag,
    applyCartLinesChange,
    updateProtectionStorage,
    debugLog,
    wasProtectionEnabledBeforeMarketChange,
    calculateOriginalLineTotal
  ]);

  // Effect to handle pickup order changes
  useEffect(() => {
    const handlePickupChange = async () => {
      if (!shippingProtection?.variantId || !shippingProtection?.enabled || isLoading || isProcessingPickupChange) {
        return;
      }

      // Get current protection lines to check state
      const currentProtectionLines = cartLines.filter(line => line.merchandise.id === shippingProtection.variantId);
      const hasProtection = currentProtectionLines.length > 0;

      debugLog('Pickup state changed', {
        isPickupOrder,
        hasProtection,
        wasProtectionEnabledBeforePickup
      });

      // Prevent concurrent processing
      setIsProcessingPickupChange(true);
      setIsLoading(true);

      try {
        if (isPickupOrder && hasProtection) {
          // Switching to pickup - remove protection and remember it was enabled
          debugLog('Removing protection due to pickup order selection');
          setWasProtectionEnabledBeforePickup(true);

          // Remove all protection variants from cart
          for (const line of currentProtectionLines) {
            await applyCartLinesChange({
              type: 'removeCartLine',
              id: line.id,
              quantity: line.quantity,
            });
          }

          await updateProtectionStorage(false);
          debugLog('Protection removed due to pickup order selection');
        } else if (!isPickupOrder && !hasProtection && wasProtectionEnabledBeforePickup) {
          // Switching from pickup to delivery - restore protection if it was enabled before
          debugLog('Re-adding protection after pickup deselection');

          // Check if there are eligible items
          const eligibleLines = cartLines.filter(line =>
            line.merchandise.id !== shippingProtection.variantId &&
            !hasProtectionExemptTag(line)
          );

          if (eligibleLines.length > 0) {
            // Check market validity and order value limits
            const currentCountry = localization.isoCode;
            const isValidMarket = isMarketValid(currentCountry);
            let canAddProtection = isValidMarket;

            if (canAddProtection) {
              const marketConfig = getMarketConfig(currentCountry);
              if (marketConfig &&
                marketConfig.maxOrderValue &&
                marketConfig.maxOrderValue > 0) {
                // Calculate eligible total using original prices from GraphQL query
                const eligibleTotal = eligibleLines.reduce((sum, line) => {
                  if (line.merchandise.id === shippingProtection.variantId) {
                    return sum; // Skip protection items
                  }
                  // Use original price from GraphQL query (with proper context)
                  const originalLineTotal = calculateOriginalLineTotal(line);
                  return sum + originalLineTotal;
                }, 0);

                if (eligibleTotal > marketConfig.maxOrderValue) {
                  canAddProtection = false;
                  debugLog(`Cannot re-add protection after pickup: cart total (${eligibleTotal}) exceeds max order value (${marketConfig.maxOrderValue}) for market ${currentCountry}`);
                }
              }
            }

            if (canAddProtection) {
              await applyCartLinesChange({
                type: 'addCartLine',
                merchandiseId: shippingProtection.variantId,
                quantity: 1,
              });

              await updateProtectionStorage(true);
              debugLog('Protection re-added after pickup deselection');
            }
          }

          setWasProtectionEnabledBeforePickup(false);
        }
      } catch (error) {
        debugLog('Error handling pickup change:', error);
      } finally {
        setIsLoading(false);
        setIsProcessingPickupChange(false);
      }
    };

    handlePickupChange();
  }, [
    isPickupOrder,
    shippingProtection?.variantId,
    shippingProtection?.enabled,
    isLoading,
    isProcessingPickupChange,
    cartLines,
    hasProtectionExemptTag,
    applyCartLinesChange,
    updateProtectionStorage,
    debugLog,
    wasProtectionEnabledBeforePickup,
    isMarketValid,
    getMarketConfig,
    localization.isoCode,
    calculateOriginalLineTotal
  ]);

  // Cleanup multiple protection variants, enforce quantity=1, and remove protection if it's the only item
  useEffect(() => {
    const performCleanup = async () => {
      if (!shippingProtection?.variantId || isLoading || isProcessingMarketChange || isProcessingPickupChange) {
        return; // No cleanup needed or operation in progress
      }

      const currentEligibleLines = cartLines.filter(line =>
        line.merchandise.id !== shippingProtection.variantId &&
        !hasProtectionExemptTag(line)
      );
      const shouldRemoveProtection = protectionLines.length > 0 && currentEligibleLines.length === 0;
      const hasMultipleProtection = protectionLines.length > 1;
      const hasIncorrectQuantity = protectionLines.some(line => line.quantity !== 1);

      if (!shouldRemoveProtection && !hasMultipleProtection && !hasIncorrectQuantity) {
        return; // No cleanup needed
      }

      setIsLoading(true);

      try {
        if (shouldRemoveProtection) {
          debugLog('Auto-cleanup: Protection is the only item in cart, removing it', {
            protectionLinesCount: protectionLines.length,
            eligibleLinesCount: currentEligibleLines.length,
            totalCartLines: cartLines.length
          });

          // Remove all protection variants when they're the only items in cart
          for (const line of protectionLines) {
            await applyCartLinesChange({
              type: 'removeCartLine',
              id: line.id,
              quantity: line.quantity,
            });
          }

          debugLog('Auto-cleanup completed: All protection variants removed from empty cart');
          await updateProtectionStorage(false);
        } else if (hasMultipleProtection || hasIncorrectQuantity) {
          debugLog('Auto-cleanup: Multiple protection variants or incorrect quantities detected', {
            count: protectionLines.length,
            quantities: protectionLines.map(line => line.quantity)
          });

          if (hasMultipleProtection) {
            // Remove extra protection lines (keep only the first one)
            const linesToRemove = protectionLines.slice(1);
            for (const line of linesToRemove) {
              await applyCartLinesChange({
                type: 'removeCartLine',
                id: line.id,
                quantity: line.quantity,
              });
            }
            debugLog(`Removed ${linesToRemove.length} duplicate protection lines`);
          }

          // Update quantity to 1 on the remaining protection line (first one)
          const primaryProtectionLine = protectionLines[0];
          if (primaryProtectionLine && primaryProtectionLine.quantity !== 1) {
            await applyCartLinesChange({
              type: 'updateCartLine',
              id: primaryProtectionLine.id,
              quantity: 1,
            });
            debugLog(`Updated protection line quantity from ${primaryProtectionLine.quantity} to 1`);
          }

          debugLog('Auto-cleanup completed: Enforced single protection product with quantity 1');
        }
      } catch (error) {
        debugLog('Error during auto-cleanup', error);
      } finally {
        setIsLoading(false);
        setOptimisticState(null); // Clear optimistic state after cleanup
      }
    };

    performCleanup();
  }, [cartLines.length, protectionLines.length, shippingProtection?.variantId, applyCartLinesChange, isLoading, isProcessingMarketChange, isProcessingPickupChange, debugLog, hasProtectionExemptTag, updateProtectionStorage]);

  useEffect(() => {
    const initializeDefaultState = async () => {
      if (!shippingProtection?.variantId || !shippingProtection?.enabled || hasInitialized || isLoading || isProcessingMarketChange || isProcessingPickupChange) {
        return;
      }

      const eligibleLines = cartLines.filter(line =>
        line.merchandise.id !== shippingProtection.variantId &&
        !hasProtectionExemptTag(line)
      );

      if (eligibleLines.length > 0 && protectionLines.length === 0 && settings.default_checked) {
        debugLog('Initializing default checked state', {
          defaultChecked: settings.default_checked,
          hasEligibleItems: eligibleLines.length > 0,
          currentProtectionLines: protectionLines.length
        });

        setIsLoading(true);
        setOptimisticState(true);

        try {
          await applyCartLinesChange({
            type: 'addCartLine',
            merchandiseId: shippingProtection.variantId,
            quantity: 1,
          });

          debugLog('Default protection added to cart');
          // Update localStorage after successful default initialization
          await updateProtectionStorage(true);
        } catch (error) {
          debugLog('Error adding default protection', error);
          setOptimisticState(false);
        } finally {
          setIsLoading(false);
          setOptimisticState(null);
        }
      }

      setHasInitialized(true);
    };

    initializeDefaultState();
  }, [shippingProtection?.variantId, shippingProtection?.enabled, hasInitialized, isLoading, isProcessingMarketChange, isProcessingPickupChange, cartLines.length, protectionLines.length, settings.default_checked, applyCartLinesChange, debugLog, hasProtectionExemptTag, updateProtectionStorage]);

  const handleProtectionChange = useCallback(async (isChecked: boolean) => {
    if (!shippingProtection?.variantId || isLoading || isProcessingMarketChange || isProcessingPickupChange) return;

    const variantId = shippingProtection.variantId;
    setIsLoading(true);
    setOptimisticState(isChecked);

    debugLog('Protection change started', {
      isChecked,
      variantId,
      currentProtectionLines: protectionLines.length
    });

    try {
      if (isChecked) {
        // First, remove any existing protection variants to ensure only one exists
        if (protectionLines.length > 0) {
          debugLog('Removing existing protection variants', { count: protectionLines.length });

          for (const line of protectionLines) {
            await applyCartLinesChange({
              type: 'removeCartLine',
              id: line.id,
              quantity: line.quantity,
            });
          }
        }

        // Add exactly one protection variant to cart
        await applyCartLinesChange({
          type: 'addCartLine',
          merchandiseId: variantId,
          quantity: 1,
        });

        debugLog('Protection added to cart');
      } else {
        // Remove all protection variants from cart
        if (protectionLines.length > 0) {
          debugLog('Removing all protection variants', { count: protectionLines.length });

          for (const line of protectionLines) {
            await applyCartLinesChange({
              type: 'removeCartLine',
              id: line.id,
              quantity: line.quantity,
            });
          }
        }
      }

      // Update localStorage after successful cart operations
      await updateProtectionStorage(isChecked);
    } catch (error) {
      debugLog('Error updating package protection', error);
    } finally {
      setIsLoading(false);
      setOptimisticState(null); // Clear optimistic state
    }
  }, [shippingProtection?.variantId, isLoading, isProcessingMarketChange, isProcessingPickupChange, protectionLines, applyCartLinesChange, debugLog, updateProtectionStorage]);

  // Calculate percentage-based price when protection is not added
  // Uses original prices by adding back total discount amount
  const calculatePercentagePrice = useCallback(() => {
    if (!shippingProtection?.protectionPercentage) return null;

    let eligibleTotal = 0;
    let calculationMethod = 'original prices (GraphQL query)';

    // Calculate total using current prices (after discounts)
    const exemptItems = cartLines.filter(line =>
      line.merchandise.id !== shippingProtection.variantId &&
      hasProtectionExemptTag(line)
    );

    // Calculate total using original prices from GraphQL query
    eligibleTotal = cartLines.reduce((sum, line) => {
      // Skip the protection product itself
      if (line.merchandise.id === shippingProtection.variantId) {
        return sum;
      }

      // Skip items with protection exempt tag
      if (hasProtectionExemptTag(line)) {
        return sum;
      }

      // Use original price from GraphQL query (with proper context)
      const originalLineTotal = calculateOriginalLineTotal(line);
      return sum + originalLineTotal;
    }, 0);

    if (exemptItems.length > 0) {
      debugLog(`Found ${exemptItems.length} items with '${settings.exempt_tag}' tag - excluding from protection calculations`);
    }

    const percentageAmount = (eligibleTotal * shippingProtection.protectionPercentage) / 100;

    // Get currency from first variant price data or fallback
    const firstVariantPriceData = Array.from(variantPrices.values())[0];
    const currencyCode = firstVariantPriceData?.currencyCode || cartLines[0]?.cost.totalAmount.currencyCode || 'USD';

    debugLog(`Protection calculation using ${calculationMethod}: eligible total $${eligibleTotal.toFixed(2)} * ${shippingProtection.protectionPercentage}% = $${percentageAmount.toFixed(2)} (${currencyCode})`);

    return {
      amount: percentageAmount,
      currencyCode: currencyCode
    };
  }, [shippingProtection?.protectionPercentage, shippingProtection?.variantId, cartLines, calculateOriginalLineTotal, hasProtectionExemptTag, debugLog, settings.exempt_tag, variantPrices]);

  // Get protection variant price and calculate percentage-based price
  const protectionPrice = protectionLines.length > 0 ? protectionLines[0].cost.totalAmount : null;
  const percentagePrice = calculatePercentagePrice();

  // Format the price to display - show price consistently during loading
  const formattedPrice = (() => {
    // During loading, use optimistic state to determine what price to show
    const shouldShowActualPrice = isLoading ? optimisticState : isProtectionSelected;

    if (shouldShowActualPrice && protectionPrice) {
      // Show actual cart price when protection is selected
      return i18n.formatCurrency(protectionPrice.amount, {
        currency: protectionPrice.currencyCode,
      });
    } else if (percentagePrice) {
      // Show calculated percentage price when protection is not selected
      return i18n.formatCurrency(percentagePrice.amount, {
        currency: percentagePrice.currencyCode,
      });
    }

    return null;
  })();

  // Determine control type (default to 'switch' if not specified)
  const controlType = settings.control_type === 'checkbox' ? 'checkbox' : 'switch';

  // Check conditions for early return AFTER all hooks have been called
  if (!shippingProtection?.variantId || !shippingProtection?.enabled) {
    debugLog('Package protection is not enabled or variant ID is missing, hiding protection UI', shippingProtection);
    return null;
  }

  // Check if this is a pickup order - hide protection UI for pickup orders
  if (isPickupOrder) {
    debugLog('Package protection not available for pickup orders');
    return null;
  }

  // Check market inclusion - if marketsConfig exists and is not empty, check if current country is included
  const currentCountry = localization.isoCode;

  if (!isMarketValid(currentCountry)) {
    debugLog(`Package protection not available for country: ${currentCountry}. Configured markets:`,
      shippingProtection.marketsConfig?.map(m => m.iso) || []);
    return null;
  }

  const currentMarketConfig = getMarketConfig(currentCountry);
  if (currentMarketConfig) {
    debugLog(`Found market configuration for ${currentCountry}:`, currentMarketConfig);
  }

  // Don't show protection UI if there are no eligible items in the cart
  // Eligible items are those that are not protection products and don't have the exempt tag
  const eligibleLines = cartLines.filter(line =>
    line.merchandise.id !== shippingProtection.variantId &&
    !hasProtectionExemptTag(line)
  );

  if (eligibleLines.length === 0) {
    debugLog('No eligible items for protection in cart (excluding protection products and exempt items), hiding protection UI');
    return null;
  }

  // Check max order value - if set for current market and cart total exceeds it, don't show protection UI
  if (currentMarketConfig &&
    currentMarketConfig.maxOrderValue &&
    typeof currentMarketConfig.maxOrderValue === 'number' &&
    currentMarketConfig.maxOrderValue > 0) {
    // Calculate eligible total using original prices from GraphQL query
    const eligibleTotal = eligibleLines.reduce((sum, line) => {
      if (line.merchandise.id === shippingProtection.variantId) {
        return sum; // Skip protection items
      }
      // Use original price from GraphQL query (with proper context)
      const originalLineTotal = calculateOriginalLineTotal(line);
      return sum + originalLineTotal;
    }, 0);

    if (eligibleTotal > currentMarketConfig.maxOrderValue) {
      debugLog(`Cart total (${eligibleTotal}) exceeds max order value (${currentMarketConfig.maxOrderValue}) for market ${currentCountry}, hiding protection UI`);
      return null;
    }

    debugLog(`Cart total (${eligibleTotal}) is within max order value (${currentMarketConfig.maxOrderValue}) for market ${currentCountry}`);
  }

  return (
    <InlineLayout columns={['auto', 'auto', 'fill', 'auto']} blockAlignment={'center'}>
      {controlType === 'checkbox' ? (
        <Checkbox
          checked={isProtectionSelected}
          onChange={handleProtectionChange}
          disabled={isLoading || isProcessingMarketChange || isProcessingPickupChange}
          accessibilityLabel={translate("label")}
        />
      ) : (
        <Switch
          checked={isProtectionSelected}
          onChange={handleProtectionChange}
          disabled={isLoading || isProcessingMarketChange || isProcessingPickupChange}
          accessibilityLabel={translate("label")}
        />
      )}
      <InlineSpacer spacing="tight" />
      <InlineLayout columns={['auto', 'auto']} spacing="extraTight" blockAlignment="center">
        <Pressable
          onPress={() => handleProtectionChange(!isProtectionSelected)}
          disabled={isLoading || isProcessingMarketChange || isProcessingPickupChange}
        >
          <Text emphasis="bold">
            {translate("label")}
          </Text>
        </Pressable>
        <Button
          kind="plain"
          overlay={
            <ProtectionModal
              settings={settings}
              shippingProtection={shippingProtection}
              isProtectionSelected={isProtectionSelected}
              onProtectionChange={handleProtectionChange}
              isLoading={isLoading}
              formattedPrice={formattedPrice}
            />
          }
        >
          <Icon source="info" />
        </Button>
      </InlineLayout>
      {formattedPrice && (
        <Text appearance="subdued">
          {formattedPrice}
        </Text>
      )}
    </InlineLayout>
  );
}