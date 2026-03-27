/**
 * Utility functions for triggering Shopify Flow events
 */
import { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import { GraphQL } from "../utils.server";
import { FLOW_TRIGGER_RECEIVE } from "../graphql/admin/common/flow";
import { FlowTriggerReceiveMutation, FlowTriggerReceiveMutationVariables } from "../types/codegen/admin/admin.generated";
import { AdminOperationType } from "../types/Utils";

/**
 * Data structure for translation operation completion events
 */
export interface TranslationOperationCompletedData {
  operationId: string;
  operationType: AdminOperationType.TRANSLATION_SYNC_RESOURCES | AdminOperationType.TRANSLATION_CREATE_ENTRIES;
  targetLocale?: string;
  targetLocales?: string[];
  resourceTypes?: string[];
  status: string;
  progress: number;
  totalEntries?: number;
  processedEntries?: number;
  completedAt: string;
  shop: string;
  source?: 'flow' | 'manual';
  initiatedBy?: string;
  // Sequence-specific data
  isSequenceComplete?: boolean;
  totalResourceTypes?: number;
  processedResourceTypes?: number;
  sequenceStartOperationId?: string;
}

/**
 * Triggers a Flow event for translation operation completion using flowTriggerReceive mutation
 *
 * @param admin - Shopify Admin API context
 * @param data - Translation operation completion data
 */
export async function triggerTranslationOperationCompleted(
  admin: AdminApiContextWithoutRest,
  data: TranslationOperationCompletedData
): Promise<void> {
  try {

    const payload = {
      operationDetails: {
        operationId: data.operationId,
        operationType: data.operationType === AdminOperationType.TRANSLATION_SYNC_RESOURCES ? 'SYNC' : 'TRANSLATION',
        targetLocale: data.targetLocale || null,
        targetLocales: data.targetLocales || [],
        resourceTypes: data.resourceTypes || [],
        status: data.status,
        progress: data.progress,
        totalEntries: data.totalEntries || 0,
        processedEntries: data.processedEntries || 0,
        completedAt: data.completedAt,
        shop: data.shop,
        source: data.source === 'flow' ? 'FLOW' : 'MANUAL',
        initiatedBy: data.initiatedBy || null,
        isSequenceComplete: data.isSequenceComplete || false,
        totalResourceTypes: data.totalResourceTypes || 0,
        processedResourceTypes: data.processedResourceTypes || 0
      }
    };

    const response = await GraphQL.execute<FlowTriggerReceiveMutation, FlowTriggerReceiveMutationVariables>(admin, FLOW_TRIGGER_RECEIVE, {
      variables: {
        handle: "ft-translation-operation",
        payload: payload
      }
    });

    if (response?.flowTriggerReceive?.userErrors?.length && response.flowTriggerReceive.userErrors.length > 0) {
      console.error("Flow trigger errors:", response.flowTriggerReceive.userErrors);
    }

  } catch (error) {
    console.error("Failed to trigger Flow event for translation operation:", error);
    // Don't throw - this should not break the main operation
  }
}

/**
 * Helper function to format operation type for Flow
 */
export function formatOperationTypeForFlow(operationType: string): 'sync' | 'translation' {
  return operationType === AdminOperationType.TRANSLATION_SYNC_RESOURCES ? 'sync' : 'translation';
}

/**
 * Helper function to format resource types for Flow
 */
export function formatResourceTypesForFlow(resourceTypes?: string[]): string {
  if (!resourceTypes || resourceTypes.length === 0) {
    return 'all';
  }
  return resourceTypes.join(',');
}
