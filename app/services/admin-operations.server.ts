/**
 * Service for managing admin operations in the database
 */
import { AdminOperation, AdminOperationStatus, PrismaClient } from '@prisma/client';
import prisma from '../db.server';
import { AdminOperationType } from '../types/Utils';
/**
 * Interface for operation query options
 */
interface OperationQueryOptions {
  /** Filter by operation type - can be a single type or array of types */
  type?: AdminOperationType | AdminOperationType[] | string | string[];
  /** Filter by operation status */
  status?: AdminOperationStatus | AdminOperationStatus[];
  /** Search query to filter by name, type, status, or ID */
  search?: string;
  /** Maximum number of operations to return */
  limit?: number;
  /** Number of operations to skip */
  offset?: number;
  /** Field to sort by */
  sortBy?: 'createdAt' | 'updatedAt';
  /** Sort direction */
  sortDir?: 'asc' | 'desc';
  /** Filter by creation date */
  createdAt?: Record<string, Date>;
}

/**
 * Interface for creating a new operation
 */
interface CreateOperationInput {
  /** Shop domain */
  shop: string;
  /** Operation type */
  type: AdminOperationType | string;
  /** Operation status */
  status: AdminOperationStatus;
  /** Optional operation name */
  name?: string;
  /** Progress percentage (0-100) */
  progress?: number;
  /** Total number of items to process */
  total?: number;
  /** Number of items processed */
  processed?: number;
  /** Additional operation data */
  data?: Record<string, any>;
  /** Shopify bulk operation ID if applicable */
  bulkOperationId?: string;
  /** Error message if operation failed */
  error?: string;
}

  /**
   * Interface for updating an operation
   */
  interface UpdateOperationInput {
    /** New operation status */
    status?: AdminOperationStatus;
    /** New progress percentage */
    progress?: number;
    /** New total number of items */
    total?: number;
    /** New number of processed items */
    processed?: number;
    /** Updated operation data */
    data?: Record<string, any>;
    /** Error message if operation failed */
    error?: string;
    /** Shopify bulk operation ID */
    shopifyBulkOperationId?: string;
  }

class AdminOperationsService {
  private db: PrismaClient;

  constructor(db: PrismaClient) {
    this.db = db;
  }

  /**
   * Create a new operation in the database
   * @param input - Operation data to create
   * @returns The created operation
   */
  async createOperation(input: CreateOperationInput): Promise<AdminOperation> {
    try {
      const operation = await this.db.adminOperation.create({
        data: {
          shop: input.shop,
          type: input.type,
          status: input.status,
          name: input.name || `Operation ${input.type}`,
          progress: input.progress || 0,
          total: input.total || 0,
          processed: input.processed || 0,
          data: input.data || {},
          bulkOperationId: input.bulkOperationId,
          error: input.error,
        }
      });
      return operation;
    } catch (error) {
      console.error('Failed to create operation:', error);
      throw error;
    }
  }

  /**
   * Get an operation by ID
   * @param id - Operation ID
   * @returns The operation or null if not found
   */
  async getOperation(id: string): Promise<AdminOperation | null> {
    try {
      return await this.db.adminOperation.findUnique({
        where: { id }
      });
    } catch (error) {
      console.error(`Failed to get operation ${id}:`, error);
      throw error;
    }
  }

  /**
   * Get an operation by Shopify bulk operation ID
   * @param bulkOperationId - Shopify bulk operation ID
   * @returns The operation or null if not found
   */
  async getOperationByBulkId(bulkOperationId: string): Promise<AdminOperation | null> {
    try {
      return await this.db.adminOperation.findFirst({
        where: { bulkOperationId }
      });
    } catch (error) {
      console.error(`Failed to get operation by bulk ID ${bulkOperationId}:`, error);
      throw error;
    }
  }

  /**
   * Get operations for a shop with filtering options
   * @param shop - Shop domain
   * @param options - Query options for filtering and pagination
   * @returns Array of matching operations
   */
  async getShopOperations(shop: string, options: OperationQueryOptions = {}): Promise<AdminOperation[]> {
    const {
      type,
      status,
      search,
      limit = 10,
      offset = 0,
      sortBy = 'createdAt',
      sortDir = 'desc',
      createdAt
    } = options;

    try {
      const whereClause: any = { shop };

      if (type) {
        if (Array.isArray(type)) {
          // Filter out undefined values to prevent Prisma validation errors
          const filteredType = type.filter((t): t is NonNullable<typeof t> => t !== undefined);
          if (filteredType.length > 0) {
            whereClause.type = { in: filteredType };
          }
        } else {
          whereClause.type = type;
        }
      }

      if (status) {
        whereClause.status = Array.isArray(status)
          ? { in: status }
          : status;
      }

      if (createdAt) {
        whereClause.createdAt = createdAt;
      }

      if (search) {
        const lowercaseSearch = search.toLowerCase();
        whereClause.OR = [
          { type: { contains: lowercaseSearch, mode: 'insensitive' } },
          { name: { contains: lowercaseSearch, mode: 'insensitive' } },
          { status: { contains: lowercaseSearch, mode: 'insensitive' } },
          { id: { contains: lowercaseSearch, mode: 'insensitive' } },
        ];
      }

      const operations = await this.db.adminOperation.findMany({
        where: whereClause,
        take: limit,
        skip: offset,
        orderBy: { [sortBy]: sortDir }
      });

      return operations;
    } catch (error) {
      console.error(`Failed to get operations for shop ${shop}:`, error);
      throw error;
    }
  }

  /**
   * Count operations for a shop with filtering options
   * @param shop - Shop domain
   * @param options - Query options for filtering
   * @returns Total count of matching operations
   */
  async countShopOperations(shop: string, options: OperationQueryOptions = {}): Promise<number> {
    const { type, status, search, createdAt } = options;

    try {
      const whereClause: any = { shop };

      if (type) {
        if (Array.isArray(type)) {
          // Filter out undefined values to prevent Prisma validation errors
          const filteredType = type.filter((t): t is NonNullable<typeof t> => t !== undefined);
          if (filteredType.length > 0) {
            whereClause.type = { in: filteredType };
          }
        } else {
          whereClause.type = type;
        }
      }

      if (status) {
        whereClause.status = Array.isArray(status)
          ? { in: status }
          : status;
      }

      if (createdAt) {
        whereClause.createdAt = createdAt;
      }

      if (search) {
        const lowercaseSearch = search.toLowerCase();
        whereClause.OR = [
          { type: { contains: lowercaseSearch, mode: 'insensitive' } },
          { name: { contains: lowercaseSearch, mode: 'insensitive' } },
          { status: { contains: lowercaseSearch, mode: 'insensitive' } },
          { id: { contains: lowercaseSearch, mode: 'insensitive' } },
        ];
      }

      const count = await this.db.adminOperation.count({
        where: whereClause
      });

      return count;
    } catch (error) {
      console.error(`Failed to count operations for shop ${shop}:`, error);
      throw error;
    }
  }

  /**
   * Update an existing operation
   * @param id - Operation ID
   * @param data - Data to update
   * @returns The updated operation
   */
  async updateOperation(id: string, data: UpdateOperationInput): Promise<AdminOperation> {
    try {
      // First get the existing operation to merge data
      const existingOperation = await this.db.adminOperation.findUnique({
        where: { id }
      });

      if (!existingOperation) {
        throw new Error(`Operation ${id} not found`);
      }

      const operation = await this.db.adminOperation.update({
        where: { id },
        data: {
          ...(data.status !== undefined && { status: data.status }),
          ...(data.progress !== undefined && { progress: data.progress }),
          ...(data.total !== undefined && { total: data.total }),
          ...(data.processed !== undefined && { processed: data.processed }),
          ...(data.data !== undefined && {
            data: {
              ...(existingOperation.data as Record<string, any> || {}),
              ...data.data
            }
          }),
          ...(data.error !== undefined && { error: data.error }),
          ...(data.shopifyBulkOperationId !== undefined && { bulkOperationId: data.shopifyBulkOperationId }),
          updatedAt: new Date()
        }
      });
      return operation;
    } catch (error) {
      console.error(`Failed to update operation ${id}:`, error);
      throw error;
    }
  }

  /**
   * Check if operation has been cancelled or should be stopped
   * @param id - Operation ID
   * @returns True if operation should stop
   */
  async isOperationCancelled(id: string): Promise<boolean> {
    try {
      const operation = await this.db.adminOperation.findUnique({
        where: { id },
        select: { status: true }
      });

      return operation?.status === AdminOperationStatus.CANCELLED ||
        operation?.status === AdminOperationStatus.FAILED;
    } catch (error) {
      console.error(`Failed to check operation cancellation status for ${id}:`, error);
      return false; // If we can't check, assume not cancelled to be safe
    }
  }

  /**
   * Cancel an operation (mark as cancelled)
   * @param id - Operation ID
   * @param reason - Reason for cancellation
   * @returns The updated operation
   */
  async cancelOperation(id: string, reason?: string): Promise<AdminOperation> {
    try {
      const operation = await this.db.adminOperation.update({
        where: { id },
        data: {
          status: AdminOperationStatus.CANCELLED,
          error: reason || 'Operation cancelled by user',
          updatedAt: new Date()
        }
      });

      return operation;
    } catch (error) {
      console.error(`Failed to cancel operation ${id}:`, error);
      throw error;
    }
  }

  /**
   * Update operation progress
   * @param id - Operation ID
   * @param processed - Number of items processed
   * @param total - Total number of items
   * @returns The updated operation
   */
  async updateProgress(id: string, processed: number, total: number): Promise<AdminOperation> {
    const progress = total > 0 ? (processed / total) * 100 : 0;

    try {
      return await this.updateOperation(id, {
        progress,
        processed,
        total,
        ...(processed >= total && { status: AdminOperationStatus.COMPLETED })
      });
    } catch (error) {
      console.error(`Failed to update progress for operation ${id}:`, error);
      throw error;
    }
  }

  /**
   * Mark an operation as failed with an error message
   * @param id - Operation ID
   * @param error - Error message
   * @returns The updated operation
   */
  async markAsFailed(id: string, error: string): Promise<AdminOperation> {
    try {
      return await this.updateOperation(id, {
        status: AdminOperationStatus.FAILED,
        error
      });
    } catch (e) {
      console.error(`Failed to mark operation ${id} as failed:`, e);
      throw e;
    }
  }

  /**
   * Check if there are any running operations of specific types
   * @param shop - Shop domain
   * @param types - Operation types to check
   * @returns True if any operations are running
   */
  async hasRunningOperations(shop: string, types: (AdminOperationType | string)[]): Promise<boolean> {
    try {
      const runningOperations = await this.getShopOperations(shop, {
        type: types,
        status: AdminOperationStatus.RUNNING,
        limit: 1
      });

      return runningOperations.length > 0;
    } catch (error) {
      console.error(`Failed to check running operations for shop ${shop}:`, error);
      throw error;
    }
  }

  /**
   * Get running operations of specific types
   * @param shop - Shop domain
   * @param types - Operation types to check
   * @returns Array of running operations
   */
  async getRunningOperations(shop: string, types: (AdminOperationType | string)[]): Promise<AdminOperation[]> {
    try {
      return await this.getShopOperations(shop, {
        type: types,
        status: AdminOperationStatus.RUNNING,
        limit: 10
      });
    } catch (error) {
      console.error(`Failed to get running operations for shop ${shop}:`, error);
      throw error;
    }
  }

  /**
   * Delete operations older than a specified number of days
   * @param shop - Shop domain
   * @param days - Days to keep (default: 30)
   * @returns Number of operations deleted
   */
  async deleteOldOperations(shop: string, days = 30): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    try {
      const result = await this.db.adminOperation.deleteMany({
        where: {
          shop,
          createdAt: {
            lt: cutoffDate
          }
        }
      });

      return result.count;
    } catch (error) {
      console.error(`Failed to delete old operations for shop ${shop}:`, error);
      throw error;
    }
  }

  /**
   * Delete a specific operation
   * @param id - Operation ID to delete
   * @returns True if operation was deleted successfully
   */
  async deleteOperation(id: string): Promise<boolean> {
    try {
      await this.db.adminOperation.delete({
        where: { id }
      });
      return true;
    } catch (error) {
      console.error(`Failed to delete operation ${id}:`, error);
      throw error;
    }
  }

  /**
   * Get all unique operation types for a shop
   * @param shop - Shop domain
   * @returns Array of unique operation types
   */
  async getUniqueOperationTypes(shop: string): Promise<string[]> {
    try {
      const operations = await this.db.adminOperation.findMany({
        where: { shop },
        select: { type: true },
        distinct: ['type']
      });

      return operations.map(op => op.type);
    } catch (error) {
      console.error(`Failed to get unique operation types for shop ${shop}:`, error);
      throw error;
    }
  }

  /**
   * Find operation by Shopify bulk operation ID
   * @param shop - Shop domain
   * @param bulkOperationId - Shopify bulk operation ID
   * @returns The operation if found
   */
  async findByBulkOperationId(shop: string, bulkOperationId: string): Promise<AdminOperation | null> {
    try {
      const operation = await this.db.adminOperation.findFirst({
        where: {
          shop,
          bulkOperationId
        }
      });
      return operation;
    } catch (error) {
      console.error(`Failed to find operation by bulk operation ID ${bulkOperationId}:`, error);
      return null;
    }
  }

  /**
   * Get the last operation of a specific type
   * @param shop - Shop domain
   * @param type - Operation type
   * @returns The last operation if found
   */
  async getLastOperation(shop: string, type: AdminOperationType | string): Promise<AdminOperation | null> {
    try {
      const operation = await this.db.adminOperation.findFirst({
        where: {
          shop,
          type
        },
        orderBy: {
          createdAt: 'desc'
        }
      });
      return operation;
    } catch (error) {
      console.error(`Failed to get last operation of type ${type}:`, error);
      return null;
    }
  }

  /**
   * Log to operation data instead of console for better tracking
   * @param operationId - The operation ID to log to (optional, falls back to console if not provided)
   * @param level - Log level: 'info', 'warn', or 'error'
   * @param message - The log message
   * @param data - Optional additional data to include in the log entry
   * @remarks
   * Logs are saved to the operation's data field with timestamps and structured format.
   * Only the last 50 log entries are kept per operation to prevent data bloat.
   * Falls back to console logging if operation logging fails or no operation ID provided.
   */
  async logToOperation(
    operationId: string | undefined,
    level: 'info' | 'warn' | 'error',
    message: string,
    data?: any
  ): Promise<void> {
    if (!operationId) {
      // Fallback to console if no operation ID
      console[level](`[${level.toUpperCase()}] ${message}`, data || '');
      return;
    }

    try {
      const timestamp = new Date().toISOString();
      const logEntry = {
        timestamp,
        level,
        message,
        ...(data && { data })
      };

      // Get current operation data
      const operation = await this.getOperation(operationId);
      if (operation) {
        const currentLogs = (operation.data as any)?.logs || [];
        const updatedLogs = [...currentLogs, logEntry];

        // Keep only last 50 log entries to prevent data bloat
        const trimmedLogs = updatedLogs.slice(-50);

        await this.updateOperation(operationId, {
          data: {
            ...(operation.data as Record<string, any> || {}),
            logs: trimmedLogs,
            lastLogUpdate: timestamp
          }
        });
      }
    } catch (error) {
      // Fallback to console if operation logging fails
      console.error('Failed to log to operation:', error);
      console[level](`[${level.toUpperCase()}] ${message}`, data || '');
    }
  }

  /**
   * Log info level message to operation
   * @param operationId - The operation ID to log to
   * @param message - The log message
   * @param data - Optional additional data
   */
  async logInfo(operationId: string | undefined, message: string, data?: any): Promise<void> {
    return this.logToOperation(operationId, 'info', message, data);
  }

  /**
   * Log warning level message to operation
   * @param operationId - The operation ID to log to
   * @param message - The log message
   * @param data - Optional additional data
   */
  async logWarn(operationId: string | undefined, message: string, data?: any): Promise<void> {
    return this.logToOperation(operationId, 'warn', message, data);
  }

  /**
   * Log error level message to operation
   * @param operationId - The operation ID to log to
   * @param message - The log message
   * @param data - Optional additional data
   */
  async logError(operationId: string | undefined, message: string, data?: any): Promise<void> {
    return this.logToOperation(operationId, 'error', message, data);
  }
}

// Export a singleton instance
const adminOperationsService = new AdminOperationsService(prisma);
export default adminOperationsService;