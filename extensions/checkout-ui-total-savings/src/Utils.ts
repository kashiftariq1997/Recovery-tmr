// Utility functions for Total Savings extension

/**
 * Debug logging utility
 * Logs messages to console only when debug logging is enabled
 */
export function debugLog(
  component: string,
  message: string,
  data?: unknown,
  enableDebugLogs = false,
) {
  if (enableDebugLogs) {
    // eslint-disable-next-line no-console
    console.debug(`[${component}] ${message}`, data || "");
  }
}

/**
 * Safely parse a number from string or number input
 * Returns 0 if parsing fails
 */
export function safeParseNumber(value: string | number): number {
  const parsed = typeof value === "string" ? parseFloat(value) : value;
  return isNaN(parsed) ? 0 : parsed;
}

