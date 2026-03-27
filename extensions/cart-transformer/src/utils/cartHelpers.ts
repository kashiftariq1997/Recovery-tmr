/**
 * Shared cart manipulation utilities for cart transformer operations
 */

import type { CartLine } from '../types';

/**
 * Checks if a cart line contains a target product variant
 */
export const isTargetProduct = (cartLine: CartLine, targetVariantId: string): boolean => {
  return cartLine.merchandise?.__typename === "ProductVariant" &&
    cartLine.merchandise.id === targetVariantId;
};

/**
 * Checks if a cart line has the protection exempt tag
 */
export const hasProtectionExemptTag = (cartLine: CartLine): boolean => {
  if (cartLine.merchandise?.__typename === "ProductVariant" && cartLine.merchandise.product?.hasTags) {
    return cartLine.merchandise.product.hasTags.some((tagObj: any) =>
      tagObj.tag === "tmr-app-protection-exempt" && tagObj.hasTag
    );
  }
  return false;
};

/**
 * Extracts variant ID from a cart line for display purposes
 */
export const extractVariantId = (cartLine: CartLine): string => {
  if (cartLine.merchandise?.__typename === "ProductVariant" && cartLine.merchandise.id) {
    return cartLine.merchandise.id.substring(cartLine.merchandise.id.lastIndexOf('/') + 1);
  }
  return "UNKNOWN";
};

/**
 * Validates if a cart line has valid merchandise and cost information
 */
export const isValidCartLine = (cartLine: CartLine): boolean => {
  return !!(cartLine.merchandise && cartLine.cost?.subtotalAmount?.amount);
};

/**
 * Validates if a cart line has valid merchandise and amount per quantity for pricing
 */
export const isValidCartLineForPricing = (cartLine: CartLine): boolean => {
  return !!(cartLine.merchandise && cartLine.cost?.amountPerQuantity?.amount);
};

/**
 * Calculates the total cart value excluding specific products and exempt items
 */
export const calculateCartValueExcluding = (
  cartLines: CartLine[],
  excludeVariantIds: string[] = [],
  excludeExemptItems: boolean = true
): number => {
  return cartLines.reduce((sum, line) => {
    // Skip excluded variant IDs
    if (excludeVariantIds.some(variantId => isTargetProduct(line, variantId))) {
      return sum;
    }

    // Skip items with protection exempt tag if requested
    if (excludeExemptItems && hasProtectionExemptTag(line)) {
      return sum;
    }

    const lineTotal = parseFloat(line.cost?.subtotalAmount?.amount || '0');
    return sum + lineTotal;
  }, 0);
};

/**
 * Checks if package protection product is present in the cart
 */
export const hasProductInCart = (cartLines: CartLine[], targetVariantId?: string): boolean => {
  return !!targetVariantId && cartLines.some(line => isTargetProduct(line, targetVariantId));
};

/**
 * Gets all cart lines that match target variant IDs
 */
export const getMatchingCartLines = (cartLines: CartLine[], targetVariantIds: string[]): CartLine[] => {
  return cartLines.filter(line =>
    line.merchandise?.__typename === "ProductVariant" &&
    targetVariantIds.includes(line.merchandise.id)
  );
};

/**
 * Checks if a cart line has a specific attribute
 */
export const hasCartLineAttribute = (cartLine: CartLine, attributeKey: string, attributeValue?: string): boolean => {
  if (!cartLine.attribute || cartLine.attribute.key !== attributeKey) {
    return false;
  }

  if (attributeValue !== undefined) {
    return cartLine.attribute.value === attributeValue;
  }

  return true;
};

/**
 * Checks if the cart has a specific attribute
 */
export const hasCartAttribute = (cart: any, attributeKey: string, attributeValue?: string): boolean => {
  if (!cart.attribute || cart.attribute.key !== attributeKey) {
    return false;
  }

  if (attributeValue !== undefined) {
    return cart.attribute.value === attributeValue;
  }

  return true;
};
