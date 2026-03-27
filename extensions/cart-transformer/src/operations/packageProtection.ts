/**
 * Package Protection cart transformer operation
 *
 * Applies dynamic pricing to package protection products based on cart value percentage.
 * Only operates when implementation type is 'plus'.
 * Excludes items with 'tmr-app-protection-exempt' tag from protection calculations.
 */

import type {
  CartTransformOperation,
  RunInput,
  OperationContext,
  PackageProtectionConfig,
  CartLineProcessingResult,
  CartLine
} from '../types';
import type { CartOperation } from '../../generated/api';
import {
  isTargetProduct,
  hasProtectionExemptTag,
  extractVariantId,
  isValidCartLine,
  calculateCartValueExcluding,
  hasProductInCart
} from '../utils';
import { validatePackageProtectionConfig, validatePercentage } from '../utils';

/**
 * Calculates dynamic price for package protection based on cart value percentage
 */
const calculateDynamicPrice = (cartLines: CartLine[], targetVariantId: string, percentage: number = 0): number => {
  const totalCartValue = calculateCartValueExcluding(cartLines, [targetVariantId], true);
  return (totalCartValue * percentage) / 100;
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
      transformationType: 'PACKAGE_PROTECTION',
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
 * Package Protection Operation
 */
export const packageProtectionOperation: CartTransformOperation = {
  name: 'package-protection',
  description: 'Dynamic pricing for package protection based on cart value percentage',
  enabled: true,

  validate(input: RunInput): boolean {
    // Check if configuration exists
    const configData = input?.shop?.packageProtectionConfigJson?.jsonValue;
    if (!configData) return false;

    const configuration: PackageProtectionConfig = configData;

    // Validate configuration structure
    if (!validatePackageProtectionConfig(configuration)) return false;

    // Check if enabled
    if (!configuration.enabled) return false;

    // Check implementation type
    if (configuration.implementationType !== 'plus') return false;

    // Validate percentage
    if (!validatePercentage(configuration.protectionPercentage)) return false;

    // Check if protection product is in cart
    if (!hasProductInCart(input.cart.lines, configuration.variantId)) return false;

    return true;
  },

  execute(input: RunInput, context: OperationContext): CartOperation[] {
    try {
      const configuration: PackageProtectionConfig = input.shop.packageProtectionConfigJson!.jsonValue;
      const targetVariantId = configuration.variantId;
      const protectionPercentage = configuration.protectionPercentage || 0;

      const operations: Array<CartOperation> = [];
      let processedItems = 0;

      // Process each cart line - only transform package protection items
      for (const cartLine of input.cart.lines) {
        // Skip non-package protection items
        if (!isTargetProduct(cartLine, targetVariantId)) continue;

        // Validate cart line
        if (!isValidCartLine(cartLine)) continue;

        // Process the package protection item
        const result = processCartLine(
          cartLine,
          targetVariantId,
          input.cart.lines,
          protectionPercentage
        );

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
          processedItems++;
        }
      }

      return operations;

    } catch (error) {
      return [];
    }
  }
};
