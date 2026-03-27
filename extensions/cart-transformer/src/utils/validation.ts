/**
 * Validation utilities for cart transformer operations
 */

import type { AbandonedCartOfferConfig, PackageProtectionConfig, ProductsDiscounterConfig } from '../types';

/**
 * Validates package protection configuration
 */
export const validatePackageProtectionConfig = (config: PackageProtectionConfig): boolean => {
  return !!(
    config &&
    typeof config.enabled === 'boolean' &&
    config.variantId &&
    typeof config.protectionPercentage === 'number' &&
    config.protectionPercentage >= 0 &&
    config.protectionPercentage <= 100 &&
    config.implementationType &&
    ['plus', 'standard'].includes(config.implementationType)
  );
};

/**
 * Validates abandoned cart offer configuration
 */
export const validateAbandonedCartOfferConfig = (config: AbandonedCartOfferConfig): boolean => {
  return !!(
    config &&
    typeof config.enabled === 'boolean' &&
    Array.isArray(config.variantIds) &&
    config.variantIds.length > 0 &&
    config.variantIds.every(id => typeof id === 'string' && id.trim().length > 0)
  );
};

/**
 * Validates a percentage value (0-100)
 */
export const validatePercentage = (value: number): boolean => {
  return typeof value === 'number' && value >= 0 && value <= 100;
};

/**
 * Validates a variant ID format
 */
export const validateVariantId = (variantId: string): boolean => {
  return typeof variantId === 'string' && variantId.trim().length > 0;
};

/**
 * Validates an array of variant IDs
 */
export const validateVariantIds = (variantIds: string[]): boolean => {
  return Array.isArray(variantIds) &&
    variantIds.length > 0 &&
    variantIds.every((id: any) => validateVariantId(id));
};

/**
 * Validates products discounter configuration
 */
export const validateProductsDiscounterConfig = (config: ProductsDiscounterConfig): boolean => {
  return !!(
    config &&
    typeof config.enabled === 'boolean' &&
    config.variantId &&
    typeof config.variantId === 'string' &&
    config.variantId.trim().length > 0 &&
    typeof config.minCartTotal === 'number' &&
    config.minCartTotal > 0 &&
    typeof config.discountedPrice === 'number' &&
    config.discountedPrice > 0
  );
};

/**
 * Validates a regex pattern
 */
export const validateRegexPattern = (pattern: string): boolean => {
  if (!pattern || typeof pattern !== 'string') {
    return false;
  }

  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
};
