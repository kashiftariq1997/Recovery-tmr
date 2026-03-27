/**
 * API route for operations-related actions
 * This centralizes all operations actions so they can be called from any component
 */
import { LoaderFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import adminOperationsService from "../services/admin-operations.server";

// Define input types for stronger type safety
type GetOperationInput = { operationId: string };
type OperationTypeInput = { operationType: string };
type StartOperationInput = {
  type: string;
  data?: Record<string, any>;
  name?: string;
};

/**
 * Helper function to fetch the latest operation by type
 * Returns the most recent operation regardless of status
 * @param shop - Shop identifier
 * @param operationType - Type of operation to fetch
 * @returns The latest operation or null if none found
 */
async function fetchLatestOperationByType(shop: string, operationType: string) {
  const operations = await adminOperationsService.getShopOperations(shop, {
    type: operationType,
    limit: 1,
    sortBy: 'updatedAt',
    sortDir: 'desc'
  });

  return operations.length > 0 ? operations[0] : null;
}

/**
 * Action handlers for operations
 */
const actionHandlers: ActionProcessor = {
  /**
   * Gets an operation by its ID
   * @param session - Current session
   * @param input - Input containing the operation ID
   * @returns The operation or error response
   */
  getOperation: async ({ session, input }) => {
    const { operationId } = input as GetOperationInput;

    try {
      if (!operationId) {
        return createErrorResponse("Operation ID is required");
      }

      const operation = await adminOperationsService.getOperation(operationId);

      if (!operation) {
        return createErrorResponse(`Operation not found: ${operationId}`);
      }

      // Check if operation belongs to this shop
      if (operation.shop !== session.shop) {
        return createErrorResponse("Unauthorized access to operation");
      }

      return createSuccessResponse(operation, "Operation fetched successfully");
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Gets the latest operation of a specific type
   * Returns the most recent operation regardless of status
   * @param session - Current session
   * @param input - Operation type to retrieve
   * @returns The latest operation of the specified type
   */
  getLatestOperationByType: async ({ session, input }) => {
    const { operationType } = input as OperationTypeInput;

    try {
      if (!operationType) {
        return createErrorResponse("Operation type is required");
      }

      const operation = await fetchLatestOperationByType(session.shop, operationType);

      if (!operation) {
        return createSuccessResponse(null, "No operations found");
      }

      return createSuccessResponse(operation, "Latest operation fetched successfully");
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Starts a new operation
   * @param admin - Shopify admin API
   * @param session - Current session
   * @param input - Operation details
   * @returns The created operation
   */
  startOperation: async ({ admin, session, input }) => {
    const { type, data, name } = input as StartOperationInput;

    try {
      if (!type) {
        return createErrorResponse("Operation type is required");
      }

      // Create a new operation in the database
      const operation = await adminOperationsService.createOperation({
        shop: session.shop,
        type,
        status: "PENDING",
        name: name || `Operation ${type}`,
        data: data || {},
      });

      return createSuccessResponse(operation, "Operation started successfully");
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Cancels an operation
   * @param session - Current session
   * @param input - Operation ID to cancel
   * @returns Success or error response
   */
  cancelOperation: async ({ session, input }) => {
    const { operationId } = input as GetOperationInput;

    try {
      if (!operationId) {
        return createErrorResponse("Operation ID is required");
      }

      const operation = await adminOperationsService.getOperation(operationId);

      if (!operation) {
        return createErrorResponse(`Operation not found: ${operationId}`);
      }

      // Check if operation belongs to this shop
      if (operation.shop !== session.shop) {
        return createErrorResponse("Unauthorized access to operation");
      }

      // Check if operation can be cancelled
      if (operation.status !== "PENDING" && operation.status !== "RUNNING") {
        return createErrorResponse(`Cannot cancel operation with status: ${operation.status}`);
      }

      // Cancel the operation
      const updatedOperation = await adminOperationsService.updateOperation(operationId, {
        status: "CANCELLED",
      });

      return createSuccessResponse(updatedOperation, "Operation cancelled successfully");
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },
};

/**
 * Action function for operations API
 */
export const action = createAction(actionHandlers, {
  source: "operations",
});

/**
 * Loader function for operations API
 * Can be used for direct API access via GET requests
 */
export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);

  const url = new URL(request.url);
  const operationId = url.searchParams.get("operationId");
  const operationType = url.searchParams.get("operationType");

  if (operationId) {
    const operation = await adminOperationsService.getOperation(operationId);

    // Check if operation belongs to this shop
    if (operation && operation.shop !== session.shop) {
      return { operation: null, error: "Unauthorized access to operation" };
    }

    return { operation };
  }

  if (operationType) {
    const operation = await fetchLatestOperationByType(session.shop, operationType);
    return { operation };
  }

  return { message: "Please provide operationId or operationType parameter" };
}