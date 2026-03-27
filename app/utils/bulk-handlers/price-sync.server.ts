import type { AdminOperation } from "@prisma/client";
import { AdminOperationStatus } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import type { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import adminOperationsService from "../../services/admin-operations.server";
import db from "../../db.server";
import { priceManagementService } from "../../services/price-management.server";
import type { SyncOptions, PriceUpdateFilters } from "../../types/PriceManagement";
import { AdminOperationType } from "../../types/Utils";

/**
 * Bulk handler for processing price sync operations
 */
export class PriceSyncBulkHandler {
  /**
   * Process the results of a price sync bulk operation
   */
  static async processBulkResults(
    operation: AdminOperation,
    resultData: string
  ): Promise<void> {
    const { shop, id: operationId, data } = operation;

    // Parse options - they might be strings from form data
    const rawOptions = (typeof data === 'object' && data !== null && 'options' in data)
      ? (data as Record<string, unknown>).options
      : {};

    const _options: SyncOptions = {
      includeComparePrice: rawOptions && typeof rawOptions === 'object' && 'includeComparePrice' in rawOptions
        ? (rawOptions as Record<string, unknown>).includeComparePrice === 'true' || (rawOptions as Record<string, unknown>).includeComparePrice === true
        : true,
      includeCost: rawOptions && typeof rawOptions === 'object' && 'includeCost' in rawOptions
        ? (rawOptions as Record<string, unknown>).includeCost === 'true' || (rawOptions as Record<string, unknown>).includeCost === true
        : true,
      includeInventory: rawOptions && typeof rawOptions === 'object' && 'includeInventory' in rawOptions
        ? (rawOptions as Record<string, unknown>).includeInventory === 'true' || (rawOptions as Record<string, unknown>).includeInventory === true
        : false
    };

    try {
      // Update operation status to processing
      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.RUNNING,
        progress: 20,
        data: {
          ...(typeof data === 'object' && data !== null ? data : {}),
          phase: "processing",
          message: "Processing product data..."
        },
      });

      if (!resultData) {
        throw new Error("No data received from bulk operation");
      }

      // Parse the JSONL data
      const lines = resultData.split('\n').filter(line => line.trim());
      const products: Record<string, unknown>[] = [];
      const productMap = new Map<string, Record<string, unknown>>();
      const variantMap = new Map<string, Record<string, unknown>[]>();

      // Process lines from bulk operation

      for (const line of lines) {
        try {
          const item = JSON.parse(line);

          // Identify object type by its structure and ID format
          if (item.id && item.id.includes('/Product/') && !item.__parentId) {
            // This is a Product
            productMap.set(item.id, item);
            products.push(item);
          } else if (item.id && item.id.includes('/ProductVariant/')) {
            // This is a ProductVariant
            const productId = item.__parentId;
            if (!variantMap.has(productId)) {
              variantMap.set(productId, []);
            }
            variantMap.get(productId)?.push(item);
          } else if (item.id && item.id.includes('/Collection/') && item.__parentId) {
            // This is a Collection linked to a product
            const productId = item.__parentId;
            const product = productMap.get(productId);
            if (product) {
              if (!product.collections) {
                product.collections = [];
              }
              (product.collections as unknown[]).push(item);
            }
          }
        } catch (error) {
          console.error('Error parsing line:', error);
        }
      }

      // Process products and variants

      // Attach variants to their products
      for (const [productId, variants] of variantMap) {
        const product = productMap.get(productId);
        if (product) {
          product.variants = { edges: variants.map((v: Record<string, unknown>) => ({ node: v })) };
        }
      }

      // If no products found, throw error
      if (products.length === 0) {
        throw new Error('No products found in bulk operation results');
      }

      // Update operation progress
      await adminOperationsService.updateOperation(operationId, {
        progress: 40,
        data: {
          ...(typeof data === 'object' && data !== null ? data : {}),
          phase: "syncing",
          message: `Processing ${products.length} products...`
        },
      });

      // Process each product and sync prices
      let processedVariants = 0;
      const totalProducts = products.length;
      const batchSize = 50;

      for (let i = 0; i < products.length; i += batchSize) {
        const batch = products.slice(i, i + batchSize);

        for (const product of batch) {
          const productVariants = (product.variants as Record<string, unknown>)?.edges as unknown[];
          if (productVariants) {
            for (const edge of productVariants) {
              const variant = (edge as Record<string, unknown>).node as Record<string, unknown>;

              // Sync variant price to database
              const existingEntry = await db.priceManagementVariant.findUnique({
                where: {
                  shop_variantId: {
                    shop,
                    variantId: variant.id as string
                  }
                }
              });

              const priceData = {
                shop,
                productId: product.id as string,
                variantId: variant.id as string,
                productTitle: (product.title as string) || '',
                productHandle: (product.handle as string) || '',
                variantTitle: (variant.title as string) || null,
                sku: (variant.sku as string) || null,
                barcode: (variant.barcode as string) || null,
                currentPrice: new Decimal((variant.price as string) || '0.00'),
                originalPrice: existingEntry ? existingEntry.originalPrice : new Decimal((variant.price as string) || '0.00'),
                compareAtPrice: _options.includeComparePrice && variant.compareAtPrice ? new Decimal(variant.compareAtPrice as string) : null,
                cost: _options.includeCost && variant.inventoryItem && ((variant.inventoryItem as Record<string, any>).unitCost?.amount) ?
                  new Decimal((variant.inventoryItem as Record<string, any>).unitCost.amount) : null,
                inventoryQuantity: _options.includeInventory ? ((variant.inventoryQuantity as number) || null) : null,
                productTags: (product.tags as string[]) || [],
                lastSyncedAt: new Date()
              };

              if (existingEntry) {
                await db.priceManagementVariant.update({
                  where: { id: existingEntry.id },
                  data: priceData
                });
              } else {
                await db.priceManagementVariant.create({
                  data: priceData
                });
              }

              processedVariants++;
            }
          }
        }

        // Update progress
        const progress = 40 + Math.floor((i / totalProducts) * 50);
        await adminOperationsService.updateOperation(operationId, {
          progress,
          processed: processedVariants,
          data: {
            ...(typeof data === 'object' && data !== null ? data : {}),
            phase: "syncing",
            message: `Synced ${processedVariants} variants from ${i + batch.length} of ${totalProducts} products...`
          },
        });
      }

      // Get statistics
      const totalEntries = await db.priceManagementVariant.count({ where: { shop } });
      const prices = await db.priceManagementVariant.findMany({
        where: { shop },
        select: { currentPrice: true }
      });

      const priceNumbers = prices.map(p => p.currentPrice.toNumber()).filter(p => !isNaN(p));
      const averagePrice = priceNumbers.length > 0
        ? priceNumbers.reduce((a, b) => a + b, 0) / priceNumbers.length
        : 0;

      // Mark operation as completed
      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.COMPLETED,
        progress: 100,
        processed: processedVariants,
        data: {
          ...(typeof data === 'object' && data !== null ? data : {}),
          phase: "completed",
          message: `Successfully synced ${processedVariants} variants from ${totalProducts} products`,
          result: {
            totalProducts,
            totalVariants: processedVariants,
            statistics: {
              totalEntries,
              averagePrice
            }
          }
        },
      });

    } catch (error) {

      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.FAILED,
        error: error instanceof Error ? error.message : String(error),
        data: {
          ...(typeof data === 'object' && data !== null ? data : {}),
          phase: "error",
          message: `Failed to sync prices: ${error instanceof Error ? error.message : String(error)}`
        }
      });

      throw error;
    }
  }

  /**
   * Handle successful bulk operation for both PRICE_SYNC and PRICE_UPDATE
   */
  static async handleSuccess(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    result: Record<string, any>,
    updateData: any
  ): Promise<void> {
    // For price sync, the processing is already done in processBulkResults
    // Just mark as completed
    if (operation.type === AdminOperationType.PRICE_SYNC) {
      updateData.status = AdminOperationStatus.COMPLETED;
      updateData.progress = 100;
    }

    // For price update, process the query results and start mutation
    if (operation.type === AdminOperationType.PRICE_UPDATE) {
      const operationData = operation.data as Record<string, any>;
      const filters = operationData?.filters as PriceUpdateFilters | undefined;
      if (filters) {
        // Process results and execute price updates
        await priceManagementService.processPriceUpdateResults(
          admin,
          shop,
          operation.id,
          result.data || [],
          filters
        );
      }
    }
  }

  /**
   * Handle error recovery
   */
  static async handleErrorRecovery(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    error: any,
    updateData: any
  ): Promise<void> {
    // Store error information
    updateData.status = AdminOperationStatus.FAILED;
    updateData.error = error instanceof Error ? error.message : String(error);
  }

  /**
   * Check if this handler should process the given operation
   */
  static shouldProcess(operation: AdminOperation): boolean {
    return operation.type === AdminOperationType.PRICE_SYNC ||
      operation.type === AdminOperationType.PRICE_UPDATE;
  }
}

export default PriceSyncBulkHandler;
