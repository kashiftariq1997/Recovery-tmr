/**
 * Type definitions for Abandoned Cart Offer cart transformer operation
 */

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
