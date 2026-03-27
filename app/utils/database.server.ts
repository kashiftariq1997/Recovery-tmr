import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import { DatabaseError, PrismaErrorCode } from "../types/Database";

export function handleDatabaseError(error: unknown): DatabaseError {
  if (error instanceof PrismaClientKnownRequestError) {
    switch (error.code) {
      case PrismaErrorCode.CONNECTION_POOL_TIMEOUT:
        return {
          code: 'CONNECTION_POOL_TIMEOUT',
          message: 'Database connection pool exhausted. Please try again.',
          isRetryable: true,
          retryAfter: 5000, // 5 seconds
        };

      case PrismaErrorCode.RECORD_NOT_FOUND:
        return {
          code: 'RECORD_NOT_FOUND',
          message: 'The requested record was not found.',
          isRetryable: false,
        };

      case PrismaErrorCode.UNIQUE_CONSTRAINT_VIOLATION:
        return {
          code: 'DUPLICATE_RECORD',
          message: 'A record with this information already exists.',
          isRetryable: false,
        };

      case PrismaErrorCode.FOREIGN_KEY_CONSTRAINT_VIOLATION:
        return {
          code: 'INVALID_REFERENCE',
          message: 'The operation references data that does not exist.',
          isRetryable: false,
        };

      case PrismaErrorCode.TRANSACTION_CONFLICT:
        return {
          code: 'TRANSACTION_CONFLICT',
          message: 'A conflict occurred while processing the request.',
          isRetryable: true,
          retryAfter: 2000, // 2 seconds
        };

      case PrismaErrorCode.DEADLOCK_DETECTED:
        return {
          code: 'DEADLOCK_DETECTED',
          message: 'A database deadlock was detected. Please try again.',
          isRetryable: true,
          retryAfter: 1000, // 1 second
        };

      case PrismaErrorCode.QUERY_TIMEOUT:
        return {
          code: 'QUERY_TIMEOUT',
          message: 'Database query timed out. Please try again.',
          isRetryable: true,
          retryAfter: 3000, // 3 seconds
        };

      case PrismaErrorCode.DATABASE_UNREACHABLE:
        return {
          code: 'DATABASE_UNREACHABLE',
          message: 'Unable to reach the database. Please try again.',
          isRetryable: true,
          retryAfter: 5000, // 5 seconds
        };

      case PrismaErrorCode.DATABASE_TIMEOUT:
        return {
          code: 'DATABASE_TIMEOUT',
          message: 'Database connection timed out. Please try again.',
          isRetryable: true,
          retryAfter: 3000, // 3 seconds
        };

      case PrismaErrorCode.DATABASE_ACCESS_DENIED:
        return {
          code: 'DATABASE_ACCESS_DENIED',
          message: 'Database access denied. Please check credentials.',
          isRetryable: false,
        };

      default:
        return {
          code: 'DATABASE_ERROR',
          message: `Database error occurred: ${error.code}`,
          isRetryable: false,
        };
    }
  }

  // Handle general errors
  if (error instanceof Error) {
    if (error.message.includes('timeout')) {
      return {
        code: 'TIMEOUT',
        message: 'The request timed out. Please try again.',
        isRetryable: true,
        retryAfter: 3000,
      };
    }

    if (error.message.includes('connection')) {
      return {
        code: 'CONNECTION_ERROR',
        message: 'Unable to connect to the database. Please try again.',
        isRetryable: true,
        retryAfter: 5000,
      };
    }
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: 'An unexpected error occurred.',
    isRetryable: false,
  };
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const dbError = handleDatabaseError(error);

      if (!dbError.isRetryable || attempt === maxRetries) {
        throw error;
      }

      const delay = dbError.retryAfter || (baseDelay * Math.pow(2, attempt - 1));
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}