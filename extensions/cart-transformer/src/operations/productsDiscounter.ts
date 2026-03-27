/**
 * Products Discounter cart transformer operation
 *
 * Sets the configured product variant price to a fixed discounted price
 * when the cart total (excluding the discounted product) exceeds a minimum threshold.
 */

import type { CartOperation } from '../../generated/api';
import type {
  CartLine,
  CartTransformOperation,
  OperationContext,
  ProductsDiscounterConfig,
  RunInput
} from '../types';
import { calculateCartValueExcluding, validateProductsDiscounterConfig } from '../utils';

/**
 * Products Discounter Operation
 */
export const productsDiscounterOperation: CartTransformOperation = {
  name: 'products-discounter',
  description: 'Sets a configured product price to a fixed discounted price when cart total exceeds threshold',
  enabled: true,

  validate(input: RunInput): boolean {
    if (!input?.cart?.lines?.length) return false;

    const configData = input?.shop?.productsDiscounterConfigJson?.jsonValue;
    if (!configData) return false;

    const configuration: ProductsDiscounterConfig = configData;

    if (!validateProductsDiscounterConfig(configuration)) return false;

    if (!configuration.enabled) return false;

    const targetVariantId = configuration.variantId;
    const hasTargetInCart = input.cart.lines.some(
      (line: CartLine) =>
        line.merchandise?.__typename === "ProductVariant" &&
        line.merchandise.id === targetVariantId
    );

    if (!hasTargetInCart) return false;

    const cartTotal = calculateCartValueExcluding(
      input.cart.lines,
      [targetVariantId],
      false
    );

    if (cartTotal < configuration.minCartTotal) return false;

    return true;
  },

  execute(input: RunInput, context: OperationContext): CartOperation[] {
    try {
      const configuration: ProductsDiscounterConfig = input.shop.productsDiscounterConfigJson!.jsonValue;
      const targetVariantId = configuration.variantId;

      const operations: CartOperation[] = [];

      for (const cartLine of input.cart.lines) {
        if (
          cartLine.merchandise?.__typename === "ProductVariant" &&
          cartLine.merchandise.id === targetVariantId
        ) {
          operations.push({
            update: {
              cartLineId: cartLine.id,
              price: {
                adjustment: {
                  fixedPricePerUnit: {
                    amount: configuration.discountedPrice.toFixed(2),
                  },
                },
              },
            },
          });
        }
      }

      return operations;
    } catch (error) {
      return [];
    }
  }
};
