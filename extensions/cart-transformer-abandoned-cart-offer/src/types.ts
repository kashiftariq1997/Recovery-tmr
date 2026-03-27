/**
 * Type definitions for the Cart Transformer Abandoned Cart Offer Extension
 *
 * This extension handles abandoned cart offer pricing:
 * - Checks for the __ABANDONED_CHECKOUT_QUALIFIED attribute on the cart
 * - Identifies specific offer products by variant IDs from configuration
 * - Sets the price to 0 for qualifying products when the attribute is present
 * - Validates cart value against market-specific minimum requirements
 *
 * Configuration is passed via shop metafield containing:
 * - enabled: Whether the offer is enabled
 * - variantIds: Array of variant IDs that qualify for the free offer
 * - discountCode: Associated discount code for tracking
 * - regexTest: Optional regex to test product titles for eligibility
 * - excludedProducts: Optional regex to exclude certain products
 * - marketsConfig: Market-specific minimum cart value requirements
 * - metaobjectHandle: Handle of the metaobject containing configuration
 *
 * Price calculation: Set qualifying products to $0.00
 */

import type { RunInput } from "../generated/api";

/**
 * Configuration type for abandoned cart offer from shop metafield
 */
export interface AbandonedCartOfferConfig {
  enabled: boolean;
  variantIds: string[];
  discountCode: string;
  regexTest?: string;
  excludedProducts?: string;
  marketsConfig?: Array<{
    iso: string;
    min_cart_value: number;
  }>;
  metaobjectHandle: string;
  lastUpdated: string;
  metaobjectId: string;
}

/**
 * Type for transformation operations applied to cart lines
 */
export type TransformationType = 'ABANDONED_CART_OFFER' | 'NONE';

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
