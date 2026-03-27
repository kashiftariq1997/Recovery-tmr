/**
 * Centralized handler for operation completion events
 * Handles Flow triggers and other completion-specific logic based on operation type
 */
import { AdminOperation, AdminOperationStatus } from "@prisma/client";
import { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import { AdminOperationType } from "../types/Utils";
import { triggerTranslationOperationCompleted } from "./flow-trigger.server";

/**
 * Handle operation completion logic based on operation type
 * This centralizes all operation-specific completion handling
 */
export class OperationCompletionHandler {

  /**
   * Handle operation completion events
   * @param admin - Shopify Admin API context
   * @param shop - Shop identifier
   * @param operation - The completed operation
   * @param completionData - Additional data about the completion (entries processed, etc.)
   */
  static async handleOperationCompletion(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    completionData: {
      totalEntries?: number;
      processedEntries?: number;
      completedAt?: string;
      [key: string]: any;
    } = {}
  ): Promise<void> {
    try {

      switch (operation.type) {
        case AdminOperationType.TRANSLATION_SYNC_RESOURCES:
          await this.handleTranslationSyncResourcesCompletion(admin, shop, operation, completionData);
          break;

        case AdminOperationType.TRANSLATION_CREATE_ENTRIES:
          await this.handleTranslationCreationCompletion(admin, shop, operation, completionData);
          break;

        // Add more operation types here as needed:
        // case AdminOperationType.EXPORT_PRODUCT_STANDARD:
        //   await this.handleProductExportCompletion(admin, shop, operation, completionData);
        //   break;
        //
        // case AdminOperationType.PUBLICATION_PUBLISH_ALL_PRODUCTS:
        //   await this.handlePublicationCompletion(admin, shop, operation, completionData);
        //   break;

        default:
          // No specific completion logic needed for this operation type
          break;
      }
    } catch (error) {
      console.error(`Error in operation completion handler for ${operation.type}:`, {
        error: error instanceof Error ? error.message : String(error),
        operationId: operation.id,
        shop,
        operationType: operation.type
      });
      // Don't throw - completion handlers should not break the main operation
    }
  }


  /**
   * Handle translation sync resources operation completion
   */
  private static async handleTranslationSyncResourcesCompletion(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    completionData: any
  ): Promise<void> {
    try {
      const operationData = operation.data as any;

      // Only trigger Flow events for Flow-initiated operations
      if (operationData?.source !== 'flow') {
        return; // Don't trigger - this was a manual operation
      }

      // Only trigger Flow when ALL resource types are completed (progress = 100%)
      if (operation.progress !== 100 || operation.status !== AdminOperationStatus.COMPLETED) {
        return; // Don't trigger - operation is not fully complete yet
      }

      const targetLocale = operationData?.targetLocale;
      const targetLocales = operationData?.targetLocales;
      const allResourceTypes = operationData?.allResourceTypes || operationData?.resourceTypes;
      const resourceTypesCount = operationData?.resourceTypesCount || allResourceTypes?.length || 1;

      // Trigger Flow event for translation sync resources completion
      await triggerTranslationOperationCompleted(admin, {
        operationId: operation.id,
        operationType: AdminOperationType.TRANSLATION_SYNC_RESOURCES,
        targetLocale,
        targetLocales,
        resourceTypes: allResourceTypes,
        status: 'COMPLETED',
        progress: 100,
        totalEntries: completionData.totalEntries || 0,
        processedEntries: completionData.processedEntries || completionData.totalEntries || 0,
        completedAt: completionData.completedAt || new Date().toISOString(),
        shop,
        source: operationData?.source || 'manual',
        initiatedBy: operationData?.initiatedBy,
        // Resources-specific data
        isSequenceComplete: true, // Single operation is always complete
        totalResourceTypes: resourceTypesCount,
        processedResourceTypes: resourceTypesCount
      });
    } catch (error) {
      console.error('Failed to trigger Flow event for sync resources completion:', error);
      // Don't throw - this should not break the main operation
    }
  }

  /**
   * Handle translation creation operation completion
   */
  private static async handleTranslationCreationCompletion(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    completionData: any
  ): Promise<void> {
    try {
      const operationData = operation.data as any;

      // Only trigger Flow events for Flow-initiated operations
      if (operationData?.source !== 'flow') {
        return; // Don't trigger - this was a manual operation
      }

      const targetLocale = operationData?.targetLocale;
      const targetLocales = operationData?.targetLocales;
      const resourceTypes = operationData?.resourceTypes;

      // Trigger Flow event for translation creation completion
      await triggerTranslationOperationCompleted(admin, {
        operationId: operation.id,
        operationType: AdminOperationType.TRANSLATION_CREATE_ENTRIES,
        targetLocale,
        targetLocales,
        resourceTypes,
        status: 'COMPLETED',
        progress: 100,
        totalEntries: completionData.totalEntries || 0,
        processedEntries: completionData.processedEntries || completionData.totalEntries || 0,
        completedAt: completionData.completedAt || new Date().toISOString(),
        shop,
        source: operationData?.source || 'manual',
        initiatedBy: operationData?.initiatedBy,
        // Translation-specific data
        isSequenceComplete: true, // Translation operations are always single operations
        totalResourceTypes: resourceTypes?.length || 0,
        processedResourceTypes: resourceTypes?.length || 0
      });

    } catch (error) {
      console.error('Failed to trigger Flow event for translation creation completion:', error);
      // Don't throw - this should not break the main operation
    }
  }

  /**
   * Handle operation failure events
   * @param admin - Shopify Admin API context
   * @param shop - Shop identifier
   * @param operation - The failed operation
   * @param error - The error that caused the failure
   */
  static async handleOperationFailure(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    error: any
  ): Promise<void> {
    try {
      switch (operation.type) {
        case AdminOperationType.TRANSLATION_SYNC_RESOURCES:
        case AdminOperationType.TRANSLATION_CREATE_ENTRIES:
          // Could trigger failure notifications via Flow if needed
          console.log(`Translation operation ${operation.id} failed:`, error);
          break;

        default:
          // No specific failure handling needed
          break;
      }
    } catch (handlerError) {
      console.error(`Error in operation failure handler for ${operation.type}:`, {
        error: handlerError instanceof Error ? handlerError.message : String(handlerError),
        operationId: operation.id,
        shop,
        operationType: operation.type
      });
    }
  }

  /**
   * Handle operation cancellation events
   * @param admin - Shopify Admin API context
   * @param shop - Shop identifier
   * @param operation - The cancelled operation
   */
  static async handleOperationCancellation(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation
  ): Promise<void> {
    try {
      switch (operation.type) {
        case AdminOperationType.TRANSLATION_SYNC_RESOURCES:
        case AdminOperationType.TRANSLATION_CREATE_ENTRIES:
          // Could trigger cancellation notifications via Flow if needed
          console.log(`Translation operation ${operation.id} was cancelled`);
          break;

        default:
          // No specific cancellation handling needed
          break;
      }
    } catch (handlerError) {
      console.error(`Error in operation cancellation handler for ${operation.type}:`, {
        error: handlerError instanceof Error ? handlerError.message : String(handlerError),
        operationId: operation.id,
        shop,
        operationType: operation.type
      });
    }
  }
}
