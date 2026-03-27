/**
 * Prisma error codes as constants for type safety
 * Reference: https://www.prisma.io/docs/reference/api-reference/error-reference
 */
export const PrismaErrorCode = {
  // Connection and timeout errors
  CONNECTION_POOL_TIMEOUT: 'P2024',
  QUERY_TIMEOUT: 'P2008',

  // Data validation and constraint errors
  UNIQUE_CONSTRAINT_VIOLATION: 'P2002',
  FOREIGN_KEY_CONSTRAINT_VIOLATION: 'P2003',
  RECORD_NOT_FOUND: 'P2025',

  // Transaction and concurrency errors
  TRANSACTION_CONFLICT: 'P2034',
  DEADLOCK_DETECTED: 'P2028',

  // Database connection errors
  DATABASE_UNREACHABLE: 'P1001',
  DATABASE_TIMEOUT: 'P1008',
  DATABASE_ACCESS_DENIED: 'P1002',
} as const;

export type PrismaErrorCodeType = typeof PrismaErrorCode[keyof typeof PrismaErrorCode];

export interface DatabaseError {
  code: string;
  message: string;
  isRetryable: boolean;
  retryAfter?: number;
}