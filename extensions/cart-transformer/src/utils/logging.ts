/**
 * Optimized logging utility for Shopify Functions
 *
 * CRITICAL: Shopify Functions have strict logging limits:
 * - Maximum 16 lines per function execution
 * - Maximum 150 characters per line
 *
 * Exceeding these limits causes function failure or log truncation.
 */

/**
 * Global log counter to track usage across the function execution
 */
let logCount = 0;

/**
 * Optimized logging function that respects Shopify's limits
 *
 * @param msg - Message to log (will be truncated if > 150 chars)
 * @param force - Force logging even if near limit (use for critical messages)
 */
export const log = (msg: string, force = false): void => {
  // Truncate message if too long
  if (msg.length > 150) {
    msg = msg.substring(0, 147) + '...';
  }

  // Only log if under limit or forced (reserve 2 lines for summary)
  if (force || logCount < 14) {
    console.log(msg);
    logCount++;
  }
};

/**
 * Reset log counter for new function execution
 * MUST be called at the start of each function run
 */
export const resetLogCount = (): void => {
  logCount = 0;
};

/**
 * Get current log count (useful for debugging)
 */
export const getLogCount = (): number => {
  return logCount;
};

/**
 * Check if we're near the logging limit
 */
export const isNearLogLimit = (): boolean => {
  return logCount >= 12; // Leave buffer for final messages
};

/**
 * Abbreviated operation name for compact logging
 */
export const getOpAbbrev = (operationName: string): string => {
  return operationName.substring(0, 3);
};
