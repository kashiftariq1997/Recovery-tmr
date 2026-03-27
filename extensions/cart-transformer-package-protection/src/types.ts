/**
 * Type definitions for the Cart Transformer Package Protection Extension
 *
 * This extension handles package protection pricing:
 * - Only operates when implementation type is 'plus'
 * - Identifies a specific package protection product by variant ID
 * - Applies dynamic pricing to that product based on cart value percentage
 * - Leaves all other products unchanged
 *
 * Configuration is passed via shop.packageProtectionConfigJson.jsonValue containing:
 * - enabled: Whether protection is enabled
 * - implementationType: Must be 'plus' for this function to operate
 * - variantId: Target variant ID for package protection pricing
 * - protectionPercentage: Percentage (0-100) of cart value to use for protection pricing
 * - metaobjectHandle: Handle of the metaobject containing configuration
 *
 * Price calculation: (Cart Value - Protection Items) × (Percentage / 100)
 */

import type { RunInput } from "../generated/api";

/**
 * Configuration type for package protection from shop metafield
 */
export interface PackageProtectionConfig {
  enabled: boolean;
  implementationType: 'plus' | 'standard';
  productId: string;
  variantId: string;
  protectionPercentage: number;
  excludedMarkets: string[];
  standardConfig?: any;
  metaobjectHandle: string;
  lastUpdated: string;
  metaobjectId: string;
}

/**
 * Type for transformation operations applied to cart lines
 */
export type TransformationType = 'SHIPPING_PROTECTION' | 'NONE';

/**
 * Interface for cart line processing result
 */
export interface CartLineProcessingResult {
  status: '✅' | '❌';
  adjustedPrice: number;
  adjustment: number;
  transformationType: TransformationType;
  originalPrice: number;
  quantity: number;
  variantId: string;
}

/**
 * Type alias for cart lines from the RunInput
 */
export type CartLine = RunInput['cart']['lines'][0];
