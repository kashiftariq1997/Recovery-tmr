import type {
  RunInput,
  FunctionRunResult,
  CartOperation,
} from "../generated/api";

import type {
  PackageProtectionConfig,
  CartLineProcessingResult,
  CartLine,
} from "./types";

/**
 * Empty operations result object to return when no transformations apply
 */
const NO_CHANGES: FunctionRunResult = {
  operations: [],
};

/**
 * Checks if package protection product is present in the cart
 */
const hasShippingProtectionInCart = (cartLines: CartLine[], targetVariantId?: string): boolean => {
  return !!targetVariantId && cartLines.some(line => isTargetProduct(line, targetVariantId));
};

/**
 * Calculates the total cart value excluding package protection products and exempt items
 * Uses the subtotalAmount to get the actual price before discounts are applied
 */
const calculateCartValueExcludingProtection = (cartLines: CartLine[], targetVariantId: string): number => {
  return cartLines.reduce((sum, line) => {
    if (isTargetProduct(line, targetVariantId)) {
      return sum; // Skip the protection product itself
    }
    if (hasProtectionExemptTag(line)) {
      return sum; // Skip items with protection exempt tag
    }
    const lineTotal = parseFloat(line.cost?.subtotalAmount?.amount || '0');
    return sum + lineTotal;
  }, 0);
};

/**
 * Calculates dynamic price for package protection based on cart value percentage
 */
const calculateDynamicPrice = (cartLines: CartLine[], targetVariantId: string, percentage: number = 0): number => {
  const totalCartValue = calculateCartValueExcludingProtection(cartLines, targetVariantId);
  return (totalCartValue * percentage) / 100;
};

/**
 * Checks if a cart line contains the target product variant
 */
const isTargetProduct = (cartLine: CartLine, targetVariantId: string): boolean => {
  return cartLine.merchandise?.__typename === "ProductVariant" &&
    cartLine.merchandise.id === targetVariantId;
};

/**
 * Checks if a cart line has the protection exempt tag
 */
const hasProtectionExemptTag = (cartLine: CartLine): boolean => {
  if (cartLine.merchandise?.__typename === "ProductVariant" && cartLine.merchandise.product?.hasTags) {
    return cartLine.merchandise.product.hasTags.some(tagObj =>
      tagObj.tag === "tmr-app-protection-exempt" && tagObj.hasTag
    );
  }
  return false;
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
  return !!(cartLine.merchandise && cartLine.cost?.subtotalAmount?.amount);
};

/**
 * Processes a single cart line and determines if it needs package protection pricing
 */
const processCartLine = (
  cartLine: CartLine,
  targetVariantId: string | undefined,
  allCartLines: CartLine[],
  protectionPercentage: number = 0
): CartLineProcessingResult => {
  const subtotalAmount = parseFloat(cartLine.cost!.subtotalAmount!.amount);
  const originalPrice = subtotalAmount / cartLine.quantity;
  const quantity = cartLine.quantity;
  const variantId = extractVariantId(cartLine);

  // Check if this is the target product for dynamic pricing
  if (targetVariantId && isTargetProduct(cartLine, targetVariantId)) {
    const adjustedPrice = calculateDynamicPrice(allCartLines, targetVariantId, protectionPercentage);
    const adjustment = adjustedPrice - originalPrice;

    return {
      status: '✅',
      adjustedPrice,
      adjustment,
      transformationType: 'SHIPPING_PROTECTION',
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
 * @param lineNum - Line number for display
 * @param result - Processing result
 */
const logCartLineResult = (lineNum: number, result: CartLineProcessingResult): void => {
  console.log(`Line ${lineNum}: ${result.variantId} - ${result.transformationType} - ${result.status === '✅' ? 'Applied' : 'Skipped'} - $${result.originalPrice.toFixed(2)} → $${result.adjustedPrice.toFixed(2)}`);
};

/**
 * Runs the function to apply package protection pricing based on cart value percentage
 * Only operates when implementation type is 'plus'
 * Excludes items with 'tmr-app-protection-exempt' tag from protection calculations
 * @param input - The cart input with lines and their prices
 * @returns FunctionRunResult with transformation operations
 */
export function run(input: RunInput): FunctionRunResult {
  console.log(`Cart Transformer Package Protection - Starting`);

  // Parse configuration from shop metafield
  const packageProtectionConfigData = input?.shop?.packageProtectionConfigJson?.jsonValue;

  if (!packageProtectionConfigData) {
    console.log(`No package protection configuration found`);
    return NO_CHANGES;
  }

  const configuration: PackageProtectionConfig = packageProtectionConfigData;

  // Check if package protection is enabled
  if (!configuration.enabled) {
    console.log(`Package protection disabled`);
    return NO_CHANGES;
  }

  // Check if implementation type is 'plus' - this function only works for plus implementation
  if (configuration.implementationType !== 'plus') {
    console.log(`Implementation type '${configuration.implementationType}' not supported - function only works with 'plus' type`);
    return NO_CHANGES;
  }

  // Get configuration values
  const targetVariantId = configuration.variantId;
  const protectionPercentage = configuration.protectionPercentage || 0;

  // Validate configuration
  if (!targetVariantId) {
    console.log(`No target variant ID configured`);
    return NO_CHANGES;
  }

  if (protectionPercentage < 0 || protectionPercentage > 100) {
    console.log(`Invalid protection percentage: ${protectionPercentage}% (must be 0-100)`);
    return NO_CHANGES;
  }

  // Check if package protection is in the cart
  const hasShippingProtection = hasShippingProtectionInCart(input.cart.lines, targetVariantId);

  if (!hasShippingProtection) {
    console.log(`No package protection product found in cart (variant: ${targetVariantId})`);
    return NO_CHANGES;
  }

  console.log(`Processing package protection - Variant: ${targetVariantId}, Percentage: ${protectionPercentage}%`);

  // Count exempt items for logging
  const exemptItemsCount = input.cart.lines.filter(line => hasProtectionExemptTag(line)).length;
  if (exemptItemsCount > 0) {
    console.log(`Found ${exemptItemsCount} items with tmr-app-protection-exempt tag - excluding from protection calculations`);
  }

  const operations: Array<CartOperation> = [];
  let successCount = 0;
  let totalOriginalValue = 0;
  let totalAdjustedValue = 0;

  // Process each cart line - only transform package protection items
  for (let i = 0; i < input.cart.lines.length; i++) {
    try {
      const cartLine = input.cart.lines[i];

      // Skip non-package protection items
      if (!isTargetProduct(cartLine, targetVariantId)) {
        continue;
      }

      // Validate cart line
      if (!isValidCartLine(cartLine)) {
        console.log(`Line ${i + 1}: Invalid cart line - skipping`);
        continue;
      }

      // Process the package protection item
      const result = processCartLine(
        cartLine,
        targetVariantId,
        input.cart.lines,
        protectionPercentage
      );

      // Calculate totals
      const originalLineTotal = result.originalPrice * result.quantity;
      const adjustedLineTotal = result.adjustedPrice * result.quantity;

      totalOriginalValue += originalLineTotal;
      totalAdjustedValue += adjustedLineTotal;

      // Create operation if transformation was applied
      if (result.status === '✅') {
        operations.push({
          update: {
            cartLineId: cartLine.id,
            price: {
              adjustment: {
                fixedPricePerUnit: {
                  amount: result.adjustedPrice.toFixed(2),
                }
              }
            }
          }
        });
        successCount++;
      }

      logCartLineResult(i + 1, result);

    } catch (error) {
      console.error(`Error processing cart line ${i + 1}:`, error);
    }
  }

  // Calculate summary values
  const cartValueExcludingProtection = calculateCartValueExcludingProtection(input.cart.lines, targetVariantId);
  const calculatedProtectionPrice = calculateDynamicPrice(input.cart.lines, targetVariantId, protectionPercentage);

  // Log summary
  console.log(`Summary: ${successCount} protection items processed`);
  console.log(`Cart value (excl. protection & exempt items): $${cartValueExcludingProtection.toFixed(2)}`);
  console.log(`Calculated protection price: $${calculatedProtectionPrice.toFixed(2)} (${protectionPercentage}% of cart)`);

  if (totalOriginalValue > 0) {
    const priceChange = totalAdjustedValue - totalOriginalValue;
    console.log(`Protection price change: $${totalOriginalValue.toFixed(2)} → $${totalAdjustedValue.toFixed(2)} (${priceChange >= 0 ? '+' : ''}$${priceChange.toFixed(2)})`);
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