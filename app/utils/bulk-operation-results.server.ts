import type { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import type { AdminOperation } from "@prisma/client";
import db from "../db.server";
import { AdminOperationType, GID } from "../types/Utils";
import { getShopSettings, GraphQL, ShopifyMedia } from "../utils.server";
import { renderShopifyId } from "../utils";
import {
  isProductBulkResult,
  isProductVariantBulkResult,
  isMetafieldBulkResult,
} from "../types/shopify-bulk/ProductsExport";
import type {
  AbandonedCheckoutBulkResult,
  AbandonedCheckoutLineItemBulkResult,
  ProcessedAbandonedCheckout,
  ProcessedLineItem,
} from "../types/shopify-bulk/AbandonedCheckouts";
import {
  isAbandonedCheckout,
  isAbandonedCheckoutLineItem,
} from "../types/shopify-bulk/AbandonedCheckouts";
import {
  BULK_MUTATION_PUBLISH,
  BULK_MUTATION_UNPUBLISH,
  CREATE_FULFILLMENT,
} from "../graphql/admin";
import { INVENTORY_BULK_TOGGLE_ACTIVATION } from "../graphql/admin/specialized/inventory";
import { upsertAbandonedCheckout } from "./abandoned-checkout.server";
import { ShopifyBulk } from "./shopify-bulk.server";
import type {
  CreateFulfillmentMutation,
  CreateFulfillmentMutationVariables,
} from "../types/codegen/admin/admin.generated";
import translationService from "../services/translation.server";

/**
 * Process the results from a completed bulk operation
 * @param admin - The Shopify Admin API context
 * @param shop - The shop identifier
 * @param operation - The operation record
 * @param resultUrl - The URL to the JSONL results file
 * @returns The processed results
 */
export async function processOperationResults(
  admin: AdminApiContextWithoutRest,
  shop: string,
  operation: AdminOperation,
  resultUrl: string,
): Promise<Record<string, any>> {
  if (!operation) {
    throw new Error(`Operation not found`);
  }

  // Validate URL
  if (!resultUrl || !resultUrl.startsWith("http")) {
    throw new Error(`Invalid result URL: ${resultUrl}`);
  }

  // Fetch with retry logic for network issues
  let response: Response;
  let lastError: Error | null = null;
  const maxRetries = 3;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(
        `Fetching bulk operation results (attempt ${attempt}/${maxRetries}): ${resultUrl.substring(0, 100)}...`,
      );

      response = await fetch(resultUrl, {
        signal: AbortSignal.timeout(30000), // 30 second timeout
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      // Success - break out of retry loop
      break;
    } catch (error) {
      lastError = error as Error;
      console.error(`Fetch attempt ${attempt} failed:`, error);

      if (attempt === maxRetries) {
        throw new Error(
          `Failed to fetch bulk operation results after ${maxRetries} attempts. ` +
            `Last error: ${lastError.message}. URL: ${resultUrl.substring(0, 100)}...`,
        );
      }

      // Wait before retrying (exponential backoff)
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }

  const jsonlText = await response!.text();
  if (!jsonlText.trim()) {
    return { count: 0, data: [] };
  }

  const jsonlLines = jsonlText.trim().split("\n");
  const results = jsonlLines
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        console.error(`Error parsing JSONL line: ${error}`);
        return null;
      }
    })
    .filter(Boolean);

  // Update progress based on current progress + data parsing completion
  // Only update progress for operations that don't handle their own progress
  try {
    const adminOperationsService = (
      await import("../services/admin-operations.server")
    ).default;
    const { ShopifyBulk } = await import("./shopify-bulk.server");

    // Check if this operation type handles its own progress
    const operationHandlesOwnProgress =
      ShopifyBulk.shouldOperationHandleOwnProgress(
        operation.type as AdminOperationType,
      );

    if (!operationHandlesOwnProgress) {
      // Get current operation state to know the actual current progress
      const currentOperation = await adminOperationsService.getOperation(
        operation.id,
      );
      const currentProgress = currentOperation?.progress || 0;

      // Data parsing represents 10% of the total work (from 40% to 50%)
      const dataParsingProgress = Math.min(currentProgress + 10, 50); // Cap at 50% max for data parsing

      await adminOperationsService.updateOperation(operation.id, {
        progress: dataParsingProgress,
        data: {
          ...((operation.data as Record<string, any>) || {}),
          bulkDataDownloaded: true,
          bulkDataDownloadedAt: new Date().toISOString(),
          parsedResultsCount: results.length,
          previousProgress: currentProgress,
          dataParsingCompleted: true,
        },
      });
      console.log(
        `Updated operation ${operation.id} progress from ${currentProgress}% to ${dataParsingProgress}% after parsing ${results.length} results`,
      );
    } else {
      // For operations that handle their own progress, just update the data without touching progress
      await adminOperationsService.updateOperation(operation.id, {
        data: {
          ...((operation.data as Record<string, any>) || {}),
          bulkDataDownloaded: true,
          bulkDataDownloadedAt: new Date().toISOString(),
          parsedResultsCount: results.length,
          dataParsingCompleted: true,
        },
      });
      console.log(
        `Operation ${operation.id} handles own progress - only updated data after parsing ${results.length} results`,
      );
    }
  } catch (progressError) {
    console.error(
      "Failed to update progress after data parsing:",
      progressError,
    );
    // Don't fail the entire operation if progress update fails
  }

  switch (operation.type) {
    case AdminOperationType.EXPORT_PRODUCT_STANDARD: {
      // Process the results and generate a standard export file
      try {
        // Filter results and ensure they match our expected types
        const productRecords = results.filter(
          (record) =>
            isProductBulkResult(record) ||
            isProductVariantBulkResult(record) ||
            isMetafieldBulkResult(record),
        );

        // Create and upload the Excel file
        const { fileURL, fileName } = await generateExportExcelFile(
          admin,
          productRecords,
        );

        // Save to database for history
        const exportFile = await db.fileExport.create({
          data: {
            shop,
            filename: fileName,
            url: fileURL,
            type: "standard",
            automatic: false,
          },
        });

        return {
          count: productRecords.length,
          fileURL,
          exportFileId: exportFile.id,
        };
      } catch (error) {
        console.error("Error processing standard export results:", error);
        throw error;
      }
    }

    case AdminOperationType.PUBLICATION_PUBLISH_ALL_PRODUCTS: {
      // Extract products from the bulk operation results
      const productsToPublish = results.map((result) => ({
        id: result.id,
        handle: result.handle,
        title: result.title,
      }));

      if (productsToPublish.length > 0) {
        try {
          const publicationId = (operation.data as any)?.publicationId;
          if (!publicationId) {
            throw new Error("Publication ID not found in operation metadata");
          }

          const publishData = productsToPublish.map((product) => ({
            id: product.id,
            input: [
              {
                publicationId: renderShopifyId(publicationId, GID.PUBLICATION)
                  .gid,
              },
            ],
          }));

          const publishOperation = await ShopifyBulk.mutate(
            admin,
            operation.shop,
            BULK_MUTATION_PUBLISH,
            publishData,
            AdminOperationType.PUBLICATION_PUBLISH_PRODUCTS_EXECUTION,
            {
              metadata: {
                description: "Publish products to selected publication",
                parentOperationId: operation.id,
                publicationId,
              },
            },
          );

          return {
            count: productsToPublish.length,
            products: productsToPublish,
            publishOperation: publishOperation.id,
          };
        } catch (error) {
          console.error("Error starting publish operation:", error);
          throw error;
        }
      }

      return {
        count: productsToPublish.length,
        products: productsToPublish,
      };
    }

    case AdminOperationType.PUBLICATION_UNPUBLISH_ALL_PRODUCTS: {
      // Extract products from the bulk operation results
      // For unpublish operations, we get the publication data and extract the products
      const publicationData = results.find(
        (result) => result.id && result.id.includes("Publication"),
      );
      let productsToUnpublish: { id: string; handle: string; title: string }[] =
        [];

      if (publicationData && publicationData.products) {
        // If we have direct product data in the publication result
        productsToUnpublish = results
          .filter(
            (result) =>
              result.id && result.id.includes("Product") && result.__parentId,
          )
          .map((result) => ({
            id: result.id,
            handle: result.handle,
            title: result.title,
          }));
      } else {
        // If products are in separate result lines
        productsToUnpublish = results
          .filter((result) => result.id && result.id.includes("Product"))
          .map((result) => ({
            id: result.id,
            handle: result.handle,
            title: result.title,
          }));
      }

      if (productsToUnpublish.length > 0) {
        try {
          const publicationId = (operation.data as any)?.publicationId;
          if (!publicationId) {
            throw new Error("Publication ID not found in operation metadata");
          }

          const unpublishData = productsToUnpublish.map((product) => ({
            id: product.id,
            input: [
              {
                publicationId: renderShopifyId(publicationId, GID.PUBLICATION)
                  .gid,
              },
            ],
          }));

          const unpublishOperation = await ShopifyBulk.mutate(
            admin,
            operation.shop,
            BULK_MUTATION_UNPUBLISH,
            unpublishData,
            AdminOperationType.PUBLICATION_UNPUBLISH_PRODUCTS_EXECUTION,
            {
              metadata: {
                description: "Unpublish products from selected publication",
                parentOperationId: operation.id,
                publicationId,
              },
            },
          );

          return {
            count: productsToUnpublish.length,
            products: productsToUnpublish,
            unpublishOperation: unpublishOperation.id,
          };
        } catch (error) {
          console.error("Error starting unpublish operation:", error);
          throw error;
        }
      }

      return {
        count: productsToUnpublish.length,
        products: productsToUnpublish,
      };
    }

    case AdminOperationType.PUBLICATION_PUBLISH_PRODUCTS_EXECUTION: {
      return {
        count: results.length,
        data: results,
      };
    }

    case AdminOperationType.PUBLICATION_UNPUBLISH_PRODUCTS_EXECUTION: {
      return {
        count: results.length,
        data: results,
      };
    }

    case AdminOperationType.PUBLICATION_PUBLISH_ALL_COLLECTIONS: {
      const collectionsToPublish = results.map((result) => ({
        id: result.id,
        handle: result.handle,
        title: result.title,
      }));

      if (collectionsToPublish.length > 0) {
        const publicationId = (operation.data as any)?.publicationId;
        if (!publicationId) {
          throw new Error("Publication ID not found in operation metadata");
        }

        const publishData = collectionsToPublish.map((collection) => ({
          id: collection.id,
          input: [
            {
              publicationId: renderShopifyId(publicationId, GID.PUBLICATION)
                .gid,
            },
          ],
        }));

        const publishOperation = await ShopifyBulk.mutate(
          admin,
          operation.shop,
          BULK_MUTATION_PUBLISH,
          publishData,
          AdminOperationType.PUBLICATION_PUBLISH_COLLECTIONS_EXECUTION,
          {
            metadata: {
              description: "Publish collections to selected publication",
              parentOperationId: operation.id,
              publicationId,
            },
          },
        );

        return {
          count: collectionsToPublish.length,
          collections: collectionsToPublish,
          publishOperation: publishOperation.id,
        };
      }

      return {
        count: collectionsToPublish.length,
        collections: collectionsToPublish,
      };
    }

    case AdminOperationType.PUBLICATION_UNPUBLISH_ALL_COLLECTIONS: {
      const publicationData = results.find(
        (result) => result.id && result.id.includes("Publication"),
      );
      let collectionsToUnpublish: {
        id: string;
        handle: string;
        title: string;
      }[] = [];

      if (publicationData && publicationData.collections) {
        collectionsToUnpublish = results
          .filter(
            (result) =>
              result.id &&
              result.id.includes("Collection") &&
              result.__parentId,
          )
          .map((result) => ({
            id: result.id,
            handle: result.handle,
            title: result.title,
          }));
      } else {
        collectionsToUnpublish = results
          .filter((result) => result.id && result.id.includes("Collection"))
          .map((result) => ({
            id: result.id,
            handle: result.handle,
            title: result.title,
          }));
      }

      if (collectionsToUnpublish.length > 0) {
        const publicationId = (operation.data as any)?.publicationId;
        if (!publicationId) {
          throw new Error("Publication ID not found in operation metadata");
        }

        const unpublishData = collectionsToUnpublish.map((collection) => ({
          id: collection.id,
          input: [
            {
              publicationId: renderShopifyId(publicationId, GID.PUBLICATION)
                .gid,
            },
          ],
        }));

        const unpublishOperation = await ShopifyBulk.mutate(
          admin,
          operation.shop,
          BULK_MUTATION_UNPUBLISH,
          unpublishData,
          AdminOperationType.PUBLICATION_UNPUBLISH_COLLECTIONS_EXECUTION,
          {
            metadata: {
              description: "Unpublish collections from selected publication",
              parentOperationId: operation.id,
              publicationId,
            },
          },
        );

        return {
          count: collectionsToUnpublish.length,
          collections: collectionsToUnpublish,
          unpublishOperation: unpublishOperation.id,
        };
      }

      return {
        count: collectionsToUnpublish.length,
        collections: collectionsToUnpublish,
      };
    }

    case AdminOperationType.PUBLICATION_PUBLISH_COLLECTIONS_EXECUTION: {
      return {
        count: results.length,
        data: results,
      };
    }

    case AdminOperationType.PUBLICATION_UNPUBLISH_COLLECTIONS_EXECUTION: {
      return {
        count: results.length,
        data: results,
      };
    }

    case AdminOperationType.ABANDONED_CHECKOUTS_SYNC: {
      const abandonedCheckouts = results.filter(isAbandonedCheckout);
      const lineItems = results.filter(isAbandonedCheckoutLineItem);

      if (abandonedCheckouts.length > 0) {
        try {
          // Group line items by their parent checkout ID with proper typing
          const lineItemsByCheckout = lineItems.reduce(
            (
              acc: Record<string, ProcessedLineItem[]>,
              item: AbandonedCheckoutLineItemBulkResult,
            ) => {
              const parentId = item.__parentId;
              if (!acc[parentId]) {
                acc[parentId] = [];
              }
              acc[parentId].push({
                id: item.id,
                title: item.title,
                quantity: item.quantity,
                variant: item.variant
                  ? {
                      id: item.variant.id,
                      title: item.variant.title,
                      product: item.variant.product
                        ? {
                            id: item.variant.product.id,
                            title: item.variant.product.title,
                            handle: item.variant.product.handle,
                          }
                        : null,
                    }
                  : null,
              });
              return acc;
            },
            {},
          );

          // Prepare abandoned checkout data for database insertion with proper typing
          const checkoutData: ProcessedAbandonedCheckout[] =
            abandonedCheckouts.map((checkout: AbandonedCheckoutBulkResult) => {
              // No actual token available from Shopify bulk
              const checkoutToken = null;

              // Get phone number from customer or fallback to shipping/billing address
              let phone =
                checkout.customer?.defaultPhoneNumber?.phoneNumber || null;
              if (!phone) {
                phone =
                  checkout.shippingAddress?.phone ||
                  checkout.billingAddress?.phone ||
                  null;
              }

              return {
                checkoutId: checkout.id,
                checkoutToken: checkoutToken,
                shop: operation.shop,
                email:
                  checkout.customer?.defaultEmailAddress?.emailAddress || null,
                phone: phone,
                totalPrice: checkout.totalPriceSet?.shopMoney?.amount || "0",
                subtotalPrice:
                  checkout.subtotalPriceSet?.shopMoney?.amount || "0",
                lineItems: lineItemsByCheckout[checkout.id] || [],
                shippingAddress: checkout.shippingAddress,
                billingAddress: checkout.billingAddress,
                abandonedAt: new Date(checkout.createdAt),
                updatedAt: new Date(checkout.updatedAt),
              };
            });

          // Use centralized utility to handle duplicates
          const upsertPromises = checkoutData.map(
            (data: ProcessedAbandonedCheckout) => {
              return upsertAbandonedCheckout({
                shop: data.shop,
                checkoutId: data.checkoutId,
                checkoutToken: data.checkoutToken,
                email: data.email,
                phone: data.phone,
                totalPrice: data.totalPrice,
                subtotalPrice: data.subtotalPrice,
                lineItems: data.lineItems,
                shippingAddress: data.shippingAddress,
                billingAddress: data.billingAddress,
                abandonedAt: data.abandonedAt,
                source: "shopify",
                isValid: true, // Bulk operation results are already confirmed abandoned checkouts
              });
            },
          );

          await Promise.all(upsertPromises);

          return {
            count: abandonedCheckouts.length,
            synced: checkoutData.length,
            abandonedCheckouts: checkoutData,
            lineItemsProcessed: lineItems.length,
          };
        } catch (error) {
          console.error("Error syncing abandoned checkouts:", error);
          throw error;
        }
      }

      return {
        count: 0,
        synced: 0,
        abandonedCheckouts: [],
        lineItemsProcessed: 0,
      };
    }

    case AdminOperationType.INVENTORY_GET_ALL_ITEMS: {
      // In bulk operations, results are flattened - we need to reconstruct the relationships
      // Separate products, variants, and inventory levels
      const products = results.filter(
        (result) =>
          result.id &&
          result.id.includes("Product/") &&
          !result.id.includes("ProductVariant/"),
      );
      const variants = results.filter(
        (result) => result.id && result.id.includes("ProductVariant/"),
      );
      const inventoryLevels = results.filter(
        (result) => result.id && result.id.includes("InventoryLevel/"),
      );

      try {
        const locationIds = (operation.data as any)?.locationIds;
        const activate = (operation.data as any)?.activate;

        if (!locationIds || !Array.isArray(locationIds)) {
          throw new Error("Location IDs not found in operation metadata");
        }

        // Extract inventory item IDs from all sources
        const inventoryItemIds = new Set<string>();

        // Method 1: From variants with direct inventory item data
        variants.forEach((variant: any) => {
          if (variant.inventoryItem?.id && variant.inventoryItem?.tracked) {
            inventoryItemIds.add(variant.inventoryItem.id);
          }
        });

        // Method 2: From inventory levels (extract inventory item ID from the ID string)
        inventoryLevels.forEach((level: any) => {
          const match = level.id.match(/inventory_item_id=(\d+)/);
          if (match) {
            const inventoryItemId = `gid://shopify/InventoryItem/${match[1]}`;
            inventoryItemIds.add(inventoryItemId);
          }
        });

        // Method 3: Look for inventory item objects directly in results
        const inventoryItems = results.filter(
          (result) => result.id && result.id.includes("InventoryItem/"),
        );
        inventoryItems.forEach((item: any) => {
          if (item.tracked) {
            inventoryItemIds.add(item.id);
          }
        });

        if (inventoryItemIds.size > 0) {
          // Prepare data for sequential execution
          const sequentialData = Array.from(inventoryItemIds).map(
            (inventoryItemId) => ({
              inventoryItemId: inventoryItemId,
              inventoryItemUpdates: locationIds.map((locationId: string) => ({
                locationId: locationId,
                activate: activate,
              })),
            }),
          );

          // Start the sequential operation asynchronously (don't await it)
          ShopifyBulk.executeSequential(
            admin,
            operation.shop,
            INVENTORY_BULK_TOGGLE_ACTIVATION,
            sequentialData,
            AdminOperationType.INVENTORY_BULK_TOGGLE_ACTIVATION,
            {
              metadata: {
                description: `${activate ? "Activate" : "Deactivate"} inventory items at selected locations`,
                parentOperationId: operation.id,
                locationIds,
                activate,
                inventoryItemsCount: inventoryItemIds.size,
                totalAdjustments: inventoryItemIds.size * locationIds.length,
              },
              batchSize: 10,
              delayBetweenBatches: 100,
            },
          ).catch((error) => {
            console.error("Error in sequential operation:", error);
          });

          return {
            count: results.length,
            products: products.length,
            variants: variants.length,
            inventoryLevels: inventoryLevels.length,
            inventoryItemsToProcess: inventoryItemIds.size,
            totalAdjustments: inventoryItemIds.size * locationIds.length,
            message: `Started sequential processing of ${inventoryItemIds.size} inventory items`,
          };
        }
      } catch (error) {
        console.error("Error starting inventory toggle operation:", error);
        throw error;
      }

      return {
        count: results.length,
        products: products.length,
        variants: variants.length,
        inventoryLevels: inventoryLevels.length,
        inventoryItemsToProcess: 0,
        message: "No inventory items found to process",
      };
    }

    case AdminOperationType.INVENTORY_BULK_TOGGLE_ACTIVATION: {
      // Process the results of the inventory bulk toggle activation
      const inventoryLevels = results.filter(
        (result) => result.inventoryItem && result.location,
      );

      return {
        count: inventoryLevels.length,
        inventoryLevels: inventoryLevels,
        message: `Successfully processed ${inventoryLevels.length} inventory level changes`,
      };
    }

    case AdminOperationType.PACKAGE_PROTECTION_BULK_FULFILLMENT: {
      // Reconstruct hierarchical order data from flattened bulk results
      const reconstructedOrders =
        await reconstructOrdersFromBulkResults(results);

      let processedCount = 0;
      let errorCount = 0;
      let skippedCount = 0;
      const errors: string[] = [];

      // Get shop settings to get package protection configuration
      const settings = await getShopSettings(shop);
      const packageProtection = settings?.packageProtection;

      if (!packageProtection?.enabled || !packageProtection.productId) {
        throw new Error("Package protection not configured or disabled");
      }

      // Process each reconstructed order
      for (const order of reconstructedOrders) {
        try {
          const result = await processPackageProtectionOrder(
            admin,
            order,
            packageProtection.productId,
          );
          if (result.processed) {
            processedCount++;
          } else {
            skippedCount++;
          }
        } catch (error) {
          errorCount++;
          errors.push(
            `Order ${order.name || order.id}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }

      return {
        count: reconstructedOrders.length,
        processed: processedCount,
        skipped: skippedCount,
        errors: errorCount,
        errorDetails: errors,
        data: reconstructedOrders.map((order) => ({
          id: order.id,
          name: order.name,
          status: order.displayFulfillmentStatus,
        })),
      };
    }

    case AdminOperationType.TRANSLATION_SYNC_RESOURCES: {
      // Process translatable resources from bulk operation
      try {
        const translatableResources = results.filter(
          (result) => result.resourceId && result.translatableContent,
        );

        let processedCount = 0;
        if (translatableResources.length > 0) {
          // Process the resources using the translation service
          const operationData = {
            ...(operation.data as any),
            operationId: operation.id, // Pass operation ID for progress tracking
          };

          processedCount = await translationService.processBulkSyncResults(
            shop,
            translatableResources,
            operationData,
            admin, // Pass admin context for metaobject type fetching
          );
        }

        // Get operation metadata for response
        const operationMetadata = operation.data as any;
        const { currentResourceType, allResourceTypes } = operationMetadata;

        return {
          count: translatableResources.length,
          processed: processedCount,
          message: `Successfully processed ${processedCount} translatable resources for ${currentResourceType}`,
          sequenceInfo: {
            currentResourceType,
            allResourceTypes,
          },
        };
      } catch (error) {
        console.error("Error processing translation sync results:", error);
        throw error;
      }
    }

    case AdminOperationType.TRANSLATION_CREATE_ENTRIES: {
      // Process translation creation results
      try {
        const translationResults = results.filter(
          (result) => result.translations || result.userErrors,
        );

        const successCount = translationResults.filter(
          (result) => result.translations && result.translations.length > 0,
        ).length;

        const errorCount = translationResults.filter(
          (result) => result.userErrors && result.userErrors.length > 0,
        ).length;

        // Update translation entries as completed
        if (successCount > 0) {
          await translationService.markTranslationsAsCompleted(
            shop,
            operation.data as any,
          );
        }

        return {
          count: translationResults.length,
          successful: successCount,
          errors: errorCount,
          message: `Translation creation completed: ${successCount} successful, ${errorCount} errors`,
        };
      } catch (error) {
        console.error("Error processing translation creation results:", error);
        throw error;
      }
    }

    case AdminOperationType.OKENDO_RECOVERY_GET_ALL_PRODUCTS: {
      // Process Okendo review CSV and match with current products
      try {
        const products = results.filter(
          (result) => result.id && result.id.includes("Product"),
        );
        const csvContent = (operation.data as any)?.csvContent;
        const fileName =
          (operation.data as any)?.fileName || "okendo-reviews-corrected.csv";

        if (!csvContent) {
          throw new Error("CSV content not found in operation metadata");
        }

        if (products.length === 0) {
          throw new Error("No products found in store");
        }

        // Process CSV and match products
        const { outputCSV, unmatchedCSV, stats } = await processOkendoCSV(
          csvContent,
          products,
        );

        // Upload the matched CSV to Shopify
        const csvBlob = new Blob([outputCSV], { type: "text/csv" });
        const csvFile = new File([csvBlob], fileName, { type: "text/csv" });
        const fileURL = await ShopifyMedia.upload(admin, csvFile, {
          contentType: "text/csv",
        });

        // Upload the unmatched CSV to Shopify
        const unmatchedFileName = fileName.replace(".csv", "-unmatched.csv");
        const unmatchedBlob = new Blob([unmatchedCSV], { type: "text/csv" });
        const unmatchedFile = new File([unmatchedBlob], unmatchedFileName, {
          type: "text/csv",
        });
        const unmatchedFileURL = await ShopifyMedia.upload(
          admin,
          unmatchedFile,
          {
            contentType: "text/csv",
          },
        );

        return {
          count: products.length,
          stats,
          fileURL,
          fileName,
          unmatchedFileURL,
          unmatchedFileName,
          message: `Successfully matched ${stats.matched} of ${stats.failed} failed reviews`,
        };
      } catch (error) {
        console.error("Error processing Okendo recovery:", error);
        throw error;
      }
    }

    case AdminOperationType.PRICE_SYNC: {
      // Process price sync results - pass the raw JSONL text
      const { PriceSyncBulkHandler } = await import(
        "./bulk-handlers/price-sync.server"
      );
      await PriceSyncBulkHandler.processBulkResults(operation, jsonlText);

      // Return the raw data for further processing
      return {
        count: results.length,
        data: results,
      };
    }

    case AdminOperationType.PRICE_UPDATE: {
      // For price update operations, we process the product query results
      // The actual filtering and mutation happens in the bulk handler
      const products = [];
      const productMap = new Map();

      // Parse JSONL to extract products and variants
      for (const item of results) {
        if (item.id?.includes("/Product/") && !item.__parentId) {
          productMap.set(item.id, item);
          products.push(item);
        } else if (item.id?.includes("/ProductVariant/")) {
          const product = productMap.get(item.__parentId);
          if (product) {
            if (!product.variants) product.variants = [];
            product.variants.push(item);
          }
        } else if (item.id?.includes("/Collection/") && item.__parentId) {
          const product = productMap.get(item.__parentId);
          if (product) {
            if (!product.collections) product.collections = [];
            product.collections.push(item);
          }
        }
      }

      return {
        count: products.length,
        data: products,
      };
    }

    default:
      return {
        count: results.length,
        data: results,
      };
  }
}

/**
 * Process Okendo CSV and match reviews with current products
 * Only processes FAILED reviews from Okendo import results
 */
async function processOkendoCSV(
  csvContent: string,
  products: any[],
): Promise<{
  outputCSV: string;
  unmatchedCSV: string;
  stats: {
    total: number;
    failed: number;
    matched: number;
    siteReview: number;
    exactSku: number;
    exactHandle: number;
    partialSku: number;
    normalizedName: number;
    wordMatch: number;
    fuzzyName: number;
    unmatched: number;
  };
}> {
  const lines = csvContent.split("\n").filter((line) => line.trim());
  if (lines.length === 0) {
    throw new Error("Empty CSV file");
  }

  const headers = parseCSVLine(lines[0]);
  const allReviews: Record<string, string>[] = [];

  // Parse CSV
  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    if (values.length !== headers.length) continue;

    const review: Record<string, string> = {};
    headers.forEach((header, index) => {
      review[header] = values[index] || "";
    });
    allReviews.push(review);
  }

  // Filter for ONLY failed reviews (where okendoReviewImportStatus contains "Failed")
  const failedReviews = allReviews.filter((review) => {
    const status = review.okendoReviewImportStatus || "";
    return status.toLowerCase().includes("failed");
  });

  if (failedReviews.length === 0) {
    throw new Error(
      "No failed reviews found in CSV. All reviews have already been imported successfully.",
    );
  }

  // Match each FAILED review
  const stats = {
    total: allReviews.length,
    failed: failedReviews.length,
    matched: 0,
    siteReview: 0,
    exactSku: 0,
    exactHandle: 0,
    partialSku: 0,
    normalizedName: 0,
    wordMatch: 0,
    fuzzyName: 0,
    unmatched: 0,
  };

  const correctedReviews: Record<string, string>[] = [];
  const unmatchedReviews: Record<string, string>[] = [];

  for (const review of failedReviews) {
    // Special case: Site-level reviews (not product-specific)
    const reviewHandle = review.handle
      ? review.handle.trim().toLowerCase()
      : "";
    if (reviewHandle === "the.million.roses-site-reviews") {
      // Set productId to "site_review" for Okendo site-level review import
      review.productId = "site_review";
      review.handle = reviewHandle;
      // Clear product-specific fields since this is a site review
      review.sku = "";
      review.variantId = "";

      stats.matched++;
      stats.siteReview++;
      correctedReviews.push(review);
      continue; // Skip product matching for site reviews
    }

    // Regular product matching
    const match = matchReviewToProduct(review, products);

    if (match.type !== "unmatched") {
      // Update with matched product data
      review.productId = match.productId || review.productId;
      review.sku = match.sku || review.sku;
      review.handle = match.handle || review.handle;
      review.variantId = match.variantId || review.variantId;

      stats.matched++;

      // Only add successfully matched reviews to output
      correctedReviews.push(review);
    } else {
      // Collect unmatched reviews
      unmatchedReviews.push(review);
    }

    // Track stats for all reviews
    if (match.type === "exact-sku") stats.exactSku++;
    else if (match.type === "exact-handle") stats.exactHandle++;
    else if (match.type === "partial-sku") stats.partialSku++;
    else if (match.type === "normalized-name") stats.normalizedName++;
    else if (match.type === "word-match") stats.wordMatch++;
    else if (match.type === "fuzzy-name") stats.fuzzyName++;
    else stats.unmatched++;
  }

  // Generate output CSV with ONLY Okendo required fields (exact format)
  const okendoHeaders = [
    "name",
    "body",
    "dateCreated",
    "email",
    "handle",
    "productId",
    "imageUrls",
    "isApproved",
    "rating",
    "reply",
    "replyDateCreated",
    "sku",
    "title",
    "videoUrls",
    "isVerifiedBuyer",
    "variantId",
    "countryCode",
  ];

  // Map corrected reviews to Okendo format only
  const okendoReviews = correctedReviews.map((review) => {
    const okendoReview: Record<string, string> = {};
    okendoHeaders.forEach((header) => {
      okendoReview[header] = review[header] || "";
    });
    return okendoReview;
  });

  const outputCSV = generateCSV(okendoHeaders, okendoReviews);

  // Generate unmatched reviews CSV with same format
  const unmatchedOkendoReviews = unmatchedReviews.map((review) => {
    const okendoReview: Record<string, string> = {};
    okendoHeaders.forEach((header) => {
      okendoReview[header] = review[header] || "";
    });
    return okendoReview;
  });

  const unmatchedCSV = generateCSV(okendoHeaders, unmatchedOkendoReviews);

  return { outputCSV, unmatchedCSV, stats };
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result.map((field) => field.trim());
}

function generateCSV(
  headers: string[],
  rows: Record<string, string>[],
): string {
  const escapedHeaders = headers.map((h) => `"${h}"`).join(",");
  const csvRows = rows.map((row) => {
    return headers
      .map((header) => {
        const value = row[header] || "";
        return `"${value.replace(/"/g, '""')}"`;
      })
      .join(",");
  });
  return [escapedHeaders, ...csvRows].join("\n");
}

function matchReviewToProduct(
  review: Record<string, string>,
  products: any[],
): {
  type:
    | "exact-sku"
    | "exact-handle"
    | "fuzzy-name"
    | "partial-sku"
    | "normalized-name"
    | "word-match"
    | "unmatched";
  confidence: number;
  productId?: string;
  handle?: string;
  sku?: string;
  variantId?: string;
} {
  const oldSku = review.sku ? review.sku.trim().toLowerCase() : undefined;
  const oldHandle = review.handle
    ? review.handle.trim().toLowerCase()
    : undefined;
  const oldProductName = review.productName
    ? review.productName.trim().toLowerCase()
    : undefined;
  const oldTitle = review.title ? review.title.trim().toLowerCase() : undefined; // Product title from review

  // Use title if productName is not available
  const searchName = oldProductName || oldTitle;

  // Strategy 1: Exact SKU match
  if (oldSku) {
    for (const product of products) {
      if (!product.id) continue;

      const variants = (product.variants?.edges || []).map((e: any) => e.node);
      for (const variant of variants) {
        if (variant.sku && variant.sku.toLowerCase() === oldSku && variant.id) {
          return {
            type: "exact-sku",
            confidence: 1.0,
            productId: product.id.replace("gid://shopify/Product/", ""),
            handle: product.handle || "",
            sku: variant.sku,
            variantId: variant.id.replace("gid://shopify/ProductVariant/", ""),
          };
        }
      }
    }
  }

  // Strategy 2: Exact handle match
  if (oldHandle) {
    const matchedProduct = products.find(
      (p) => p.id && p.handle?.toLowerCase() === oldHandle,
    );
    if (matchedProduct) {
      const firstVariant = matchedProduct.variants?.edges[0]?.node;
      return {
        type: "exact-handle",
        confidence: 1.0,
        productId: matchedProduct.id.replace("gid://shopify/Product/", ""),
        handle: matchedProduct.handle || "",
        sku: firstVariant?.sku || "",
        variantId: firstVariant?.id
          ? firstVariant.id.replace("gid://shopify/ProductVariant/", "")
          : "",
      };
    }
  }

  // Strategy 3: Partial SKU match (contains or is contained by)
  if (oldSku && oldSku.length > 3) {
    for (const product of products) {
      if (!product.id) continue;

      const variants = (product.variants?.edges || []).map((e: any) => e.node);
      for (const variant of variants) {
        if (variant.sku && variant.id) {
          const variantSkuLower = variant.sku.toLowerCase();
          // Check if one SKU contains the other (for cases like "SKU-123" vs "123")
          if (
            variantSkuLower.includes(oldSku) ||
            oldSku.includes(variantSkuLower)
          ) {
            return {
              type: "partial-sku",
              confidence: 0.9,
              productId: product.id.replace("gid://shopify/Product/", ""),
              handle: product.handle || "",
              sku: variant.sku,
              variantId: variant.id.replace(
                "gid://shopify/ProductVariant/",
                "",
              ),
            };
          }
        }
      }
    }
  }

  // Strategy 4: Normalized name matching (remove special chars, extra spaces)
  if (searchName) {
    const normalizedOld = normalizeProductName(searchName);

    for (const product of products) {
      if (!product.title || !product.id) continue;

      const normalizedNew = normalizeProductName(product.title.toLowerCase());

      // Exact match after normalization
      if (normalizedOld === normalizedNew) {
        const firstVariant = product.variants?.edges[0]?.node;
        return {
          type: "normalized-name",
          confidence: 0.95,
          productId: product.id.replace("gid://shopify/Product/", ""),
          handle: product.handle || "",
          sku: firstVariant?.sku || "",
          variantId: firstVariant?.id
            ? firstVariant.id.replace("gid://shopify/ProductVariant/", "")
            : "",
        };
      }
    }
  }

  // Strategy 5: Word-based matching (count common significant words)
  if (searchName && searchName.length > 5) {
    let bestMatch: any = null;
    let bestScore = 0;
    const threshold = 0.6; // At least 60% of words must match

    const searchWords = getSignificantWords(searchName);
    if (searchWords.length >= 2) {
      for (const product of products) {
        if (!product.title || !product.id) continue;

        const productWords = getSignificantWords(product.title.toLowerCase());
        if (productWords.length >= 2) {
          const score = calculateWordMatchScore(searchWords, productWords);
          if (score > bestScore && score >= threshold) {
            bestScore = score;
            bestMatch = product;
          }
        }
      }

      if (bestMatch && bestMatch.id) {
        const firstVariant = bestMatch.variants?.edges[0]?.node;
        return {
          type: "word-match",
          confidence: bestScore,
          productId: bestMatch.id.replace("gid://shopify/Product/", ""),
          handle: bestMatch.handle || "",
          sku: firstVariant?.sku || "",
          variantId: firstVariant?.id
            ? firstVariant.id.replace("gid://shopify/ProductVariant/", "")
            : "",
        };
      }
    }
  }

  // Strategy 6: Fuzzy product name match (lowered threshold from 0.65 to 0.50 for maximum coverage)
  if (searchName) {
    let bestMatch: any = null;
    let bestScore = 0;
    const threshold = 0.5; // Lowered from 0.65 to 0.50 to catch more matches

    for (const product of products) {
      if (!product.title) continue;

      const score = stringSimilarity(searchName, product.title.toLowerCase());
      if (score > bestScore && score >= threshold) {
        bestScore = score;
        bestMatch = product;
      }
    }

    if (bestMatch && bestMatch.id) {
      const firstVariant = bestMatch.variants?.edges[0]?.node;
      return {
        type: "fuzzy-name",
        confidence: bestScore,
        productId: bestMatch.id.replace("gid://shopify/Product/", ""),
        handle: bestMatch.handle || "",
        sku: firstVariant?.sku || "",
        variantId: firstVariant?.id
          ? firstVariant.id.replace("gid://shopify/ProductVariant/", "")
          : "",
      };
    }
  }

  return { type: "unmatched", confidence: 0 };
}

/**
 * Extract significant words (remove common words, short words, numbers only)
 */
function getSignificantWords(text: string): string[] {
  const commonWords = new Set([
    "the",
    "a",
    "an",
    "and",
    "or",
    "but",
    "in",
    "on",
    "at",
    "to",
    "for",
    "of",
    "with",
    "by",
    "from",
    "up",
    "about",
    "into",
    "through",
    "during",
  ]);

  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ") // Remove special chars
    .split(/\s+/)
    .filter((word) => {
      return (
        word.length >= 3 && // At least 3 characters
        !commonWords.has(word) && // Not a common word
        !/^\d+$/.test(word)
      ); // Not just numbers
    });
}

/**
 * Calculate word match score (Jaccard similarity)
 */
function calculateWordMatchScore(words1: string[], words2: string[]): number {
  const set1 = new Set(words1);
  const set2 = new Set(words2);

  const intersection = new Set([...set1].filter((x) => set2.has(x)));
  const union = new Set([...set1, ...set2]);

  return union.size === 0 ? 0 : intersection.size / union.size;
}

/**
 * Normalize product name for better matching
 * Removes special characters, extra spaces, and common variations
 */
function normalizeProductName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\w\s]/g, " ") // Replace special chars with space
    .replace(/\s+/g, " ") // Collapse multiple spaces
    .trim();
}

function stringSimilarity(str1: string, str2: string): number {
  const s1 = str1.toLowerCase();
  const s2 = str2.toLowerCase();
  const costs: number[] = [];

  for (let i = 0; i <= s1.length; i++) {
    let lastValue = i;
    for (let j = 0; j <= s2.length; j++) {
      if (i === 0) {
        costs[j] = j;
      } else if (j > 0) {
        let newValue = costs[j - 1];
        if (s1.charAt(i - 1) !== s2.charAt(j - 1)) {
          newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
        }
        costs[j - 1] = lastValue;
        lastValue = newValue;
      }
    }
    if (i > 0) {
      costs[s2.length] = lastValue;
    }
  }

  const maxLength = Math.max(s1.length, s2.length);
  return maxLength === 0 ? 1 : 1 - costs[s2.length] / maxLength;
}

/**
 * Generate a standard export Excel file from product records
 * @param admin - Shopify Admin API context
 * @param productRecords - Product records from bulk operation
 * @returns Object containing the file URL and name
 */
async function generateExportExcelFile(
  admin: AdminApiContextWithoutRest,
  productRecords: any[],
): Promise<{ fileURL: string; fileName: string }> {
  const ExcelJS = await import("exceljs");

  // Extract headers from product records
  const headerSet = new Set<string>();

  productRecords.forEach((record) => {
    Object.keys(record).forEach((key) => {
      switch (key.toLowerCase()) {
        case "seo":
          headerSet.add("seo.title");
          headerSet.add("seo.description");
          break;
        case "inventoryitem":
          headerSet.add("inventoryItem.tracked");
          headerSet.add("inventoryItem.requiresShipping");
          headerSet.add("inventoryItem.unitCost.amount");
          break;
        default:
          headerSet.add(key);
      }
    });
  });

  const headers = Array.from(headerSet);

  // Create workbook and worksheet
  const workbook = new ExcelJS.default.Workbook();
  const sheet = workbook.addWorksheet("Products");
  sheet.addRow(headers);

  // Process products and add to sheet
  for (let record of productRecords) {
    if (record.title === "Default Title") continue;

    let primaryRecord = record;
    if (record.id.startsWith("gid://shopify/ProductVariant/")) {
      const parent = record.__parentId;
      const parentRecord = productRecords.find((r) => r.id === parent);
      if (parentRecord) {
        primaryRecord = parentRecord;
      }
    }

    if (record.hasOnlyDefaultVariant) {
      const id = record.id;
      const variant = productRecords.find(
        (r) =>
          r.__parentId === id &&
          r.id.startsWith("gid://shopify/ProductVariant/"),
      );

      if (variant) {
        // Merge variant data with product data for default variants
        for (const key in variant) {
          if (key == undefined || key == "undefined") continue;
          if (!record?.[key]) {
            record = {
              ...record,
              [key]: variant[key] || primaryRecord[key] || "",
            };
          }
        }
      }
    }

    const row = headers.map((header) => {
      if (header === "options") {
        if (record?.options?.length > 0) {
          return record.options
            .map((option: { name: string; values: string[] }) => {
              return `${option.name}: ${option.values.join(", ")}`;
            })
            .join(" | ");
        }
        const options: string =
          primaryRecord.options
            ?.map(
              (option: { name: string; values: string[] }) =>
                `${option.name}: ${option.values.join(", ")}`,
            )
            .join(" | ") || "";
        return options;
      }

      if (header === "tags") {
        if (record.tags?.length === 0) {
          return record.tags?.join(", ");
        }
        return primaryRecord.tags?.join(", ");
      }

      if (header.includes(".")) {
        const [key, subKey] = header.split(".");
        if (key === "seo") {
          if (record.seo?.[subKey]) {
            return record.seo?.[subKey];
          }
          return primaryRecord.seo?.[subKey] ?? "";
        }

        if (key === "inventoryItem") {
          if (subKey === "unitCost") {
            if (record.inventoryItem?.unitCost?.amount) {
              return `${record.inventoryItem?.unitCost?.amount || ""}${record.inventoryItem?.unitCost?.currencyCode || ""}`;
            }
            return `${primaryRecord.inventoryItem?.unitCost?.amount || ""}${primaryRecord.inventoryItem?.unitCost?.currencyCode || ""}`;
          }

          if (record.inventoryItem?.[subKey]) {
            return record.inventoryItem?.[subKey];
          }
          return primaryRecord?.inventoryItem?.[subKey] ?? "";
        }
      }

      if (header === "productCategory") {
        if (record.productCategory?.productTaxonomyNode?.fullName) {
          return record.productCategory?.productTaxonomyNode?.fullName;
        }
        return (
          primaryRecord.productCategory?.productTaxonomyNode?.fullName ?? ""
        );
      }

      if (header === "createdAt" || header === "updatedAt") {
        return record[header];
      }

      if (header === "title") {
        return record.title;
      }

      return record?.[header] || primaryRecord?.[header] || "";
    });

    sheet.addRow(row);
  }

  // Generate buffer and create file
  const buffer = await workbook.xlsx.writeBuffer();

  // Format the date in a more human-readable format
  const now = new Date();
  const formattedDate = now.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const formattedTime = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  // Create a more descriptive and human-readable filename
  const fileName = `TMR Standard Product Export (${formattedDate} at ${formattedTime}).xlsx`;

  const file = new File([buffer], fileName, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  if (!file) {
    throw new Error("Failed to create Excel file");
  }

  // Upload file to Shopify using ShopifyMedia
  const fileURL = await ShopifyMedia.upload(admin, file, {
    contentType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  if (!fileURL) {
    throw new Error("Failed to upload file to Shopify");
  }

  return { fileURL, fileName };
}

/**
 * Process package protection fulfillment for a single order
 * @param admin - Shopify Admin API context
 * @param order - Order object with fulfillment orders and line items
 * @param packageProtectionProductId - ID of the package protection product
 * @returns Processing result indicating if order was processed or skipped
 */
async function processPackageProtectionOrder(
  admin: AdminApiContextWithoutRest,
  order: any,
  packageProtectionProductId: string,
): Promise<{ processed: boolean; reason?: string }> {
  const fulfillmentOrders = order.fulfillmentOrders.edges.map(
    (edge: any) => edge.node,
  );

  // Separate package protection fulfillment orders from regular fulfillment orders
  const packageProtectionFulfillmentOrders = fulfillmentOrders.filter(
    (fo: any) => {
      const lineItems = fo.lineItems.edges.map((edge: any) => edge.node);
      return lineItems.some(
        (item: any) => item.variant?.product?.id === packageProtectionProductId,
      );
    },
  );

  const regularFulfillmentOrders = fulfillmentOrders.filter((fo: any) => {
    const lineItems = fo.lineItems.edges.map((edge: any) => edge.node);
    return !lineItems.some(
      (item: any) => item.variant?.product?.id === packageProtectionProductId,
    );
  });

  // Skip if no package protection fulfillment orders
  if (packageProtectionFulfillmentOrders.length === 0) {
    return { processed: false, reason: "No package protection items found" };
  }

  // Check if all regular fulfillment orders are fulfilled (status: CLOSED)
  const allRegularFulfillmentOrdersFulfilled = regularFulfillmentOrders.every(
    (fo: any) => fo.status === "CLOSED",
  );

  // Check if package protection fulfillment orders need fulfillment (status: OPEN and have remaining quantity)
  const packageProtectionNeedsFulfillment =
    packageProtectionFulfillmentOrders.some((fo: any) => {
      if (fo.status !== "OPEN") return false;
      const lineItems = fo.lineItems.edges.map((edge: any) => edge.node);
      return lineItems.some((item: any) => item.remainingQuantity > 0);
    });

  // Only fulfill package protection if all regular items are fulfilled and package protection needs fulfillment
  if (
    allRegularFulfillmentOrdersFulfilled &&
    packageProtectionNeedsFulfillment
  ) {
    // Create fulfillment for package protection items
    const fulfillmentOrdersToFulfill =
      packageProtectionFulfillmentOrders.filter(
        (fo: any) => fo.status === "OPEN",
      );

    for (const fulfillmentOrder of fulfillmentOrdersToFulfill) {
      const lineItems = fulfillmentOrder.lineItems.edges
        .map((edge: any) => edge.node)
        .filter((item: any) => item.remainingQuantity > 0)
        .map((item: any) => ({
          id: item.id,
          quantity: item.remainingQuantity,
        }));

      if (lineItems.length > 0) {
        const fulfillmentResponse = await GraphQL.execute<
          CreateFulfillmentMutation,
          CreateFulfillmentMutationVariables
        >(admin, CREATE_FULFILLMENT, {
          variables: {
            fulfillment: {
              lineItemsByFulfillmentOrder: [
                {
                  fulfillmentOrderId: fulfillmentOrder.id,
                  fulfillmentOrderLineItems: lineItems,
                },
              ],
            },
          },
        });

        if (fulfillmentResponse?.fulfillmentCreate?.userErrors?.length) {
          throw new Error(
            `Failed to create package protection fulfillment: ${fulfillmentResponse.fulfillmentCreate.userErrors.map((e: any) => e.message).join(", ")}`,
          );
        }
      }
    }

    return { processed: true, reason: "Package protection items fulfilled" };
  } else {
    return {
      processed: false,
      reason: `Not ready: regular fulfilled=${allRegularFulfillmentOrdersFulfilled}, protection needs=${packageProtectionNeedsFulfillment}`,
    };
  }
}

/**
 * Reconstruct hierarchical order data from flattened bulk operation results
 * @param results - Flattened bulk operation results
 * @returns Array of reconstructed order objects with nested fulfillment orders and line items
 */
async function reconstructOrdersFromBulkResults(
  results: any[],
): Promise<any[]> {
  const orders = results.filter(
    (record) => record.id?.includes("Order") && !record.__parentId,
  );
  const fulfillmentOrders = results.filter((record) =>
    record.id?.includes("FulfillmentOrder"),
  );
  const lineItems = results.filter((record) =>
    record.id?.includes("FulfillmentOrderLineItem"),
  );

  return orders.map((order) => {
    // Find fulfillment orders for this order
    const orderFulfillmentOrders = fulfillmentOrders
      .filter((fo) => fo.__parentId === order.id)
      .map((fo) => {
        // Find line items for this fulfillment order
        const foLineItems = lineItems
          .filter((li) => li.__parentId === fo.id)
          .map((li) => ({
            node: {
              id: li.id,
              totalQuantity: li.totalQuantity,
              remainingQuantity: li.remainingQuantity,
              variant: li.variant,
            },
          }));

        return {
          node: {
            id: fo.id,
            status: fo.status,
            requestStatus: fo.requestStatus,
            lineItems: {
              edges: foLineItems,
            },
          },
        };
      });

    return {
      ...order,
      fulfillmentOrders: {
        edges: orderFulfillmentOrders,
      },
    };
  });
}

/**
 * Export for external use: Process Okendo CSV and match with products
 * Used by the direct matching route to process reviews without bulk operations
 */
export async function processOkendoRecovery(
  csvContent: string,
  products: any[],
): Promise<{
  outputCSV: string;
  unmatchedCSV: string;
  stats: {
    total: number;
    failed: number;
    matched: number;
    siteReview: number;
    exactSku: number;
    exactHandle: number;
    partialSku: number;
    normalizedName: number;
    wordMatch: number;
    fuzzyName: number;
    unmatched: number;
  };
}> {
  return processOkendoCSV(csvContent, products);
}
