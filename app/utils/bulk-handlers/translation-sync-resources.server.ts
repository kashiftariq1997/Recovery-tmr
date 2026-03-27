import { AdminOperation, AdminOperationStatus } from "@prisma/client";
import { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import { AdminOperationType } from "../../types/Utils";
import { TranslatableResourceType } from "../../types/codegen/admin/admin.types";
import { generateBulkTranslatableResourcesQuery } from "../../graphql/admin/bulk-translatable-resources";
import { GraphQL } from "../../utils.server";
import { BULK_OPERATION_RUN_QUERY } from "../../graphql/admin";
import adminOperationsService from "../../services/admin-operations.server";
import { OperationCompletionHandler } from "../operation-completion-handler.server";

export class TranslationSyncResourcesBulkHandler {
  /**
   * Handle successful completion of a translation sync resources operation
   * This processes the results and updates the operation status
   */
  static async handleSuccess(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    result: Record<string, any>,
    updateData: any
  ): Promise<void> {
    const operationData = operation.data as any;
    const allResourceTypes = operationData?.allResourceTypes || [];
    const currentResourceTypeIndex = operationData?.currentResourceTypeIndex || 0;
    const totalResourceTypes = operationData?.totalResourceTypes || allResourceTypes.length;
    const targetLocales = operationData?.targetLocales || [];
    const markExistingAsOutdated = operationData?.markExistingAsOutdated || false;
    const source = operationData?.source || 'manual';
    const initiatedBy = operationData?.initiatedBy;
    const primaryLocale = operationData?.primaryLocale;
    const shopLocales = operationData?.shopLocales || [];

    // Get current resource type
    const currentResourceType = allResourceTypes[currentResourceTypeIndex];
    let totalResources = 0;

    // Process results for current resource type
    if (result.count !== undefined) {
      totalResources = result.count;
    } else if (result.translatableResources && result.translatableResources.edges) {
      // Fallback to old structure if needed
      totalResources = result.translatableResources.edges.length;
    }

    // Get cumulative processed resources from previous results
    const previousResults = operationData?.result || {};
    const existingResourceTypeProcessing = operationData?.resourceTypeProcessing || [];
    const cumulativeProcessed = (previousResults.cumulativeProcessed || 0) + totalResources;

    // Check if there are remaining resource types to process
    if (currentResourceTypeIndex + 1 < totalResourceTypes) {
      // Update current operation with progress and next resource type info
      const progress = Math.round(((currentResourceTypeIndex + 1) / totalResourceTypes) * 100);
      updateData.progress = progress;
      updateData.processed = cumulativeProcessed;
      updateData.status = AdminOperationStatus.RUNNING; // Keep operation running

      // Create resource type processing record
      const operationData = operation.data as any;

      const resourceTypeRecord = {
        resourceType: currentResourceType,
        index: currentResourceTypeIndex,
        totalResources,
        processedResources: totalResources, // For now, same as total since we process all
        bulkOperationId: operation.bulkOperationId,
        status: 'COMPLETED',
        completedAt: new Date().toISOString(),
        hasResults: totalResources > 0,
        resultUrl: operationData?.currentOperation?.url || null,
        bulkOperationDetails: {
          id: operationData?.currentOperation?.id,
          status: operationData?.currentOperation?.status,
          objectCount: operationData?.currentOperation?.objectCount,
          rootObjectCount: operationData?.currentOperation?.rootObjectCount,
          createdAt: operationData?.currentOperation?.createdAt,
          completedAt: operationData?.currentOperation?.completedAt
        }
      };

      // Update operation metadata for next resource type
      const newResourceTypeProcessing = [
        ...existingResourceTypeProcessing,
        resourceTypeRecord
      ];

      updateData.data = {
        ...updateData.data,
        currentResourceTypeIndex: currentResourceTypeIndex + 1,
        resourceTypeProcessing: newResourceTypeProcessing,
        result: {
          totalResourceTypes,
          cumulativeProcessed,
          currentResourceType: currentResourceType,
          currentResourceTypeIndex: currentResourceTypeIndex + 1,
          completedAt: new Date().toISOString()
        }
      };


      // Trigger next bulk query for the next resource type within the same operation
      const nextResourceTypeIndex = currentResourceTypeIndex + 1;
      const nextResourceType = allResourceTypes[nextResourceTypeIndex];

      const bulkQuery = generateBulkTranslatableResourcesQuery(nextResourceType, targetLocales);

      // Call Shopify bulk API directly without creating a new operation
      const responseData = await GraphQL.execute(admin, BULK_OPERATION_RUN_QUERY, {
        variables: { query: bulkQuery }
      });

      if (responseData?.bulkOperationRunQuery?.userErrors && responseData.bulkOperationRunQuery.userErrors.length > 0) {
        const errors = responseData.bulkOperationRunQuery.userErrors;
        throw new Error(`Failed to start next bulk query: ${JSON.stringify(errors)}`);
      }

      const bulkOperationId = responseData?.bulkOperationRunQuery?.bulkOperation?.id;
      if (!bulkOperationId) {
        throw new Error('Failed to get bulk operation ID for next resource type');
      }

      // Update current operation with the new bulk operation ID
      updateData.bulkOperationId = bulkOperationId;
    } else {
      // All resource types completed - mark as 100% complete
      updateData.progress = 100;
      updateData.processed = cumulativeProcessed;
      updateData.status = AdminOperationStatus.COMPLETED; // Mark as completed

      // Create final resource type processing record
      const operationData = operation.data as any;

      const finalResourceTypeRecord = {
        resourceType: currentResourceType,
        index: currentResourceTypeIndex,
        totalResources,
        processedResources: totalResources,
        bulkOperationId: operation.bulkOperationId,
        status: 'COMPLETED',
        completedAt: new Date().toISOString(),
        hasResults: totalResources > 0,
        resultUrl: operationData?.currentOperation?.url || null,
        bulkOperationDetails: {
          id: operationData?.currentOperation?.id,
          status: operationData?.currentOperation?.status,
          objectCount: operationData?.currentOperation?.objectCount,
          rootObjectCount: operationData?.currentOperation?.rootObjectCount,
          createdAt: operationData?.currentOperation?.createdAt,
          completedAt: operationData?.currentOperation?.completedAt
        }
      };

      // Store final result information
      updateData.data = {
        ...updateData.data,
        resourceTypeProcessing: [
          ...existingResourceTypeProcessing,
          finalResourceTypeRecord
        ],
        result: {
          totalResourceTypes,
          cumulativeProcessed,
          allProcessedResourceTypes: allResourceTypes,
          completedAt: new Date().toISOString(),
          summary: {
            totalResourceTypes: allResourceTypes.length,
            totalResourcesProcessed: cumulativeProcessed,
            resourceTypesWithResults: existingResourceTypeProcessing.filter((r: any) => r.hasResults).length + (totalResources > 0 ? 1 : 0),
            resourceTypesWithNoResults: existingResourceTypeProcessing.filter((r: any) => !r.hasResults).length + (totalResources === 0 ? 1 : 0)
          }
        }
      };

    }

    // Handle operation completion events (Flow triggers, notifications, etc.)
    try {
      await OperationCompletionHandler.handleOperationCompletion(admin, shop, operation, {
        totalEntries: cumulativeProcessed,
        processedEntries: cumulativeProcessed,
        completedAt: new Date().toISOString()
      });
    } catch (completionError) {
      console.error('Failed to handle operation completion:', completionError);
      // Don't throw - this should not break the main operation
    }

    // Clean up tracking data for this operation
    this.cleanupOperation(operation.id);
  }

  /**
   * Handle error recovery for translation sync resources operations
   */
  static async handleErrorRecovery(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    error: any,
    updateData: any
  ): Promise<void> {
    console.error(`Translation sync resources operation ${operation.id} failed:`, error);

    // Update operation status to failed
    updateData.status = AdminOperationStatus.FAILED;
    updateData.error = error.message || 'Unknown error occurred';

    // Clean up tracking data
    this.cleanupOperation(operation.id);
  }

  /**
   * Clean up operation tracking data
   */
  private static cleanupOperation(operationId: string): void {
    // Remove any temporary tracking data if needed
    console.log(`Cleaned up tracking data for operation ${operationId}`);
  }
}