/**
 * Abandoned Cart Offer cart transformer operation
 *
 * Sets qualifying products to $0.00 when the cart has the __ABANDONED_CHECKOUT_QUALIFIED attribute.
 * Only processes items that have the __ABANDONED_CART_OFFER attribute set to "true".
 * Validates cart value against market-specific minimum requirements.
 */

import type {
  CartTransformOperation,
  RunInput,
  OperationContext,
  AbandonedCartOfferConfig,
  CartLineProcessingResult,
  CartLine
} from '../types';
import type { CartOperation } from '../../generated/api';
import {
  extractVariantId,
  isValidCartLineForPricing,
  getMatchingCartLines,
  hasCartLineAttribute,
  hasCartAttribute
} from '../utils';
import { validateAbandonedCartOfferConfig, validateRegexPattern } from '../utils';

const ABANDONED_CHECKOUT_QUALIFIED_ATTRIBUTE = "__ABANDONED_CHECKOUT_QUALIFIED";
const ABANDONED_CART_OFFER_ATTRIBUTE = "__ABANDONED_CART_OFFER";

/**
 * Processes a single cart line and determines if it qualifies for free abandoned cart offer
 */
const processCartLine = (
  cartLine: CartLine,
  targetVariantIds: string[]
): CartLineProcessingResult => {
  const originalPrice = parseFloat(cartLine.cost!.amountPerQuantity!.amount);
  const quantity = cartLine.quantity;
  const variantId = extractVariantId(cartLine);

  // Check if this cart line has the abandoned cart offer attribute
  const hasOfferAttribute = hasCartLineAttribute(cartLine, ABANDONED_CART_OFFER_ATTRIBUTE, "true");

  // Check if this is a target product for the abandoned cart offer AND has the offer attribute
  if (hasOfferAttribute &&
    cartLine.merchandise?.__typename === "ProductVariant" &&
    targetVariantIds.includes(cartLine.merchandise.id)) {

    return {
      status: '✅',
      adjustedPrice: 0, // Set price to 0 for abandoned cart offer
      adjustment: -originalPrice,
      transformationType: 'ABANDONED_CART_OFFER',
      originalPrice,
      quantity,
      variantId,
    };
  }

  return {
    status: '❌',
    adjustedPrice: originalPrice,
    adjustment: 0,
    transformationType: 'NONE',
    originalPrice,
    quantity,
    variantId,
  };
};



/**
 * Tests if any products in the cart match the regex pattern
 */
const testRegexPattern = (cartLines: CartLine[], pattern: string): boolean => {
  try {
    const regex = new RegExp(pattern);
    return cartLines.some((line: CartLine) => {
      if (line.merchandise?.__typename === 'ProductVariant') {
        const productTitle = line.merchandise.product?.title || '';
        const variantTitle = line.merchandise.title || '';
        return regex.test(productTitle) || regex.test(variantTitle);
      }
      return false;
    });
  } catch (error) {
    // Invalid regex pattern - return false without logging to respect limits
    return false;
  }
};

/**
 * Abandoned Cart Offer Operation
 */
export const abandonedCartOfferOperation: CartTransformOperation = {
  name: 'abandoned-cart-offer',
  description: 'Sets qualifying products to $0.00 for abandoned cart offers',
  enabled: true,

  validate(input: RunInput): boolean {
    // Check if cart has lines
    if (!input?.cart?.lines?.length) return false;

    // Check for abandoned checkout qualification attribute
    if (!hasCartAttribute(input.cart, ABANDONED_CHECKOUT_QUALIFIED_ATTRIBUTE, "true")) return false;

    // Check if configuration exists
    const configData = input?.shop?.abandonedCheckoutConfigJson?.jsonValue;
    if (!configData) return false;

    const configuration: AbandonedCartOfferConfig = configData;

    // Validate configuration structure
    if (!validateAbandonedCartOfferConfig(configuration)) return false;

    // Check if enabled
    if (!configuration.enabled) return false;

    // Check market-specific minimum cart value if configured
    if (configuration.marketsConfig && configuration.marketsConfig.length > 0) {
      const cartSubtotal = input.cart.lines.reduce((total: any, line: any) => {
        return total + (parseFloat(line.cost.subtotalAmount.amount) || 0);
      }, 0);
      const lowestMinValue = Math.min(...configuration.marketsConfig.map((market: any) => market.min_cart_value));

      if (lowestMinValue > 0 && cartSubtotal < lowestMinValue) return false;
    }

    // Check regex test if configured
    if (configuration.regexTest && configuration.regexTest.trim()) {
      if (!validateRegexPattern(configuration.regexTest)) return false;
      if (!testRegexPattern(input.cart.lines, configuration.regexTest)) return false;
    }

    // Check excluded products if configured
    if (configuration.excludedProducts && configuration.excludedProducts.trim()) {
      if (!validateRegexPattern(configuration.excludedProducts)) return false;
      if (testRegexPattern(input.cart.lines, configuration.excludedProducts)) return false;
    }

    return true;
  },

  execute(input: RunInput, context: OperationContext): CartOperation[] {
    try {
      const configuration: AbandonedCartOfferConfig = input.shop.abandonedCheckoutConfigJson!.jsonValue;
      const variantIds = configuration.variantIds?.filter((id: any): id is string => Boolean(id && id.trim()));

      const operations: Array<CartOperation> = [];
      let processedItems = 0;

      // Process each cart line
      for (const cartLine of input.cart.lines) {
        // Validate cart line
        if (!isValidCartLineForPricing(cartLine)) continue;

        // Process the cart line
        const result = processCartLine(cartLine, variantIds);

        // Create operation if transformation was applied
        if (result.status === '✅') {
          operations.push({
            update: {
              cartLineId: cartLine.id,
              price: {
                adjustment: {
                  fixedPricePerUnit: {
                    amount: "0.00",
                  }
                }
              }
            }
          });
          processedItems++;
        }
      }

      return operations;

    } catch (error) {
      return [];
    }
  }
};
