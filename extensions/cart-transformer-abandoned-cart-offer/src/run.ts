import type {
  RunInput,
  FunctionRunResult,
  CartOperation,
} from "../generated/api";

import type {
  AbandonedCartOfferConfig,
  CartLineProcessingResult,
  CartLine,
} from "./types";

const ABANDONED_CHECKOUT_QUALIFIED_ATTRIBUTE = "__ABANDONED_CHECKOUT_QUALIFIED";
const ABANDONED_CART_OFFER_ATTRIBUTE = "__ABANDONED_CART_OFFER";

/**
 * Empty operations result object to return when no transformations apply
 */
const NO_CHANGES: FunctionRunResult = {
  operations: [],
};

/**
 * Checks if a cart line contains a target product variant
 */
const isTargetProduct = (cartLine: CartLine, targetVariantId: string): boolean => {
  return cartLine.merchandise?.__typename === "ProductVariant" &&
    cartLine.merchandise.id === targetVariantId;
};

/**
 * Extracts variant ID from a cart line for display purposes
 */
const extractVariantId = (cartLine: CartLine): string => {
  if (cartLine.merchandise?.__typename === "ProductVariant" && cartLine.merchandise.id) {
    return cartLine.merchandise.id.substring(cartLine.merchandise.id.lastIndexOf('/') + 1);
  }
  return "UNKNOWN";
};

/**
 * Validates if a cart line has valid merchandise and cost information
 */
const isValidCartLine = (cartLine: CartLine): boolean => {
  return !!(cartLine.merchandise && cartLine.cost?.amountPerQuantity?.amount);
};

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
  const hasOfferAttribute = cartLine.attribute?.key === ABANDONED_CART_OFFER_ATTRIBUTE &&
    cartLine.attribute?.value === "true";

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
 * Logs the processing results for debugging
 */
const logCartLineResult = (lineNum: number, result: CartLineProcessingResult): void => {
  console.log(`Line ${lineNum}: ${result.variantId} - ${result.transformationType} - ${result.status === '✅' ? 'Applied' : 'Skipped'} - $${result.originalPrice.toFixed(2)} → $${result.adjustedPrice.toFixed(2)}`);
};

/**
 * Runs the function to apply abandoned cart offer pricing (set to $0)
 * Only operates when __ABANDONED_CHECKOUT_QUALIFIED attribute is present and true
 * @param input - The cart input with lines and their prices
 * @returns FunctionRunResult with transformation operations
 */
export function run(input: RunInput): FunctionRunResult {
  console.log(`Cart Transformer Abandoned Cart Offer - Starting`);

  // Check if cart has lines
  if (!input?.cart?.lines?.length) {
    console.log(`No cart lines found`);
    return NO_CHANGES;
  }

  // Check for abandoned checkout qualification attribute
  const abandonedCheckoutQualified = input.cart.attribute;

  if (!abandonedCheckoutQualified ||
    abandonedCheckoutQualified.key !== ABANDONED_CHECKOUT_QUALIFIED_ATTRIBUTE ||
    abandonedCheckoutQualified.value !== "true") {
    console.log(`Cart not qualified for abandoned checkout offer`);
    return NO_CHANGES;
  }

  // Parse configuration from shop metafield
  const configData = input?.shop?.abandonedCheckoutConfigJson?.jsonValue;

  if (!configData) {
    console.log(`No abandoned cart offer configuration found`);
    return NO_CHANGES;
  }

  const configuration: AbandonedCartOfferConfig = configData;

  // Check if offer is enabled
  if (!configuration.enabled) {
    console.log(`Abandoned cart offer disabled`);
    return NO_CHANGES;
  }

  // Validate variant IDs
  const variantIds = configuration.variantIds?.filter((id): id is string => Boolean(id && id.trim()));

  if (!variantIds || variantIds.length === 0) {
    console.log(`No valid variant IDs configured`);
    return NO_CHANGES;
  }

  // Check market-specific minimum cart value if configured
  if (configuration.marketsConfig && configuration.marketsConfig.length > 0) {
    // Calculate cart subtotal from line items since cart.cost is not available
    const cartSubtotal = input.cart.lines.reduce((total, line) => {
      return total + (parseFloat(line.cost.subtotalAmount.amount) || 0);
    }, 0);
    const lowestMinValue = Math.min(...configuration.marketsConfig.map(market => market.min_cart_value));

    if (lowestMinValue > 0 && cartSubtotal < lowestMinValue) {
      console.log(`Cart subtotal $${cartSubtotal.toFixed(2)} below minimum requirement $${lowestMinValue.toFixed(2)}`);
      return NO_CHANGES;
    }
  }

  // Check regex test if configured
  if (configuration.regexTest && configuration.regexTest.trim()) {
    try {
      const regex = new RegExp(configuration.regexTest);
      const hasMatchingProduct = input.cart.lines.some((line: CartLine) => {
        if (line.merchandise?.__typename === 'ProductVariant') {
          const productTitle = line.merchandise.product?.title || '';
          const variantTitle = line.merchandise.title || '';
          return regex.test(productTitle) || regex.test(variantTitle);
        }
        return false;
      });

      if (!hasMatchingProduct) {
        console.log(`No products match regex test: ${configuration.regexTest}`);
        return NO_CHANGES;
      }
    } catch (error) {
      console.error(`Invalid regex pattern: ${configuration.regexTest}`);
      return NO_CHANGES;
    }
  }

  // Check excluded products if configured
  if (configuration.excludedProducts && configuration.excludedProducts.trim()) {
    try {
      const excludeRegex = new RegExp(configuration.excludedProducts);
      const hasExcludedProduct = input.cart.lines.some((line: CartLine) => {
        if (line.merchandise?.__typename === 'ProductVariant') {
          const productTitle = line.merchandise.product?.title || '';
          const variantTitle = line.merchandise.title || '';
          return excludeRegex.test(productTitle) || excludeRegex.test(variantTitle);
        }
        return false;
      });

      if (hasExcludedProduct) {
        console.log(`Cart contains excluded products matching: ${configuration.excludedProducts}`);
        return NO_CHANGES;
      }
    } catch (error) {
      console.error(`Invalid excluded products regex: ${configuration.excludedProducts}`);
    }
  }

  console.log(`Processing abandoned cart offer - Variants: ${variantIds.join(', ')}`);

  const operations: Array<CartOperation> = [];
  let successCount = 0;
  let totalSavings = 0;

  // Process each cart line
  for (let i = 0; i < input.cart.lines.length; i++) {
    try {
      const cartLine = input.cart.lines[i];

      // Validate cart line
      if (!isValidCartLine(cartLine)) {
        console.log(`Line ${i + 1}: Invalid cart line - skipping`);
        continue;
      }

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
        successCount++;
        totalSavings += result.originalPrice * result.quantity;
      }

      logCartLineResult(i + 1, result);

    } catch (error) {
      console.error(`Error processing cart line ${i + 1}:`, error);
    }
  }

  // Log summary
  console.log(`Summary: ${successCount} items made free`);
  console.log(`Total savings: $${totalSavings.toFixed(2)}`);

  if (configuration.discountCode) {
    console.log(`Associated discount code: ${configuration.discountCode}`);
  }

  // Return result
  if (operations.length === 0) {
    console.log(`No transformations applied`);
    return NO_CHANGES;
  }

  console.log(`Returning ${operations.length} transformation operations`);
  return {
    operations,
  };
}