/**
 * Type definitions for Products Discounter cart transformer operation
 */

/**
 * Configuration type for products discounter from shop metafield
 */
export interface ProductsDiscounterConfig {
  enabled: boolean;
  variantId: string;
  minCartTotal: number;
  discountedPrice: number;
  originalPrice: number;
  metaobjectHandle: string;
  metaobjectId: string;
  lastUpdated: string;
}
