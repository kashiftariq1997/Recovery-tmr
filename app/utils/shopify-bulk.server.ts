import type { AdminOperation } from "@prisma/client";
import { AdminOperationStatus } from "@prisma/client";
import type { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import xml2js from 'xml2js';
import { BULK_OPERATION_RUN_QUERY, BULK_OPERATION_RUN_MUTATION, BULK_OPERATION_STATUS, BULK_OPERATION_CANCEL, STAGED_UPLOAD_CREATE } from "../graphql/admin";
import adminOperationsService from "../services/admin-operations.server";
import type { StagedUploadXmlResponse } from "../types/Utils";
import { AdminOperationType } from "../types/Utils";
import { BulkOperationStatus, BulkOperationType, StagedUploadHttpMethodType, StagedUploadTargetGenerateUploadResource } from "../types/codegen/admin/admin.types";
import type { BulkOperationFinishWebhook } from "../types/shopify-webhooks";
import { GraphQL } from "../utils.server";
import { processOperationResults } from "./bulk-operation-results.server";
import { TranslationSyncResourcesBulkHandler } from "./bulk-handlers/translation-sync-resources.server";
import PriceSyncBulkHandler from "./bulk-handlers/price-sync.server";
import { OperationCompletionHandler } from "./operation-completion-handler.server";

/**
 * Class for managing Shopify Bulk Operations
 */
export class ShopifyBulk {
  /**
   * Run a bulk operation with a GraphQL query to fetch data
   * @param admin - Shopify Admin API context
   * @param shop - The shop identifier
   * @param query - The GraphQL query to execute in bulk
   * @param type - The type of admin operation
   * @param options - Additional options for the bulk operation
   * @returns The operation record
   */
  static async query(
    admin: AdminApiContextWithoutRest,
    shop: string,
    query: string,
    type: AdminOperationType,
    options: {
      webhookUrl?: string;
      metadata?: Record<string, any>;
      /**
       * @deprecated Use webhookUrl instead
       */
      pollImmediately?: boolean;
    } = {}
  ): Promise<AdminOperation> {
    if (!admin) throw new Error("Not authenticated");

    const operation = await adminOperationsService.createOperation({
      shop,
      type,
      status: AdminOperationStatus.RUNNING,
      progress: 0,
      data: {
        query,
        ...options.metadata
      }
    });

    try {
      const responseData = await GraphQL.execute(admin, BULK_OPERATION_RUN_QUERY, {
        variables: { query }
      });

      if (responseData?.bulkOperationRunQuery?.userErrors && responseData.bulkOperationRunQuery.userErrors.length > 0) {
        const errors = responseData.bulkOperationRunQuery.userErrors;
        throw new Error(`Failed to start bulk query: ${JSON.stringify(errors)}`);
      }

      const bulkOperationId = responseData?.bulkOperationRunQuery?.bulkOperation?.id;
      if (!bulkOperationId) {
        throw new Error('Failed to get bulk operation ID');
      }

      await adminOperationsService.updateOperation(operation.id, {
        data: {
          bulkOperationId,
          shopifyBulkOperationStatus: 'CREATED',
          webhookUrl: options.webhookUrl
        },
        shopifyBulkOperationId: bulkOperationId
      });

      if (options.pollImmediately && !options.webhookUrl) {
        this.pollBulkOperationStatus(admin, shop, operation.id).catch(error => {
          console.error(`Error polling bulk operation: ${error}`);
        });
      }

      return operation;

    } catch (error) {
      await adminOperationsService.markAsFailed(
        operation.id,
        error instanceof Error ? error.message : String(error)
      );

      throw error;
    }
  }

  /**
   * Run a bulk operation with a GraphQL mutation to update data
   * @param admin - Shopify Admin API context
   * @param shop - The shop identifier
   * @param mutation - The GraphQL mutation to execute
   * @param data - Array of data objects to be processed as variables
   * @param type - The type of admin operation
   * @param options - Additional options for the bulk operation
   * @returns The operation record
   */
  static async mutate(
    admin: AdminApiContextWithoutRest,
    shop: string,
    mutation: string,
    data: any[],
    type: AdminOperationType,
    options: {
      webhookUrl?: string;
      clientIdentifier?: string;
      metadata?: Record<string, any>;
      pollImmediately?: boolean;
      fileContents?: string | File;
      fileFormat?: string;
    } = {}
  ): Promise<AdminOperation> {
    if (!admin) throw new Error("Not authenticated");
    if ((!data || !Array.isArray(data) || data.length === 0) && !options.fileContents) {
      throw new Error("Either data array or fileContents must be provided");
    }

    const operation = await adminOperationsService.createOperation({
      shop,
      type,
      status: AdminOperationStatus.RUNNING,
      progress: 0,
      total: data?.length || 0,
      data: {
        input: data,
        mutation,
        dataCount: data?.length || 0,
        fileFormat: options.fileFormat,
        clientIdentifier: options.clientIdentifier,
        ...(options.webhookUrl && { webhookUrl: options.webhookUrl }),
        ...(options.metadata || {})  // Spread all metadata into the data object
      }
    });

    try {
      let stagedUploadPath: string;

      if (options.fileContents) {
        if (options.fileContents instanceof File) {
          stagedUploadPath = await this.handleFileUpload(admin, options.fileContents, options.fileFormat || 'text/jsonl');
        } else {
          const blob = new Blob([options.fileContents], { type: options.fileFormat || 'text/jsonl' });
          const file = new File([blob], `data.${options.fileFormat?.split('/')[1] || 'jsonl'}`, { type: options.fileFormat || 'text/jsonl' });
          stagedUploadPath = await this.handleFileUpload(admin, file, options.fileFormat || 'text/jsonl');
        }
      } else {
        const jsonlData = this.arrayToJsonl(data);
        stagedUploadPath = await this.prepareJsonlUpload(admin, jsonlData);
      }

      const responseData = await GraphQL.execute(admin, BULK_OPERATION_RUN_MUTATION, {
        variables: {
          mutation,
          stagedUploadPath,
          clientIdentifier: options.clientIdentifier || null
        }
      });


      if (responseData?.bulkOperationRunMutation?.userErrors && responseData.bulkOperationRunMutation.userErrors.length > 0) {
        const errors = responseData.bulkOperationRunMutation.userErrors;
        throw new Error(`Failed to start bulk mutation: ${JSON.stringify(errors)}`);
      }

      const bulkOperationId = responseData?.bulkOperationRunMutation?.bulkOperation?.id;
      if (!bulkOperationId) {
        throw new Error('Failed to get bulk operation ID');
      }

      await adminOperationsService.updateOperation(operation.id, {
        data: {
          bulkOperationId,
          shopifyBulkOperationStatus: 'CREATED',
          webhookUrl: options.webhookUrl,
          stagedUploadPath
        },
        shopifyBulkOperationId: bulkOperationId
      });

      if (options.pollImmediately && !options.webhookUrl) {
        this.pollBulkOperationStatus(admin, shop, operation.id).catch(error => {
          console.error(`Error polling bulk mutation: ${error}`);
        });
      }

      return operation;

    } catch (error) {
      console.error(`Error starting bulk mutation: ${error}`);
      await adminOperationsService.markAsFailed(
        operation.id,
        error instanceof Error ? error.message : String(error)
      );

      throw error;
    }
  }

  /**
   * Execute individual GraphQL mutations sequentially with progress tracking
   * This method is used when bulk operations don't support the required mutation
   * @param admin - Shopify Admin API context
   * @param shop - The shop identifier
   * @param mutation - The GraphQL mutation to execute
   * @param data - Array of data objects to be processed as variables
   * @param type - The type of admin operation
   * @param options - Additional options for the operation
   * @returns The operation record
   */
  static async executeSequential(
    admin: AdminApiContextWithoutRest,
    shop: string,
    mutation: string,
    data: any[],
    type: AdminOperationType,
    options: {
      metadata?: Record<string, any>;
      batchSize?: number;
      delayBetweenBatches?: number;
      onProgress?: (processed: number, total: number, errors: number) => void;
    } = {}
  ): Promise<AdminOperation> {
    if (!admin) throw new Error("Not authenticated");
    if (!data || !Array.isArray(data) || data.length === 0) {
      throw new Error("Data array must be provided and cannot be empty");
    }

    const {
      batchSize = 10,
      delayBetweenBatches = 100,
      onProgress,
      metadata = {}
    } = options;

    const operation = await adminOperationsService.createOperation({
      shop,
      type,
      status: AdminOperationStatus.RUNNING,
      progress: 0,
      total: data.length,
      data: {
        mutation,
        dataCount: data.length,
        batchSize,
        delayBetweenBatches,
        executionType: 'sequential',
        ...metadata
      }
    });


    // Start the processing in the background and return immediately
    this.processSequentialInBackground(admin, operation, mutation, data, options).catch(error => {
      console.error(`Error in background sequential processing:`, error);
      adminOperationsService.markAsFailed(operation.id, error instanceof Error ? error.message : String(error));
    });

    return operation;
  }

  /**
   * Process sequential mutations in the background
   * This allows the UI to return immediately while processing continues
   */
  private static async processSequentialInBackground(
    admin: AdminApiContextWithoutRest,
    operation: AdminOperation,
    mutation: string,
    data: any[],
    options: {
      metadata?: Record<string, any>;
      batchSize?: number;
      delayBetweenBatches?: number;
      onProgress?: (processed: number, total: number, errors: number) => void;
    } = {}
  ): Promise<void> {
    const {
      batchSize = 10,
      delayBetweenBatches = 100,
      onProgress
    } = options;

    try {
      const results: any[] = [];
      const errors: any[] = [];
      let processedCount = 0;

      // Process data in batches
      for (let i = 0; i < data.length; i += batchSize) {
        const batch = data.slice(i, i + batchSize);

        // Process each item in the current batch
        for (const item of batch) {
          try {

            const result = await GraphQL.execute(admin, mutation, {
              variables: item
            });

            // Check for GraphQL user errors in the response
            const mutationKey = Object.keys(result)[0];
            const mutationResult = result[mutationKey];

            if (mutationResult?.userErrors && mutationResult.userErrors.length > 0) {
              errors.push({
                item,
                errors: mutationResult.userErrors,
                itemIndex: processedCount
              });
              console.error(`User errors for item ${processedCount + 1}:`, mutationResult.userErrors);
            } else {
              results.push({
                item,
                result: mutationResult,
                itemIndex: processedCount
              });
            }

            processedCount++;

            // Update progress
            const progress = Math.floor((processedCount / data.length) * 100);

            // Call progress callback if provided
            if (onProgress) {
              onProgress(processedCount, data.length, errors.length);
            }

            // Update operation progress in database every 10 items or at the end
            if (processedCount % 10 === 0 || processedCount === data.length) {
              await adminOperationsService.updateOperation(operation.id, {
                progress,
                processed: processedCount,
                data: {
                  ...(operation.data as Record<string, any> || {}),
                  currentProgress: {
                    processed: processedCount,
                    successful: results.length,
                    errors: errors.length,
                    lastUpdated: new Date().toISOString()
                  }
                }
              });
            }

          } catch (error) {
            console.error(`Error processing item ${processedCount + 1}:`, error);
            errors.push({
              item,
              error: error instanceof Error ? error.message : 'Unknown error',
              itemIndex: processedCount
            });
            processedCount++;
          }
        }

        // Add delay between batches (except for the last batch)
        if (i + batchSize < data.length && delayBetweenBatches > 0) {
          await new Promise(resolve => setTimeout(resolve, delayBetweenBatches));
        }
      }

      // Mark operation as completed
      const finalStatus = errors.length === data.length ? AdminOperationStatus.FAILED : AdminOperationStatus.COMPLETED;
      const finalProgress = 100;

      await adminOperationsService.updateOperation(operation.id, {
        status: finalStatus,
        progress: finalProgress,
        processed: processedCount,
        data: {
          ...(operation.data as Record<string, any> || {}),
          result: {
            successful: results,
            errors: errors,
            summary: {
              total: data.length,
              processed: processedCount,
              successful: results.length,
              failed: errors.length,
              successRate: ((results.length / data.length) * 100).toFixed(2) + '%'
            }
          },
          completedAt: new Date().toISOString()
        }
      });


    } catch (error) {
      console.error(`Error in sequential execution: ${error}`);
      await adminOperationsService.markAsFailed(
        operation.id,
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  /**
   * Handle file upload for bulk operations using the ShopifyMedia utilities
   * @param admin - Shopify Admin API context
   * @param file - File to upload
   * @param mimeType - The MIME type of the file
   * @returns The resource URL to use in the bulk mutation
   */
  private static async handleFileUpload(
    admin: AdminApiContextWithoutRest,
    file: File,
    mimeType = 'text/jsonl'
  ): Promise<string> {
    if (!admin) throw new Error("Not authenticated");

    try {
      const responseData = await GraphQL.execute(admin, STAGED_UPLOAD_CREATE, {
        variables: {
          input: [{
            resource: StagedUploadTargetGenerateUploadResource.BulkMutationVariables,
            filename: file.name || "data.jsonl",
            mimeType: mimeType,
            httpMethod: StagedUploadHttpMethodType.Post
          }]
        }
      });

      if (responseData?.stagedUploadsCreate?.userErrors && responseData.stagedUploadsCreate.userErrors.length > 0) {
        const errors = responseData.stagedUploadsCreate.userErrors;
        throw new Error(`Failed to create staged upload: ${JSON.stringify(errors)}`);
      }

      const stagedTarget = responseData?.stagedUploadsCreate?.stagedTargets?.[0];
      if (!stagedTarget) {
        throw new Error('Failed to get staged upload target');
      }

      const formData = new FormData();

      for (const { name, value } of stagedTarget.parameters) {
        formData.append(name, value);
      }

      formData.append('file', file);

      const uploadResponse = await fetch(stagedTarget.url, {
        method: 'POST',
        body: formData
      });

      if (!uploadResponse?.ok) {
        throw new Error(`Failed to upload file: ${uploadResponse?.statusText} (${uploadResponse?.status})`);
      }

      const xmlResponse = await uploadResponse.text();

      const xmlParser = new xml2js.Parser({ explicitArray: false });

      try {
        const parsedXml = await new Promise<StagedUploadXmlResponse>((resolve, reject) => {
          xmlParser.parseString(xmlResponse, (err, result) => {
            if (err) {
              reject(err);
            } else {
              resolve(result as StagedUploadXmlResponse);
            }
          });
        });

        if (!parsedXml || !parsedXml.PostResponse || !parsedXml.PostResponse.Key) {
          console.error("Failed to parse key from XML response:", xmlResponse);
          throw new Error('Failed to extract Key from upload response');
        }

        return parsedXml.PostResponse.Key;
      } catch (error) {
        console.error("XML parsing error:", error);
        throw new Error(`Failed to parse XML response: ${error instanceof Error ? error.message : String(error)}`);
      }
    } catch (error) {
      console.error(`Error uploading file for bulk mutation: ${error}`);
      throw error;
    }
  }

  // ============================================================================
  // OPERATION-SPECIFIC POST-PROCESSING HANDLERS
  // ============================================================================
  // These methods handle operation-specific logic after bulk operations complete.
  // Add new cases to the switch statements for different operation types.

  /**
   * Determine if an operation type manages its own progress completion
   * @param operationType - The type of operation
   * @returns True if the operation handles its own progress, false otherwise
   */
  public static shouldOperationHandleOwnProgress(operationType: AdminOperationType): boolean {
    // Define which operation types handle their own progress completion
    // This keeps the logic centralized and easy to extend
    const operationsWithOwnProgressHandling = [
      AdminOperationType.TRANSLATION_SYNC_RESOURCES,
      AdminOperationType.PRICE_SYNC,
      // Add more operation types here as needed:
      // AdminOperationType.SOME_OTHER_COMPLEX_OPERATION,
    ];

    return operationsWithOwnProgressHandling.includes(operationType);
  }

  /**
   * Handle operation-specific post-processing logic after successful result processing
   * @param admin - Shopify Admin API context
   * @param shop - Shop identifier
   * @param operation - The operation record
   * @param result - The processed result
   * @param updateData - The update data object to modify
   */
  private static async handleOperationSpecificLogic(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    result: Record<string, any>,
    updateData: any
  ): Promise<void> {
    switch (operation.type) {
      case AdminOperationType.TRANSLATION_SYNC_RESOURCES:
        await TranslationSyncResourcesBulkHandler.handleSuccess(admin, shop, operation, result, updateData);
        break;

      case AdminOperationType.PRICE_SYNC:
      case AdminOperationType.PRICE_UPDATE:
        await PriceSyncBulkHandler.handleSuccess(admin, shop, operation, result, updateData);
        break;

      // Add more operation types here as needed:
      // case AdminOperationType.EXPORT_PRODUCT_STANDARD:
      //   await ProductExportBulkHandler.handleSuccess(admin, shop, operation, result, updateData);
      //   break;

      default:
        // No specific logic needed for this operation type
        break;
    }
  }

  /**
   * Handle operation-specific error recovery logic
   * @param admin - Shopify Admin API context
   * @param shop - Shop identifier
   * @param operation - The operation record
   * @param error - The error that occurred
   * @param updateData - The update data object to modify
   */
  private static async handleOperationSpecificErrorRecovery(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operation: AdminOperation,
    error: any,
    updateData: any
  ): Promise<void> {
    switch (operation.type) {
      case AdminOperationType.TRANSLATION_SYNC_RESOURCES:
        await TranslationSyncResourcesBulkHandler.handleErrorRecovery(admin, shop, operation, error, updateData);
        break;

      case AdminOperationType.PRICE_SYNC:
      case AdminOperationType.PRICE_UPDATE:
        await PriceSyncBulkHandler.handleErrorRecovery(admin, shop, operation, error, updateData);
        break;

      // Add more operation types here as needed:
      // case AdminOperationType.EXPORT_PRODUCT_STANDARD:
      //   await ProductExportBulkHandler.handleErrorRecovery(admin, shop, operation, error, updateData);
      //   break;

      default:
        // No specific error recovery needed for this operation type
        break;
    }
  }

  /**
   * Convert an array of objects to JSONL format
   * @param data - Array of objects to convert
   * @returns JSONL string
   */
  static arrayToJsonl(data: any[]): string {
    return data.map(item => JSON.stringify(item)).join('\n');
  }

  /**
   * Upload a JSONL string to Shopify's staged uploads
   * @param admin - Shopify Admin API context
   * @param jsonlData - The JSONL data to upload
   * @returns The resource URL to use in the bulk mutation
   */
  static async prepareJsonlUpload(
    admin: AdminApiContextWithoutRest,
    jsonlData: string
  ): Promise<string> {
    const blob = new Blob([jsonlData], { type: 'text/jsonl' });
    const file = new File([blob], "data.jsonl", { type: 'text/jsonl' });
    return this.handleFileUpload(admin, file);
  }

  /**
   * Process a webhook notification about a bulk operation's status
   * @param admin - The Shopify Admin API context
   * @param webhookPayload - The webhook payload
   */
  static async processBulkOperationWebhook(
    admin: AdminApiContextWithoutRest,
    shop: string,
    webhookPayload: BulkOperationFinishWebhook
  ): Promise<void> {
    const { admin_graphql_api_id: bulkOperationId } = webhookPayload;

    const operation = await adminOperationsService.getOperationByBulkId(bulkOperationId)
    if (!operation) {
      console.warn(`No operations found for bulkOperationId: ${bulkOperationId}`);
      return;
    }

    try {
      const statusData = await GraphQL.execute(admin, BULK_OPERATION_STATUS, {
        variables: {
          type: webhookPayload.type == 'query' ? BulkOperationType.Query : BulkOperationType.Mutation
        }
      });

      const currentOperation = statusData?.currentBulkOperation;

      if (!currentOperation || currentOperation.id !== bulkOperationId) {
        console.warn(`No current operation found for bulkOperationId: ${bulkOperationId}`);
        return;
      }

      const { status, objectCount, url, partialDataUrl, errorCode } = currentOperation;

      const updateData: any = {
        data: {
          shopifyBulkOperationStatus: status,
          webhookReceived: new Date().toISOString(),
          currentOperation
        }
      };

      if (objectCount && objectCount > 0) {
        updateData.total = Number(objectCount);
      }

      // Check if this operation type handles its own progress completion
      const operationHandlesOwnProgress = this.shouldOperationHandleOwnProgress(operation.type as AdminOperationType);

      switch (status) {
        case BulkOperationStatus.Completed: {
          const updateOperationData: any = {
            data: {
              ...(operation.data as Record<string, any> || {}),
              bulkDataFetched: true,
              bulkDataFetchedAt: new Date().toISOString()
            }
          };

          // Only set progress to 40% for operations that don't handle their own progress
          if (!operationHandlesOwnProgress) {
            updateOperationData.progress = 40;
          }

          await adminOperationsService.updateOperation(operation.id, updateOperationData);

          // Check if this operation type handles its own progress completion
          // This allows bulk handlers to manage their own final progress

          if (url) {
            try {
              const result = await processOperationResults(admin, shop, operation, url);

              updateData.data = { ...updateData.data, result };

              await this.handleOperationSpecificLogic(admin, shop, operation, result, updateData);

              // Only mark as COMPLETED after successful result processing
              if (!operationHandlesOwnProgress) {
                updateData.status = AdminOperationStatus.COMPLETED;
                updateData.progress = 100;
                updateData.processed = Number(objectCount) || 0;
              }

              // Handle operation completion events
              await OperationCompletionHandler.handleOperationCompletion(admin, shop, operation, {
                totalEntries: Number(objectCount) || 0,
                processedEntries: Number(objectCount) || 0,
                completedAt: new Date().toISOString()
              });
            } catch (error) {
              console.error(`Error processing operation results for ${operation.id}:`, {
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined,
                operationType: operation.type,
                operationId: operation.id,
                shop: operation.shop
              });
              throw error;
            }
          } else if (operationHandlesOwnProgress) {
            // For operations that handle their own progress, we still need to call the bulk handler
            // even when there are no results (url is null) to continue to the next resource type

            const emptyResult = { count: 0, data: [] };
            updateData.data = { ...updateData.data, result: emptyResult };

            await this.handleOperationSpecificLogic(admin, shop, operation, emptyResult, updateData);
          }
          break;
        }

        case BulkOperationStatus.Failed: {
          updateData.status = AdminOperationStatus.FAILED;
          updateData.error = errorCode
            ? `Bulk operation failed with error code: ${errorCode}`
            : 'Bulk operation failed';

          if (partialDataUrl) {
            updateData.data = { ...updateData.data, partialDataUrl };
          }

          // Handle operation failure events
          await OperationCompletionHandler.handleOperationFailure(admin, shop, operation, updateData.error);
          break;
        }

        case BulkOperationStatus.Canceled: {
          updateData.status = AdminOperationStatus.CANCELLED;

          // Handle operation cancellation events
          await OperationCompletionHandler.handleOperationCancellation(admin, shop, operation);
          break;
        }
      }

      await adminOperationsService.updateOperation(operation.id, updateData);

    } catch (error) {
      console.error(`Error processing bulk operation webhook: ${error}`);
      await adminOperationsService.markAsFailed(
        operation.id,
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  /**
   * @deprecated Manual polling is deprecated. Webhooks will now handle bulk operation status updates.
   * Manually poll for bulk operation status updates
   * @param admin - The Shopify Admin API context
   * @param operationId - The internal operation ID
   */
  static async pollBulkOperationStatus(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operationId: string
  ): Promise<void> {
    const operation = await adminOperationsService.getOperation(operationId);
    if (!operation) {
      throw new Error(`Operation ${operationId} not found`);
    }

    const bulkOperationId = operation.bulkOperationId;
    if (!bulkOperationId) {
      throw new Error(`No bulkOperationId found for operation ${operationId}`);
    }

    let isComplete = false;
    const maxPolls = 10;
    let pollCount = 0;

    // Check if this operation type handles its own progress completion
    const operationHandlesOwnProgress = this.shouldOperationHandleOwnProgress(operation.type as AdminOperationType);

    while (!isComplete && pollCount < maxPolls) {
      pollCount++;

      await new Promise(resolve => setTimeout(resolve, 5000));

      try {
        const statusData = await GraphQL.execute(admin, BULK_OPERATION_STATUS, {
          variables: {
            type: operation.type == 'query' ? BulkOperationType.Query : BulkOperationType.Mutation
          }
        });

        const currentOperation = statusData?.currentBulkOperation;
        // const bulkOperationParentId = operation.data?.parentOperationId;

        // if (!currentOperation || (currentOperation.id !== bulkOperationId && currentOperation.id !== bulkOperationParentId)) {
        if (!currentOperation || currentOperation.id !== bulkOperationId) {
          continue;
        }

        const { status, objectCount, url, partialDataUrl, errorCode } = currentOperation;

        const updateData: any = {
          data: {
            shopifyBulkOperationStatus: status,
            lastPolled: new Date().toISOString(),
            currentOperation: currentOperation
          }
        };

        if (objectCount && objectCount > 0) {
          updateData.total = Number(objectCount);

          if (status === 'RUNNING') {
            const processed = Math.floor(objectCount * 0.8);
            const progress = Math.min(Math.floor((processed / objectCount) * 100), 99);
            updateData.processed = processed;
            updateData.progress = progress;
          }
        }

        if (status === 'COMPLETED') {
          isComplete = true;
          // Only set status and progress for operations that don't handle their own progress
          if (!operationHandlesOwnProgress) {
            updateData.status = AdminOperationStatus.COMPLETED;
            updateData.progress = 100;
            updateData.processed = Number(objectCount) || 0;
          }
          // If operation handles its own progress, let the bulk handler manage everything

          if (url) {
            try {
              const result = await processOperationResults(admin, shop, operation, url);
              updateData.data = { ...updateData.data, result };
            } catch (error) {
              console.error(`Error processing operation results: ${error}`);
            }
          }

          // Handle operation completion events (Flow triggers, notifications, etc.)
          await OperationCompletionHandler.handleOperationCompletion(admin, shop, operation, {
            totalEntries: Number(objectCount) || 0,
            processedEntries: Number(objectCount) || 0,
            completedAt: new Date().toISOString()
          });
        } else if (status === 'FAILED') {
          isComplete = true;
          updateData.status = AdminOperationStatus.FAILED;
          updateData.error = `Bulk operation failed with error code: ${errorCode}`;

          if (partialDataUrl) {
            updateData.data = { ...updateData.data, partialDataUrl };
          }

          // Handle operation failure events
          await OperationCompletionHandler.handleOperationFailure(admin, shop, operation, updateData.error);
        } else if (status === 'CANCELED') {
          isComplete = true;
          updateData.status = AdminOperationStatus.CANCELLED;

          // Handle operation cancellation events
          await OperationCompletionHandler.handleOperationCancellation(admin, shop, operation);
        }

        await adminOperationsService.updateOperation(operationId, updateData);
      } catch (error) {
        console.error(`Error in polling iteration ${pollCount}: ${error}`);
      }
    }

    if (!isComplete && pollCount >= maxPolls) {
      await adminOperationsService.markAsFailed(
        operationId,
        `Polling timeout after ${maxPolls} attempts`
      );
    }
  }

  /**
   * Cancel a running bulk operation
   * @param admin - The Shopify Admin API context
   * @param operationId - The internal operation ID
   */
  static async cancelOperation(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operationId: string
  ): Promise<void> {
    const operation = await adminOperationsService.getOperation(operationId);
    if (!operation) {
      throw new Error(`Operation ${operationId} not found`);
    }

    if (operation.status !== AdminOperationStatus.RUNNING) {
      return;
    }

    const bulkOperationId = operation.bulkOperationId;
    if (!bulkOperationId) {
      throw new Error(`No bulkOperationId found for operation ${operationId}`);
    }

    try {
      const responseData = await GraphQL.execute(admin, BULK_OPERATION_CANCEL, {
        variables: { id: bulkOperationId }
      });

      if (responseData?.bulkOperationCancel?.userErrors && responseData.bulkOperationCancel.userErrors.length > 0) {
        const errors = responseData.bulkOperationCancel.userErrors;
        throw new Error(`Failed to cancel bulk operation: ${JSON.stringify(errors)}`);
      }

      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.CANCELLED,
        data: {
          shopifyBulkOperationStatus: 'CANCELING',
          cancelledAt: new Date().toISOString()
        }
      });

    } catch (error) {
      console.error(`Error cancelling operation ${operationId}: ${error}`);
      throw error;
    }
  }
}