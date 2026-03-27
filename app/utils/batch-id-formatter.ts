/**
 * Utility functions for formatting batch IDs
 */

/**
 * Supported batch ID prefixes
 */
const BATCH_PREFIXES = ['batch_', 'rollback_', 'single-'] as const;

/**
 * Parse batch ID and extract the timestamp
 * Batch IDs are in format: PREFIX_TIMESTAMP or single-VARIANT_ID-TIMESTAMP
 * Supported formats:
 * - batch_TIMESTAMP (e.g., batch_1761910678543)
 * - rollback_TIMESTAMP (e.g., rollback_1761910678543)
 * - single-VARIANT_ID-TIMESTAMP (e.g., single-12345-1761910678543)
 */
export function parseBatchId(batchId: string): Date | null {
  if (!batchId) {
    return null;
  }

  // Special case: single operations have format single-VARIANT_ID-TIMESTAMP
  if (batchId.startsWith('single-')) {
    // Try to extract timestamp from the end
    const parts = batchId.split('-');
    if (parts.length >= 3) {
      // Last part should be the timestamp
      const timestamp = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(timestamp) && timestamp.toString().length === 13) {
        return new Date(timestamp);
      }
    }
    return null;
  }

  // Find matching prefix
  const prefix = BATCH_PREFIXES.find(p => batchId.startsWith(p));
  if (!prefix) {
    return null;
  }

  // Extract timestamp after prefix
  const timestamp = parseInt(batchId.substring(prefix.length), 10);
  if (isNaN(timestamp)) {
    return null;
  }

  return new Date(timestamp);
}

/**
 * Extract the prefix from a batch ID
 */
export function getBatchPrefix(batchId: string): string | null {
  if (!batchId) {
    return null;
  }

  const prefix = BATCH_PREFIXES.find(p => batchId.startsWith(p));
  return prefix ? prefix.replace('_', '').replace('-', '') : null;
}

/**
 * Format batch ID as a readable date
 * Returns formatted date or fallback to short ID if parsing fails
 */
export function formatBatchId(batchId: string, format: 'short' | 'medium' | 'long' = 'medium'): string {
  const date = parseBatchId(batchId);
  const prefix = getBatchPrefix(batchId);

  if (!date) {
    // Fallback for special cases or malformed IDs
    if (batchId.startsWith('single-')) {
      return 'Individual';
    }
    return `#${batchId.substring(0, 8)}`;
  }

  // Format the date
  let formattedDate: string;
  switch (format) {
    case 'short':
      // Format: Dec 31
      formattedDate = new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
      }).format(date);
      break;

    case 'medium':
      // Format: Dec 31, 2:45 PM
      formattedDate = new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(date);
      break;

    case 'long':
      // Format: December 31, 2025, 2:45:30 PM
      formattedDate = new Intl.DateTimeFormat('en-US', {
        dateStyle: 'long',
        timeStyle: 'medium',
      }).format(date);
      break;

    default:
      formattedDate = new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
  }

  // Add prefix label for special batch types
  switch (prefix) {
    case 'rollback':
      return `Rollback - ${formattedDate}`;
    case 'single':
      return `Individual - ${formattedDate}`;
    default:
      return formattedDate;
  }
}

/**
 * Get a display title for the batch
 * Returns "Batch from [date]", "Rollback from [date]", or similar
 */
export function getBatchDisplayTitle(batchId: string): string {
  const date = parseBatchId(batchId);
  const prefix = getBatchPrefix(batchId);

  if (!date) {
    if (batchId.startsWith('single-')) {
      return 'Individual Operation';
    }
    return `Batch ${batchId.substring(0, 8)}`;
  }

  // Format: Dec 31, 2:45 PM
  const formattedDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);

  // Customize title based on prefix
  switch (prefix) {
    case 'rollback':
      return `Rollback from ${formattedDate}`;
    case 'batch':
      return `Batch from ${formattedDate}`;
    case 'single':
      return `Individual Operation from ${formattedDate}`;
    default:
      return `Operation from ${formattedDate}`;
  }
}
