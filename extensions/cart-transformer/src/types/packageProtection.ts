/**
 * Type definitions for Package Protection cart transformer operation
 */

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
