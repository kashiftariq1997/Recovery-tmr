import { HttpStatusCode } from "axios";
import { ActionFunction, ActionFunctionArgs, json } from "@remix-run/node";
import { authenticate } from "~/shopify.server";
import { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import { Session } from "@shopify/shopify-app-remix/server";

/**
 * Defines the standardized response structure for all action operations
 * @template T - The data type to be returned in case of success
 */
export type ActionResponse<T = unknown> = {
  /**
   * Indicates whether the operation was successful
   */
  success: boolean;

  /**
   * Optional success message to display to the user
   */
  message?: string;

  /**
   * Optional data payload returned on successful operations
   */
  data?: T;

  /**
   * Optional error message or array of error messages returned on failed operations
   */
  error?: string | string[];
};

/**
 * Type definition for action handler functions that process specific action types
 * @template InputType - The expected input parameters for the action
 * @template OutputType - The expected output type for the action response
 */
export type ActionHandler<InputType = unknown, OutputType = unknown> = (
  params: {
    /**
     * The Shopify Admin API context for making authenticated API calls
     */
    admin: AdminApiContextWithoutRest;

    /**
     * The authenticated user session information
     */
    session: Session;

    /**
     * The input parameters provided in the request
     */
    input: InputType;
  }
) => Promise<ActionResponse<OutputType>>;

/**
 * Maps action type identifiers to their respective handler functions
 * Used to create a registry of available actions for a route
 */
export type ActionProcessor = {
  /**
   * Each key is an action identifier and the value is the handler for that action
   */
  [actionType: string]: ActionHandler<any, any>;
};

/**
 * Creates a success response with optional data and message
 * @param data - The data to return
 * @param message - A success message
 * @returns An ActionResponse object indicating success
 */
export function createSuccessResponse<T>(data?: T, message?: string): ActionResponse<T> {
  return {
    success: true,
    data,
    message,
  };
}

/**
 * Creates an error response with optional error message
 * @param error - The error message or array of error messages
 * @returns An ActionResponse object indicating failure
 */
export function createErrorResponse(error: string | string[]): ActionResponse<never> {
  return {
    success: false,
    error,
  };
}

/**
 * Process an action request with the given handlers
 *
 * @param actionRequest - The action request data containing the action type and parameters
 * @param handlers - The map of action handlers
 * @param context - The context containing admin and session objects
 * @returns A Response object with the action result
 */
export async function processAction(
  actionRequest: any,
  handlers: ActionProcessor,
  context: { admin: any; session: any }
): Promise<Response> {
  const { admin, session } = context;
  const action = actionRequest.action;

  // Verify that a handler exists for the requested action
  const handler = handlers[action];
  if (!handler) {
    return new Response(
      JSON.stringify({
        success: false,
        error: `Unknown action: ${action}`
      }),
      { status: HttpStatusCode.BadRequest, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    // Execute the handler with the provided context and input
    const result = await handler({
      admin,
      session,
      input: actionRequest
    });

    // Return a response with the appropriate status code based on success
    return new Response(
      JSON.stringify(result),
      {
        status: result.success ? HttpStatusCode.Ok : HttpStatusCode.BadRequest,
        headers: { "Content-Type": "application/json" }
      }
    );
  } catch (error) {
    console.error(`Error in action ${action}:`, error);

    // Handle unexpected errors
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      }),
      {
        status: HttpStatusCode.InternalServerError,
        headers: { "Content-Type": "application/json" }
      }
    );
  }
}

/**
 * Creates a Remix action function with integrated authentication and error handling
 *
 * This function simplifies the creation of Remix action functions by handling:
 * 1. Authentication with the Shopify Admin API
 * 2. Request body parsing from both JSON and FormData
 * 3. Action routing to the appropriate handler
 * 4. Response formatting and error handling
 *
 * @param handlers - The map of action handlers to use in this route
 * @param options - Optional configuration for the action function
 * @returns A Remix action function that handles authentication and request parsing
 *
 * @example
 * // Create an action function with automatic authentication and parsing
 * export const action = createAction({
 *   saveSettings: async ({ session, input }) => {
 *     // Implementation...
 *     return createSuccessResponse(data);
 *   },
 *   deleteItem: async ({ admin, input }) => {
 *     // Implementation...
 *     return createSuccessResponse();
 *   }
 * });
 */
export function createAction(
  handlers: ActionProcessor,
  options: {
    /**
     * Whether to use admin authentication (true) or public authentication (false)
     * @default true
     */
    adminAuth?: boolean;

    /**
     * Optional source identifier for logging or tracking
     */
    source?: string;
  } = {}
): ActionFunction {
  const { adminAuth = true } = options;

  return async (args: ActionFunctionArgs) => {
    try {
      // Handle authentication with Shopify
      // Note: Commented code is kept for reference of alternative authentication methods
      // const { admin, session } = adminAuth
      //   ? await authenticate.admin(args.request)
      //   : await unauthenticated.admin('store');

      const { admin, session } = await authenticate.admin(args.request);

      // Parse the request body based on content type to avoid consuming body twice
      let body: any;
      const contentType = args.request.headers.get("content-type") || "";

      if (contentType.includes("application/json")) {
        body = await args.request.json();
      } else {
        // Assume form data for non-JSON requests
        const formData = await args.request.formData();
        body = Object.fromEntries(formData);
      }

      // Verify that an action is specified in the request
      if (!body.action) {
        return json({
          success: false,
          error: "Missing 'action' field in request body"
        }, { status: HttpStatusCode.BadRequest });
      }

      // Verify that a handler exists for the requested action
      const handler = handlers[body.action];
      if (!handler) {
        return json({
          success: false,
          error: `Unknown action: ${body.action}`
        }, { status: HttpStatusCode.BadRequest });
      }

      // Execute the handler with the provided context and input
      const result = await handler({
        admin,
        session,
        input: body
      });

      // Return the result with the appropriate status code
      return json(result, {
        status: result.success ? HttpStatusCode.Ok : HttpStatusCode.BadRequest
      });
    } catch (error) {
      console.error("Action error:", error);

      // Handle unexpected errors
      return json({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      }, { status: HttpStatusCode.InternalServerError });
    }
  };
}
