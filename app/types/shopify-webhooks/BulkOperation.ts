/**
 * * Bulk Operations Finish Webhook
 * Occurs whenever a bulk operation finishes.
 * @requires bulk_operations
 * @resource BulkOperation
 */
export interface BulkOperationFinishWebhook {
  /**
   * The unique identifier for the bulk operation.
   */
  admin_graphql_api_id: string;

  /**
   * The timestamp when the bulk operation was completed.
   */
  completed_at: Date;

  /**
   * The timestamp when the bulk operation was created.
   */
  created_at: Date;

  /**
   * The error code if the operation failed, otherwise null.
   */
  error_code: string | null;

  /**
   * The status of the bulk operation (e.g., "completed").
   */
  status: string;

  /**
   * The type of the bulk operation (e.g., "query").
   */
  type: string;
}