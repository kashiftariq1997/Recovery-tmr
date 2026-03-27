/**
 * Types for Shopify Bulk Product Export data
 * These types are used for processing data from Shopify bulk operations
 */

import { GID } from "~/types/Utils";
import { renderShopifyId } from "~/utils";

/**
 * Relationship between our types and the existing ExportBulkOperationProduct
 *
 * The ShopifyBulkExportResult union type is meant to handle the raw output from Shopify bulk operations,
 * which includes three different types of entities: products, variants, and metafields.
 *
 * The ExportBulkOperationProduct interface (in procedures/Types.ts) is a flattened version used
 * when processing export data into a consistent format for Excel exports.
 *
 * When working with bulk operation results:
 * 1. Use these types to validate and type the raw JSON data from Shopify
 * 2. When needed, convert to ExportBulkOperationProduct for consistent data processing
 */

export interface ShopifyProductBulkExportResult {
  id: GID;
  title: string;
  handle: string;
  description: string;
  descriptionHtml: string;
  productType: string;
  vendor: string;
  tags: string[];
  status: 'ACTIVE' | 'ARCHIVED' | 'DRAFT';
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  availableForSale: boolean;
  totalInventory: number;
  trackingSupported: boolean;
  requiresSellingPlan: boolean;
  isGiftCard: boolean;
  legacyResourceId: string;
  onlineStoreUrl?: string;
  onlineStorePreviewUrl?: string;
  featuredImage?: {
    id: GID;
    url: string;
    altText?: string;
    width?: number;
    height?: number;
  };
  seo?: {
    title?: string;
    description?: string;
  };
  options: Array<{
    id: GID;
    name: string;
    position: number;
    values: string[];
  }>;
  __typename: 'Product';
}

export interface ShopifyProductVariantBulkExportResult {
  id: GID;
  title: string;
  sku?: string;
  barcode?: string;
  position: number;
  price: string;
  compareAtPrice?: string;
  weight?: number;
  weightUnit: 'GRAMS' | 'KILOGRAMS' | 'OUNCES' | 'POUNDS';
  availableForSale: boolean;
  inventoryQuantity: number;
  inventoryManagement: 'SHOPIFY' | 'NOT_MANAGED' | 'FULFILLMENT_SERVICE';
  inventoryPolicy: 'DENY' | 'CONTINUE';
  requiresShipping: boolean;
  taxable: boolean;
  taxCode?: string;
  createdAt: string;
  updatedAt: string;
  legacyResourceId: string;
  inventoryItem: {
    id: GID;
    legacyResourceId: string;
    sku?: string;
    tracked: boolean;
    requiresShipping: boolean;
    countryCodeOfOrigin?: string;
    provinceCodeOfOrigin?: string;
    harmonizedSystemCode?: string;
    countryHarmonizedSystemCodes: Array<{
      countryCode: string;
      harmonizedSystemCode: string;
    }>;
  };
  selectedOptions: Array<{
    name: string;
    value: string;
  }>;
  image?: {
    id: GID;
    url: string;
    altText?: string;
    width?: number;
    height?: number;
  };
  __parentId: GID;
  __typename: 'ProductVariant';
}

export interface ShopifyMetafieldBulkExportResult {
  id: GID;
  namespace: string;
  key: string;
  value: string;
  type: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  legacyResourceId: string;
  __parentId: GID;
  __typename: 'Metafield';
}

/**
 * Union type for all possible bulk export results
 */
export type ShopifyBulkExportResult =
  | ShopifyProductBulkExportResult
  | ShopifyProductVariantBulkExportResult
  | ShopifyMetafieldBulkExportResult;

/**
 * Type guards for identifying bulk export result types
 */
export function isProductBulkResult(result: ShopifyBulkExportResult): result is ShopifyProductBulkExportResult {
  return result.__typename === 'Product';
}

export function isProductVariantBulkResult(result: ShopifyBulkExportResult): result is ShopifyProductVariantBulkExportResult {
  return result.__typename === 'ProductVariant';
}

export function isMetafieldBulkResult(result: ShopifyBulkExportResult): result is ShopifyMetafieldBulkExportResult {
  return result.__typename === 'Metafield';
}

/**
 * Processed product data structure for export operations
 */
export interface ProcessedProductExport {
  productId: string;
  productTitle: string;
  productHandle: string;
  productDescription: string;
  productType: string;
  vendor: string;
  tags: string[];
  status: string;
  variants: ProcessedVariantExport[];
  metafields: ProcessedMetafieldExport[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ProcessedVariantExport {
  variantId: string;
  variantTitle: string;
  sku: string | null;
  barcode: string | null;
  price: string;
  compareAtPrice: string | null;
  weight: number | null;
  weightUnit: string;
  inventoryQuantity: number;
  inventoryManagement: string;
  selectedOptions: Array<{
    name: string;
    value: string;
  }>;
}

export interface ProcessedMetafieldExport {
  metafieldId: string;
  namespace: string;
  key: string;
  value: string;
  type: string;
  description: string | null;
}

/**
 * Helper function to extract product ID from variant or metafield
 */
export function extractProductId(result: ShopifyBulkExportResult): string {
  if (isProductBulkResult(result)) {
    return renderShopifyId(result.id).id;
  } else if (isProductVariantBulkResult(result) || isMetafieldBulkResult(result)) {
    return renderShopifyId(result.__parentId).id;
  }
  throw new Error(`Cannot extract product ID from result type: ${(result as any).__typename}`);
}

/**
 * Helper function to group bulk results by product
 */
export function groupResultsByProduct(results: ShopifyBulkExportResult[]): Map<string, {
  product: ShopifyProductBulkExportResult;
  variants: ShopifyProductVariantBulkExportResult[];
  metafields: ShopifyMetafieldBulkExportResult[];
}> {
  const grouped = new Map();

  for (const result of results) {
    const productId = extractProductId(result);

    if (!grouped.has(productId)) {
      grouped.set(productId, {
        product: null,
        variants: [],
        metafields: []
      });
    }

    const group = grouped.get(productId);

    if (isProductBulkResult(result)) {
      group.product = result;
    } else if (isProductVariantBulkResult(result)) {
      group.variants.push(result);
    } else if (isMetafieldBulkResult(result)) {
      group.metafields.push(result);
    }
  }

  return grouped;
}
