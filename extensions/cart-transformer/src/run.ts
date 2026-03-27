/**
 * Unified Cart Transformer Function
 *
 * This function orchestrates multiple cart transformation operations:
 * - Package Protection: Dynamic pricing based on cart value percentage
 * - Abandoned Cart Offer: Sets qualifying products to $0.00
 *
 * Each operation is modular and can be enabled/disabled independently.
 * Operations are executed in sequence and their results are combined.
 *
 * CRITICAL: Respects Shopify's logging limits (16 lines, 150 chars/line)
 */

import type { CartOperation, FunctionRunResult, RunInput } from "../generated/api";
import { abandonedCartOfferOperation, packageProtectionOperation, productsDiscounterOperation } from './operations';
import type { OperationContext } from './types';
import { NO_CHANGES } from './types';
import { getOpAbbrev, log, resetLogCount } from './utils';



/**
 * Registry of all available cart transformer operations
 */
const operations = [
  packageProtectionOperation,
  abandonedCartOfferOperation,
  productsDiscounterOperation,
] as const;

/**
 * Creates operation context from input
 */
const createOperationContext = (input: RunInput): OperationContext => ({
  shop: input.shop,
  cart: input.cart,
  timestamp: Date.now(),
});

/**
 * Unified cart transformer function that orchestrates multiple operations
 *
 * @param input - The cart input with lines, shop configuration, and attributes
 * @returns FunctionRunResult with combined transformation operations from all enabled operations
 */
export function run(input: RunInput): FunctionRunResult {
  // Reset log counter for each execution
  resetLogCount();

  log(`CT: Start ${operations.length} ops`);

  const context = createOperationContext(input);
  const allOperations: CartOperation[] = [];
  let successCount = 0;
  let failCount = 0;

  // Execute each operation
  for (const operation of operations) {
    try {
      if (!operation.enabled) continue;

      if (!operation.validate(input)) {
        log(`[${getOpAbbrev(operation.name)}] Val FAIL`);
        failCount++;
        continue;
      }

      const operationResults = operation.execute(input, context);
      allOperations.push(...operationResults);

      if (operationResults.length > 0) {
        log(`[${getOpAbbrev(operation.name)}] OK: ${operationResults.length}i`);
        successCount++;
      } else {
        failCount++;
      }

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      log(`[${getOpAbbrev(operation.name)}] ERR: ${errorMsg.substring(0, 30)}`);
      failCount++;
    }
  }

  // Final summary (always log with force=true)
  log(`CT: ${successCount}/${operations.length} OK, ${allOperations.length} ops`, true);

  // Return combined results
  if (allOperations.length === 0) {
    return NO_CHANGES;
  }

  return {
    operations: allOperations,
  };
}