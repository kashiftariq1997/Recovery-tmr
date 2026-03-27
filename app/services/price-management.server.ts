/**
 * Service for managing product price operations
 */

import type { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import { GraphQL } from "../utils.server";
import adminOperationsService from "./admin-operations.server";
import { AdminOperationType } from "../types/Utils";
import { AdminOperationStatus } from "@prisma/client";
import db from "../db.server";
import { Decimal } from "@prisma/client/runtime/library";
import { ShopifyBulk } from "../utils/shopify-bulk.server";
import {
  BULK_PRODUCTS_QUERY,
  GET_COLLECTIONS,
  GET_PRODUCT_TYPES,
  GET_VENDORS,
  GET_PRODUCT_TAGS,
  UPDATE_VARIANT_PRICE,
  ROLLBACK_VARIANT_PRICE,
} from "../graphql/admin";
import type {
  PriceUpdateFilters,
  PriceUpdateResult,
  PriceDashboardData,
  SyncOptions,
  HistoryFilters,
  PriceManagementOperation,
} from "../types/PriceManagement";

// Types for bulk operation data
interface ProductData {
  id: string;
  title: string;
  productType?: string;
  vendor?: string;
  tags?: string[];
  collections?: Array<{ title: string }>;
  variants?: VariantData[];
}

interface VariantData {
  id: string;
  title: string;
  price: string;
  compareAtPrice?: string;
  productId?: string;
  productTitle?: string;
  productTags?: string[];
}

class PriceManagementService {
  /**
   * Sync all product variants to the database
   */
  async syncAllVariants(
    admin: AdminApiContextWithoutRest,
    shop: string,
    options: SyncOptions = {}
  ): Promise<{ operationId: string }> {
    try {
      // Check for existing running sync or update operations
      const runningOps = await adminOperationsService.getRunningOperations(
        shop,
        [AdminOperationType.PRICE_SYNC, AdminOperationType.PRICE_UPDATE]
      );

      if (runningOps.length > 0) {
        const opType = runningOps[0].type === AdminOperationType.PRICE_SYNC
          ? "price sync"
          : "price update";
        throw new Error(`A ${opType} operation is already running. Please wait for it to complete.`);
      }

      // Use ShopifyBulk.query to execute bulk query with proper webhook handling
      const operation = await ShopifyBulk.query(
        admin,
        shop,
        BULK_PRODUCTS_QUERY,
        AdminOperationType.PRICE_SYNC,
        {
          metadata: {
            name: "Price Sync",
            options
          }
        }
      );

      return { operationId: operation.id };
    } catch (error) {
      console.error("Failed to start price sync:", error);
      throw error;
    }
  }

  /**
   * Execute a price update operation
   * This method executes in two phases:
   * 1. Query all products/variants using bulk operation
   * 2. Process results, filter, and update prices using bulk mutation
   */
  async executePriceUpdate(
    admin: AdminApiContextWithoutRest,
    shop: string,
    filters: PriceUpdateFilters
  ): Promise<PriceUpdateResult> {
    try {
      // Check for running update or sync operations
      const runningOps = await adminOperationsService.getRunningOperations(
        shop,
        [AdminOperationType.PRICE_UPDATE, AdminOperationType.PRICE_SYNC]
      );

      if (runningOps.length > 0) {
        const opType = runningOps[0].type === AdminOperationType.PRICE_SYNC
          ? "price sync"
          : "price update";
        throw new Error(`A ${opType} operation is already running. Please wait for it to complete.`);
      }

      // Phase 1: Query all products using bulk operation
      // The filtering will happen after we get the results
      const operation = await ShopifyBulk.query(
        admin,
        shop,
        BULK_PRODUCTS_QUERY,
        AdminOperationType.PRICE_UPDATE,
        {
          metadata: {
            name: `Price Update - ${filters.action}`,
            filters,
            batchId: `batch_${Date.now()}`,
            phase: "querying_products"
          }
        }
      );

      return {
        success: true,
        operationId: operation.id,
        message: `Price update operation started. Querying products...`,
      };
    } catch (error) {
      console.error("Failed to execute price update:", error);
      throw error;
    }
  }

  /**
   * Process bulk query results and execute price updates
   * This is called by the bulk handler after products are fetched
   */
  async processPriceUpdateResults(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operationId: string,
    products: ProductData[],
    filters: PriceUpdateFilters
  ): Promise<void> {
    try {
      // Update progress: Starting processing (5%)
      await adminOperationsService.updateOperation(operationId, {
        progress: 5,
        data: {
          phase: "filtering",
          message: "Filtering products and variants...",
          totalProducts: products.length,
        },
      });

      // Apply filters to products/variants
      const filteredVariants = this.filterVariants(products, filters);

      if (filteredVariants.length === 0) {
        await adminOperationsService.updateOperation(operationId, {
          status: AdminOperationStatus.COMPLETED,
          progress: 100,
          data: {
            phase: "completed",
            message: "No variants matched the filter criteria",
          },
        });
        return;
      }

      // Update progress: Filtering completed (10%)
      await adminOperationsService.updateOperation(operationId, {
        progress: 10,
        data: {
          phase: "calculating",
          message: `Calculating prices for ${filteredVariants.length} variants...`,
          totalVariants: filteredVariants.length,
        },
      });

      // Group variants by product for bulk update
      const variantsByProduct = new Map<string, VariantData[]>();
      for (const variant of filteredVariants) {
        const productId = variant.productId || '';
        if (!variantsByProduct.has(productId)) {
          variantsByProduct.set(productId, []);
        }
        variantsByProduct.get(productId)?.push(variant);
      }

      // Calculate new prices and format for bulk mutation
      const updates: Array<{ productId: string; variants: Array<{ id: string; price: string; compareAtPrice?: string }> }> = [];

      for (const [productId, variants] of variantsByProduct) {
        const isCompareAtAction = filters.action.includes("COMPARE_AT");

        const productVariants = variants.map(variant => {
          let newPrice: number | undefined;
          let newCompareAtPrice: number | undefined;

          if (isCompareAtAction) {
            // Update only compare-at price
            if (variant.compareAtPrice) {
              newCompareAtPrice = this.calculateNewPrice(
                parseFloat(variant.compareAtPrice),
                filters
              );
            }
            // Keep regular price unchanged
            newPrice = parseFloat(variant.price);
          } else {
            // Update regular price
            newPrice = this.calculateNewPrice(
              parseFloat(variant.price),
              filters
            );

            // Also update compare-at price if flag is set
            if (filters.updateCompareAt && variant.compareAtPrice) {
              newCompareAtPrice = this.calculateNewPrice(
                parseFloat(variant.compareAtPrice),
                filters
              );
            }
          }

          return {
            id: variant.id,
            price: newPrice.toFixed(2),
            ...(newCompareAtPrice !== undefined && {
              compareAtPrice: newCompareAtPrice.toFixed(2)
            })
          };
        });

        updates.push({
          productId,
          variants: productVariants
        });
      }

      // Update progress: Price calculation completed (15%)
      await adminOperationsService.updateOperation(operationId, {
        progress: 15,
        data: {
          phase: "creating_records",
          message: `Creating operation records for ${filteredVariants.length} variants...`,
          totalVariants: filteredVariants.length,
          totalProducts: updates.length,
        },
      });

      // Store price changes in database for rollback capability
      const batchId = `batch_${Date.now()}`;
      let recordsCreated = 0;
      const totalRecords = filteredVariants.length;

      for (const productUpdate of updates) {
        for (const update of productUpdate.variants) {
          const variant = filteredVariants.find(v => v.id === update.id);
          if (!variant) continue; // Skip if variant not found

          const previousPrice = new Decimal(variant.price);
          const newPrice = new Decimal(update.price);
          const priceChange = newPrice.minus(previousPrice);
          const changePercentage = previousPrice.isZero()
            ? new Decimal(0)
            : priceChange.dividedBy(previousPrice).times(100);

          const priceOperationData: Record<string, string | number | Decimal | Date | undefined | null | string[]> = {
            shop,
            batchId,
            variantId: update.id,
            productId: productUpdate.productId,
            operationType: "PRICE_UPDATE",
            operationAction: filters.action,
            previousPrice,
            newPrice,
            priceChange,
            changePercentage,
            previousCompareAtPrice: variant.compareAtPrice ? new Decimal(variant.compareAtPrice) : null,
            newCompareAtPrice: update.compareAtPrice ? new Decimal(update.compareAtPrice) : null,
            productTitle: variant.productTitle || "Unknown Product",
            variantTitle: variant.title,
            productTags: variant.productTags || [],
            status: "PENDING",
            executedAt: new Date(),
          };

          await db.priceManagementOperation.create({
            data: priceOperationData as Parameters<typeof db.priceManagementOperation.create>[0]['data'],
          });

          recordsCreated++;

          // Update progress every 50 records (15% → 25%)
          if (recordsCreated % 50 === 0) {
            const progress = 15 + Math.floor((recordsCreated / totalRecords) * 10);
            await adminOperationsService.updateOperation(operationId, {
              progress,
              data: {
                phase: "creating_records",
                message: `Created ${recordsCreated} of ${totalRecords} operation records...`,
                totalVariants: filteredVariants.length,
              },
            });
          }
        }
      }

      // Update progress: Records created, starting price updates (25%)
      await adminOperationsService.updateOperation(operationId, {
        progress: 25,
        total: filteredVariants.length,
        data: {
          phase: "updating_prices",
          message: `Updating prices for ${filteredVariants.length} variants across ${updates.length} products...`,
          totalVariants: filteredVariants.length,
          totalProducts: updates.length,
          batchId,
        },
      });

      // Execute bulk mutations using productVariantsBulkUpdate
      // Process each product's variants separately with progress updates
      let processedProducts = 0;
      let processedVariants = 0;
      const totalProducts = updates.length;

      for (const productUpdate of updates) {
        const result = await GraphQL.execute(admin,
          UPDATE_VARIANT_PRICE,
          {
            variables: {
              productId: productUpdate.productId,
              variants: productUpdate.variants
            }
          }
        );

        if (result?.productVariantsBulkUpdate?.userErrors?.length > 0) {
          console.error('Error updating product variants:', result.productVariantsBulkUpdate.userErrors);
        }

        processedProducts++;
        processedVariants += productUpdate.variants.length;

        // Update progress after each product (25% → 90%)
        const progress = 25 + Math.floor((processedProducts / totalProducts) * 65);
        await adminOperationsService.updateOperation(operationId, {
          progress,
          processed: processedVariants,
          data: {
            phase: "updating_prices",
            message: `Updated ${processedVariants} of ${filteredVariants.length} variants (${processedProducts}/${totalProducts} products)...`,
            totalVariants: filteredVariants.length,
            totalProducts: updates.length,
            processedVariants,
            processedProducts,
            batchId,
          },
        });
      }

      // Update progress: Finalizing (95%)
      await adminOperationsService.updateOperation(operationId, {
        progress: 95,
        data: {
          phase: "finalizing",
          message: "Finalizing operation records...",
          totalVariants: filteredVariants.length,
          processedVariants: filteredVariants.length,
          batchId,
        },
      });

      // Mark batch operations as completed
      await db.priceManagementOperation.updateMany({
        where: { batchId },
        data: { status: "COMPLETED", completedAt: new Date() },
      });

      // Update operation status as completed (100%)
      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.COMPLETED,
        progress: 100,
        processed: filteredVariants.length,
        data: {
          phase: "completed",
          message: `Successfully updated ${filteredVariants.length} variant prices across ${updates.length} products`,
          batchId,
          totalVariants: filteredVariants.length,
          totalProducts: updates.length,
          processedVariants: filteredVariants.length,
          processedProducts: updates.length,
        },
      });

    } catch (error) {
      console.error("Failed to process price update results:", error);
      await adminOperationsService.markAsFailed(
        operationId,
        error instanceof Error ? error.message : String(error)
      );
      throw error;
    }
  }

  /**
   * Filter variants based on provided criteria
   */
  private filterVariants(products: ProductData[], filters: PriceUpdateFilters): VariantData[] {
    const variants: VariantData[] = [];

    for (const product of products) {
      // Apply product-level filters
      if (filters.productTypes?.length && product.productType &&
        !filters.productTypes.includes(product.productType)) {
        continue;
      }

      if (filters.vendors?.length && product.vendor &&
        !filters.vendors.includes(product.vendor)) {
        continue;
      }

      if (filters.tags?.length) {
        const productTags = product.tags || [];
        const hasTag = filters.tags.some(tag => productTags.includes(tag));

        // Handle include/exclude mode
        if (filters.tagsMode === 'exclude') {
          // Exclude products that have any of the selected tags
          if (hasTag) continue;
        } else {
          // Include products that have any of the selected tags (default behavior)
          if (!hasTag) continue;
        }
      }

      if (filters.collections?.length) {
        const hasCollection = product.collections?.some((col: { title: string }) =>
          filters.collections?.includes(col.title)
        );
        if (!hasCollection) continue;
      }

      // Process variants
      for (const variant of (product.variants || [])) {
        const price = parseFloat(variant.price);

        // Apply price range filter
        if (filters.minPrice !== undefined && price < filters.minPrice) continue;
        if (filters.maxPrice !== undefined && price > filters.maxPrice) continue;

        variants.push({
          ...variant,
          productId: product.id,
          productTitle: product.title,
          productTags: product.tags || []
        });

        // Limit number of variants if specified
        if (filters.maxVariants && variants.length >= filters.maxVariants) {
          return variants;
        }
      }
    }

    return variants;
  }

  /**
   * Calculate new price based on action and value
   */
  private calculateNewPrice(currentPrice: number, filters: PriceUpdateFilters): number {
    let newPrice = currentPrice;
    const value = filters.value || filters.updateValue || 0;

    switch (filters.action) {
      case "INCREASE_PERCENTAGE":
      case "INCREASE_COMPARE_AT_PERCENTAGE":
        newPrice = currentPrice * (1 + value / 100);
        break;

      case "DECREASE_PERCENTAGE":
      case "DECREASE_COMPARE_AT_PERCENTAGE":
        newPrice = currentPrice * (1 - value / 100);
        break;

      case "INCREASE_FIXED":
      case "INCREASE_COMPARE_AT_FIXED":
        newPrice = currentPrice + value;
        break;

      case "DECREASE_FIXED":
      case "DECREASE_COMPARE_AT_FIXED":
        newPrice = currentPrice - value;
        break;

      case "SET_FIXED":
      case "SET_COMPARE_AT_FIXED":
        newPrice = value;
        break;

      case "ROUND_UP":
        newPrice = Math.ceil(currentPrice / value) * value;
        break;

      case "ROUND_DOWN":
        newPrice = Math.floor(currentPrice / value) * value;
        break;
    }

    // Apply rounding rules (only for regular price actions, not compare-at)
    if (filters.roundTo && !filters.action.includes("COMPARE_AT")) {
      const decimal = filters.roundTo % 1;
      if (decimal > 0) {
        // Round to specific decimal (e.g., 0.99, 0.95)
        newPrice = Math.floor(newPrice) + decimal;
      } else {
        // Round to nearest whole number
        newPrice = Math.round(newPrice / filters.roundTo) * filters.roundTo;
      }
    }

    // Ensure price is not negative
    return Math.max(0.01, newPrice);
  }

  /**
   * Start rollback operation
   * Creates operation record and executes rollback in the background
   */
  async startRollbackOperation(
    admin: AdminApiContextWithoutRest,
    shop: string,
    batchId: string
  ): Promise<{ operationId: string }> {
    try {
      // Check for existing running rollback operations
      const runningOps = await adminOperationsService.getRunningOperations(
        shop,
        [AdminOperationType.PRICE_ROLLBACK]
      );

      if (runningOps.length > 0) {
        throw new Error("A rollback operation is already running. Please wait for it to complete.");
      }

      // Validate that the batch exists and has completed operations
      const operations = await db.priceManagementOperation.findMany({
        where: {
          shop,
          batchId,
          status: "COMPLETED",
        },
        take: 1,
      });

      if (operations.length === 0) {
        throw new Error("No completed operations found for this batch");
      }

      // Create operation record
      const operation = await adminOperationsService.createOperation({
        shop,
        type: AdminOperationType.PRICE_ROLLBACK,
        name: `Price Rollback - Batch ${batchId}`,
        status: AdminOperationStatus.RUNNING,
        data: {
          phase: "initialization",
          message: "Starting rollback operation...",
          originalBatchId: batchId,
        },
      });

      // Execute rollback in the background
      this.executeRollbackOperation(admin, shop, batchId, operation.id).catch((error) => {
        console.error("Rollback operation failed:", error);
        adminOperationsService.markAsFailed(
          operation.id,
          error instanceof Error ? error.message : String(error)
        );
      });

      return { operationId: operation.id };
    } catch (error) {
      console.error("Failed to start rollback operation:", error);
      throw error;
    }
  }

  /**
   * Execute rollback operation
   * Private method that performs the actual rollback
   */
  private async executeRollbackOperation(
    admin: AdminApiContextWithoutRest,
    shop: string,
    batchId: string,
    operationId: string
  ): Promise<void> {
    try {
      // Update progress: Fetching operations
      await adminOperationsService.updateOperation(operationId, {
        progress: 10,
        data: {
          phase: "fetching_operations",
          message: "Fetching operations to rollback...",
          originalBatchId: batchId,
        },
      });

      // Get all operations in the batch
      const operations = await db.priceManagementOperation.findMany({
        where: {
          shop,
          batchId,
          status: "COMPLETED",
        },
      });

      if (operations.length === 0) {
        throw new Error("No completed operations found for this batch");
      }

      const totalOperations = operations.length;

      // Update progress: Processing rollback
      await adminOperationsService.updateOperation(operationId, {
        progress: 20,
        total: totalOperations,
        data: {
          phase: "processing_rollback",
          message: `Rolling back ${totalOperations} price changes...`,
          originalBatchId: batchId,
          totalVariants: totalOperations,
        },
      });

      // Create rollback batch ID
      const rollbackBatchId = `rollback_${Date.now()}`;

      // Group operations by product for rollback
      const variantsByProduct = new Map<string, typeof operations>();
      for (const op of operations) {
        const productId = op.productId;
        if (!variantsByProduct.has(productId)) {
          variantsByProduct.set(productId, []);
        }
        variantsByProduct.get(productId)?.push(op);
      }

      // Execute rollback for each product
      let totalRolledBack = 0;
      let totalFailed = 0;
      const errors: Array<{ variantId: string; message: string }> = [];
      const totalProducts = variantsByProduct.size;
      let processedProducts = 0;

      for (const [productId, productOps] of variantsByProduct) {
        const variants = productOps.map(op => ({
          id: op.variantId,
          price: op.previousPrice.toFixed(2),
        }));

        try {
          const result = await GraphQL.execute(admin,
            ROLLBACK_VARIANT_PRICE,
            {
              variables: {
                productId,
                variants
              }
            }
          );

          if (result?.productVariantsBulkUpdate?.userErrors?.length > 0) {
            for (const variant of variants) {
              errors.push({
                variantId: variant.id,
                message: result.productVariantsBulkUpdate.userErrors.map((e: { message: string }) => e.message).join(', ')
              });
            }
            totalFailed += variants.length;
          } else {
            totalRolledBack += variants.length;
          }
        } catch (error) {
          console.error('Error rolling back product variants:', error);
          for (const variant of variants) {
            errors.push({
              variantId: variant.id,
              message: `Failed to rollback: ${error instanceof Error ? error.message : String(error)}`
            });
          }
          totalFailed += variants.length;
        }

        // Update progress after each product
        processedProducts++;
        const progress = 20 + Math.floor((processedProducts / totalProducts) * 60); // 20% → 80%
        await adminOperationsService.updateOperation(operationId, {
          progress,
          processed: totalRolledBack + totalFailed,
          data: {
            phase: "processing_rollback",
            message: `Rolled back ${totalRolledBack} variants, ${totalFailed} failed...`,
            originalBatchId: batchId,
            rollbackBatchId,
            totalVariants: totalOperations,
            processedVariants: totalRolledBack + totalFailed,
          },
        });
      }

      // Update progress: Creating records
      await adminOperationsService.updateOperation(operationId, {
        progress: 85,
        data: {
          phase: "creating_records",
          message: "Creating rollback operation records...",
          originalBatchId: batchId,
          rollbackBatchId,
          totalVariants: totalOperations,
          rolledBackCount: totalRolledBack,
          failedCount: totalFailed,
        },
      });

      // Create rollback operation records for successful rollbacks
      if (totalRolledBack > 0) {
        const now = new Date();
        let recordsCreated = 0;
        const totalToCreate = totalRolledBack;

        for (const op of operations) {
          const wasRolledBack = !errors.some(e => e.variantId === op.variantId);

          if (wasRolledBack) {
            // Create rollback operation record
            const priceChange = op.previousPrice.minus(op.newPrice);
            const changePercentage = op.newPrice.isZero()
              ? new Decimal(0)
              : priceChange.dividedBy(op.newPrice).times(100);

            await db.priceManagementOperation.create({
              data: {
                shop,
                batchId: rollbackBatchId,
                variantId: op.variantId,
                productId: op.productId,
                operationType: "ROLLBACK",
                operationAction: `Rollback of ${op.operationAction || 'UNKNOWN'}`,
                previousPrice: op.newPrice, // Current price (what we're rolling back from)
                newPrice: op.previousPrice, // Previous price (what we're restoring)
                priceChange,
                changePercentage,
                previousCompareAtPrice: op.newCompareAtPrice, // Current compare at price
                newCompareAtPrice: op.previousCompareAtPrice, // Previous compare at price (restoring)
                productTitle: op.productTitle || "Unknown Product",
                variantTitle: op.variantTitle || "Unknown Variant",
                productTags: op.productTags || [],
                status: "COMPLETED",
                executedAt: now,
                completedAt: now,
              },
            });

            recordsCreated++;

            // Update progress every 50 records (85% → 95%)
            if (recordsCreated % 50 === 0 || recordsCreated === totalToCreate) {
              const progress = 85 + Math.floor((recordsCreated / totalToCreate) * 10);
              await adminOperationsService.updateOperation(operationId, {
                progress,
                data: {
                  phase: "creating_records",
                  message: `Created ${recordsCreated} of ${totalToCreate} rollback records...`,
                  originalBatchId: batchId,
                  rollbackBatchId,
                  totalVariants: totalOperations,
                  rolledBackCount: totalRolledBack,
                  failedCount: totalFailed,
                  recordsCreated,
                },
              });
            }
          }
        }

        // Update original operations status to ROLLED_BACK
        await db.priceManagementOperation.updateMany({
          where: { batchId },
          data: { status: "ROLLED_BACK" },
        });
      }

      // Complete operation
      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.COMPLETED,
        progress: 100,
        processed: totalOperations,
        data: {
          phase: "completed",
          message: `Rollback completed: ${totalRolledBack} successful, ${totalFailed} failed`,
          originalBatchId: batchId,
          rollbackBatchId,
          totalVariants: totalOperations,
          rolledBackCount: totalRolledBack,
          failedCount: totalFailed,
          errors: errors.length > 0 ? errors.slice(0, 10) : undefined, // Store first 10 errors
        },
      });
    } catch (error) {
      console.error("Failed to execute rollback operation:", error);
      await adminOperationsService.markAsFailed(
        operationId,
        error instanceof Error ? error.message : String(error)
      );
      throw error;
    }
  }

  /**
   * Get dashboard data
   */
  async getDashboardData(shop: string): Promise<PriceDashboardData> {
    try {
      // Get statistics
      const totalVariants = await db.priceManagementVariant.count({
        where: { shop },
      });

      const totalProducts = await db.priceManagementVariant.findMany({
        where: { shop },
        select: { productId: true },
        distinct: ["productId"],
      });

      const prices = await db.priceManagementVariant.findMany({
        where: { shop },
        select: { currentPrice: true },
      });

      const priceNumbers = prices.map(p => p.currentPrice.toNumber());
      const averagePrice = priceNumbers.length > 0
        ? priceNumbers.reduce((a, b) => a + b, 0) / priceNumbers.length
        : 0;

      const priceRange = priceNumbers.length > 0
        ? {
          min: Math.min(...priceNumbers),
          max: Math.max(...priceNumbers),
        }
        : undefined;

      const lastSync = await db.priceManagementVariant.findFirst({
        where: { shop },
        orderBy: { lastSyncedAt: "desc" },
        select: { lastSyncedAt: true },
      });

      // Get recent operations
      const recentOps = await db.priceManagementOperation.findMany({
        where: { shop },
        orderBy: { executedAt: "desc" },
        take: 10,
      });

      // Get running operations
      const runningOps = await adminOperationsService.getRunningOperations(
        shop,
        [AdminOperationType.PRICE_UPDATE, AdminOperationType.PRICE_SYNC]
      );

      return {
        stats: {
          totalVariants,
          totalProducts: totalProducts.length,
          averagePrice,
          priceRange,
          lastSyncAt: lastSync?.lastSyncedAt ?? undefined,
        },
        recentOperations: recentOps.map(op => ({
          id: op.id,
          operationId: op.id,
          batchId: op.batchId,
          variantId: op.variantId,
          productId: op.productId,
          shop: op.shop,
          operationType: op.operationType,
          operationAction: op.operationAction,
          previousPrice: op.previousPrice.toString(),
          newPrice: op.newPrice.toString(),
          previousCompareAtPrice: null,
          newCompareAtPrice: null,
          status: op.status,
          batchTotal: null,
          batchProcessed: null,
          executedAt: op.executedAt,
          completedAt: op.completedAt,
          createdAt: op.createdAt,
          updatedAt: op.updatedAt,
        })),
        runningOperations: runningOps.map(op => ({
          id: op.id,
          operationId: op.id,
          batchId: (op.data as { batchId?: string })?.batchId ?? null,
          variantId: "",
          productId: "",
          shop: op.shop,
          operationType: op.type,
          operationAction: (op.data as { filters?: { action?: string } })?.filters?.action ?? null,
          previousPrice: "0",
          newPrice: "0",
          previousCompareAtPrice: null,
          newCompareAtPrice: null,
          status: op.status,
          batchTotal: op.total ?? null,
          batchProcessed: op.processed ?? null,
          executedAt: op.createdAt,
          completedAt: null,
          createdAt: op.createdAt,
          updatedAt: op.updatedAt,
        })),
      };
    } catch (error) {
      console.error("Failed to get dashboard data:", error);
      throw error;
    }
  }

  /**
   * Get operation history
   */
  async getOperationHistory(
    shop: string,
    filters: HistoryFilters = {}
  ): Promise<PriceManagementOperation[]> {
    const where: Record<string, unknown> = { shop };

    if (filters.operationType) {
      where.operationType = filters.operationType;
    }

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.dateFrom || filters.dateTo) {
      const dateFilter: Record<string, Date> = {};
      if (filters.dateFrom) {
        dateFilter.gte = filters.dateFrom;
      }
      if (filters.dateTo) {
        dateFilter.lte = filters.dateTo;
      }
      where.executedAt = dateFilter;
    }

    const operations = await db.priceManagementOperation.findMany({
      where,
      orderBy: { executedAt: "desc" },
      take: filters.limit || 50,
      skip: filters.offset || 0,
    });

    return operations.map(op => ({
      id: op.id,
      operationId: op.id,
      batchId: op.batchId,
      variantId: op.variantId,
      productId: op.productId,
      shop: op.shop,
      operationType: op.operationType,
      operationAction: op.operationAction,
      previousPrice: op.previousPrice.toString(),
      newPrice: op.newPrice.toString(),
      previousCompareAtPrice: op.previousCompareAtPrice?.toString() || null,
      newCompareAtPrice: op.newCompareAtPrice?.toString() || null,
      status: op.status,
      batchTotal: null,
      batchProcessed: null,
      executedAt: op.executedAt,
      completedAt: op.completedAt,
      createdAt: op.createdAt,
      updatedAt: op.updatedAt,
    }));
  }

  /**
   * Get batch history (grouped by batch)
   */
  async getBatchHistory(
    shop: string,
    filters: HistoryFilters = {}
  ): Promise<{ batches: Array<{ batchId: string; operations: PriceManagementOperation[] }>, totalCount: number }> {
    const where: Record<string, unknown> = {
      shop,
      batchId: { not: null }  // Only get operations with batch IDs
    };

    if (filters.operationType) {
      where.operationType = filters.operationType;
    }

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.search) {
      where.batchId = { contains: filters.search };
    }

    if (filters.dateFrom || filters.dateTo) {
      const dateFilter: Record<string, Date> = {};
      if (filters.dateFrom) {
        dateFilter.gte = filters.dateFrom;
      }
      if (filters.dateTo) {
        dateFilter.lte = filters.dateTo;
      }
      where.executedAt = dateFilter;
    }

    // Get unique batch IDs with their first operation for sorting
    const batchGroups = await db.priceManagementOperation.groupBy({
      by: ['batchId'],
      where,
      _min: { executedAt: true },
      orderBy: { _min: { executedAt: 'desc' } },
    });

    const totalCount = batchGroups.length;

    // Get paginated batch IDs
    const paginatedBatchIds = batchGroups
      .slice(filters.offset || 0, (filters.offset || 0) + (filters.limit || 50))
      .map(group => group.batchId)
      .filter((id): id is string => id !== null);

    if (paginatedBatchIds.length === 0) {
      return { batches: [], totalCount: 0 };
    }

    // Get all operations for the paginated batches
    const operations = await db.priceManagementOperation.findMany({
      where: {
        shop,
        batchId: { in: paginatedBatchIds }
      },
      orderBy: { executedAt: 'desc' },
    });

    // Group operations by batch
    const batchMap = new Map<string, PriceManagementOperation[]>();

    for (const op of operations) {
      if (op.batchId) {
        const mapped: PriceManagementOperation = {
          id: op.id,
          operationId: op.id,
          batchId: op.batchId,
          variantId: op.variantId,
          productId: op.productId,
          shop: op.shop,
          operationType: op.operationType,
          operationAction: op.operationAction,
          previousPrice: op.previousPrice.toString(),
          newPrice: op.newPrice.toString(),
          previousCompareAtPrice: null,
          newCompareAtPrice: null,
          status: op.status,
          batchTotal: null,
          batchProcessed: null,
          executedAt: op.executedAt,
          completedAt: op.completedAt,
          createdAt: op.createdAt,
          updatedAt: op.updatedAt,
          priceChange: op.priceChange?.toNumber() ?? undefined,
          changePercentage: op.changePercentage?.toNumber() ?? undefined,
          productTitle: typeof op.productTitle === 'string' ? op.productTitle : undefined,
          variantTitle: typeof op.variantTitle === 'string' ? op.variantTitle : undefined,
          productTags: typeof op.productTags === 'string' ? op.productTags : undefined,
        };

        if (!batchMap.has(op.batchId)) {
          batchMap.set(op.batchId, []);
        }
        const batchOps = batchMap.get(op.batchId);
        if (batchOps) {
          batchOps.push(mapped);
        }
      }
    }

    // Convert to array and sort by most recent batch
    const batches = Array.from(batchMap.entries())
      .map(([batchId, ops]) => ({ batchId, operations: ops }))
      .sort((a, b) => {
        const aDate = a.operations[0]?.executedAt || new Date(0);
        const bDate = b.operations[0]?.executedAt || new Date(0);
        return bDate.getTime() - aDate.getTime();
      });

    return { batches, totalCount };
  }

  /**
   * Get batch details
   */
  async getBatchDetails(
    shop: string,
    batchId: string
  ): Promise<PriceManagementOperation[]> {
    const operations = await db.priceManagementOperation.findMany({
      where: {
        shop,
        batchId,
      },
      orderBy: { executedAt: 'desc' },
    });

    return operations.map(op => ({
      id: op.id,
      operationId: op.id,
      batchId: op.batchId,
      variantId: op.variantId,
      productId: op.productId,
      shop: op.shop,
      operationType: op.operationType,
      operationAction: op.operationAction,
      previousPrice: op.previousPrice.toString(),
      newPrice: op.newPrice.toString(),
      previousCompareAtPrice: op.previousCompareAtPrice?.toString() || null,
      newCompareAtPrice: op.newCompareAtPrice?.toString() || null,
      status: op.status,
      batchTotal: null,
      batchProcessed: null,
      executedAt: op.executedAt,
      completedAt: op.completedAt,
      createdAt: op.createdAt,
      updatedAt: op.updatedAt,
      priceChange: op.priceChange?.toNumber() ?? undefined,
      changePercentage: op.changePercentage?.toNumber() ?? undefined,
      productTitle: typeof op.productTitle === 'string' ? op.productTitle : undefined,
      variantTitle: typeof op.variantTitle === 'string' ? op.variantTitle : undefined,
      productTags: typeof op.productTags === 'string' ? op.productTags : undefined,
    }));
  }

  /**
   * Get available filter options
   */
  async getFilterOptions(admin: AdminApiContextWithoutRest): Promise<{
    collections: string[];
    productTypes: string[];
    vendors: string[];
    tags: string[];
  }> {
    try {
      // Fetch collections
      const collectionsResponse = await GraphQL.execute(admin, GET_COLLECTIONS, {
        variables: { first: 250 },
      });

      // Fetch product types
      const typesResponse = await GraphQL.execute(admin, GET_PRODUCT_TYPES, {
        variables: { first: 250 },
      });

      // Fetch vendors
      const vendorsResponse = await GraphQL.execute(admin, GET_VENDORS, {
        variables: { first: 250 },
      });

      // Fetch product tags
      const tagsResponse = await GraphQL.execute(admin, GET_PRODUCT_TAGS);

      return {
        collections: collectionsResponse?.collections?.edges?.map((e: { node: { title: string } }) => e.node.title) ?? [],
        productTypes: typesResponse?.productTypes?.edges?.map((e: { node: string }) => e.node) ?? [],
        vendors: vendorsResponse?.productVendors?.edges?.map((e: { node: string }) => e.node) ?? [],
        tags: tagsResponse?.productTags?.edges?.map((e: { node: string }) => e.node) ?? [],
      };
    } catch (error) {
      console.error("Failed to get filter options:", error);
      return {
        collections: [],
        productTypes: [],
        vendors: [],
        tags: [],
      };
    }
  }

  /**
   * Get price history for a specific variant
   */
  async getVariantPriceHistory(
    shop: string,
    variantId: string
  ): Promise<PriceManagementOperation[]> {
    const operations = await db.priceManagementOperation.findMany({
      where: {
        shop,
        variantId,
        // Only show completed operations and rollbacks
        status: {
          in: ['COMPLETED', 'ROLLED_BACK'],
        },
      },
      orderBy: { executedAt: 'desc' },
      take: 100, // Limit to last 100 price changes for performance
    });

    return operations.map(op => ({
      id: op.id,
      operationId: op.id,
      batchId: op.batchId,
      variantId: op.variantId,
      productId: op.productId,
      shop: op.shop,
      operationType: op.operationType,
      operationAction: op.operationAction,
      previousPrice: op.previousPrice.toString(),
      newPrice: op.newPrice.toString(),
      previousCompareAtPrice: op.previousCompareAtPrice?.toString() || null,
      newCompareAtPrice: op.newCompareAtPrice?.toString() || null,
      status: op.status,
      batchTotal: null,
      batchProcessed: null,
      executedAt: op.executedAt,
      completedAt: op.completedAt,
      createdAt: op.createdAt,
      updatedAt: op.updatedAt,
      priceChange: op.priceChange?.toNumber() ?? undefined,
      changePercentage: op.changePercentage?.toNumber() ?? undefined,
      productTitle: typeof op.productTitle === 'string' ? op.productTitle : undefined,
      variantTitle: typeof op.variantTitle === 'string' ? op.variantTitle : undefined,
      productTags: typeof op.productTags === 'string' ? op.productTags : undefined,
    }));
  }
}

export const priceManagementService = new PriceManagementService();
