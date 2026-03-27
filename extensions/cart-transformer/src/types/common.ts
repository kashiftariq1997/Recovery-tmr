/**
 * Common types shared across all cart transformer operations
 */

import type { CartOperation, RunInput } from "../../generated/api";

// Re-export RunInput for convenience
export type { CartOperation, RunInput } from "../../generated/api";

/**
 * Context passed to each operation during execution
 */
export interface OperationContext {
  shop: RunInput["shop"];
  cart: RunInput["cart"];
  timestamp: number;
}



/**
 * Interface that all cart transform operations must implement
 */
export interface CartTransformOperation {
  name: string;
  description: string;
  enabled: boolean;
  validate(input: RunInput): boolean;
  execute(input: RunInput, context: OperationContext): CartOperation[];
}

/**
 * All possible transformation types across operations
 */
export type TransformationType =
  | 'PACKAGE_PROTECTION'
  | 'ABANDONED_CART_OFFER'
  | 'PRODUCTS_DISCOUNTER'
  | 'NONE';

/**
 * Common interface for cart line processing results
 */
export interface CartLineProcessingResult {
  status: '✅' | '❌';
  adjustedPrice: number;
  adjustment: number;
  transformationType: TransformationType;
  originalPrice: number;
  quantity: number;
  variantId: string;
}

/**
 * Type alias for cart lines from the RunInput
 */
export type CartLine = RunInput['cart']['lines'][0];

/**
 * Empty operations result object to return when no transformations apply
 */
export const NO_CHANGES: { operations: CartOperation[] } = {
  operations: [],
};
