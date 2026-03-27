/**
 * Type definitions for price management one-time operations
 */

// Variant filter criteria for selecting products/variants
export interface VariantFilters {
  includeTags?: string[];
  excludeTags?: string[];
  productIds?: string[];
  priceRange?: { min?: number; max?: number };
  search?: string;
  hasComparePrice?: boolean;
  hasInventory?: boolean;
}

// Price operation definition
export interface PriceOperation {
  action: "INCREASE" | "DECREASE" | "SET";
  changeType: "AMOUNT" | "PERCENTAGE";
  value: number;
  roundTo?: number; // Round to nearest (e.g., 0.99, 0.95)
}

// Preview of price changes before applying

// Result of a price operation
export interface OperationResult {
  batchId: string;
  total: number;
  successful: number;
  failed: number;
  errors: OperationError[];
}

// Individual operation error
export interface OperationError {
  variantId: string;
  productTitle?: string;
  variantTitle?: string;
  message: string;
}

// Price update filters for execution
export interface PriceUpdateFilters {
  // Filter criteria
  collections?: string[];
  productTypes?: string[];
  vendors?: string[];
  tags?: string[];
  tagsMode?: 'include' | 'exclude';  // Whether to include or exclude products with these tags
  minPrice?: number;
  maxPrice?: number;
  priceRange?: { min: number; max: number };
  maxVariants?: number;

  // Update parameters
  action: PriceUpdateAction;
  updateType?: 'percentage' | 'fixed' | 'markup';
  value: number;
  updateValue?: number;
  roundTo?: number;
  updateCompareAt?: boolean;
}

// Price update action types
export type PriceUpdateAction =
  | "INCREASE_PERCENTAGE"
  | "DECREASE_PERCENTAGE"
  | "INCREASE_FIXED"
  | "DECREASE_FIXED"
  | "SET_FIXED"
  | "ROUND_UP"
  | "ROUND_DOWN"
  | "SET_COMPARE_AT_FIXED"
  | "INCREASE_COMPARE_AT_PERCENTAGE"
  | "DECREASE_COMPARE_AT_PERCENTAGE"
  | "INCREASE_COMPARE_AT_FIXED"
  | "DECREASE_COMPARE_AT_FIXED";

// Price update result
export interface PriceUpdateResult {
  success: boolean;
  operationId?: string;
  totalUpdated?: number;
  message: string;
}

// Statistics for the price management dashboard
export interface PriceManagementStats {
  totalVariants: number;
  totalProducts: number;
  lastSyncAt?: Date;
  lastOperationAt?: Date;
  averagePrice?: number;
  priceRange?: {
    min: number;
    max: number;
  };
}

// Price management operation record
export interface PriceManagementOperation {
  id: string;
  operationId: string;
  batchId?: string | null;
  variantId: string;
  productId: string;
  shop: string;
  operationType: string;
  operationAction?: string | null;
  previousPrice: string | number; // Decimal type from Prisma
  newPrice: string | number; // Decimal type from Prisma
  previousCompareAtPrice?: string | number | null;
  newCompareAtPrice?: string | number | null;
  status: string;
  batchTotal?: number | null;
  batchProcessed?: number | null;
  executedAt: Date;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  priceChange?: number;
  changePercentage?: number;
  productTitle?: string;
  variantTitle?: string;
  productTags?: string;
}

// Variant tracking data
export interface PriceManagementVariant {
  id: string;
  shop: string;
  variantId: string;
  productId: string;
  variantTitle?: string;
  productTitle: string;
  productHandle: string;
  currentPrice: number;
  originalPrice?: number;
  compareAtPrice?: number;
  cost?: number;
  sku?: string;
  barcode?: string;
  inventoryQuantity?: number;
  productTags: string[];
  lastSyncedAt: Date;
  operations?: PriceManagementOperation[];
}

// Sync operation options
export interface SyncOptions {
  resourceTypes?: string[];
  markAsOutdated?: boolean;
  includeComparePrice?: boolean;
  includeCost?: boolean;
  includeInventory?: boolean;
}

// Operation history filters
export interface HistoryFilters {
  batchId?: string;
  operationType?: string;
  status?: string;
  search?: string;
  dateFrom?: Date;
  dateTo?: Date;
  limit?: number;
  offset?: number;
}

// Rollback operation input
export interface RollbackInput {
  batchId: string;
  reason?: string;
}

// Rollback result
export interface RollbackResult {
  batchId: string;
  rolledBackCount: number;
  failedCount: number;
  errors: OperationError[];
}

// Dashboard data for price operations page
export interface PriceDashboardData {
  stats: PriceManagementStats;
  recentOperations: PriceManagementOperation[];
  runningOperations: PriceManagementOperation[];
}

// Variant list filters for management page
export interface VariantListFilters {
  search?: string;
  tags?: string[];
  priceRange?: { min?: number; max?: number };
  hasComparePrice?: boolean;
  hasInventory?: boolean;
  sortBy?: "price" | "title" | "sku" | "lastSynced";
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}

// Bulk operation status
export interface BulkOperationStatus {
  operationId: string;
  batchId: string;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
  progress: number;
  message?: string;
}

// Export format for operation history
export interface OperationExport {
  batchId: string;
  operationType: string;
  operationAction?: string;
  variantId: string;
  productTitle: string;
  variantTitle?: string;
  previousPrice: number;
  newPrice: number;
  change: number;
  changePercentage: number;
  status: string;
  executedAt: string;
  completedAt?: string;
}