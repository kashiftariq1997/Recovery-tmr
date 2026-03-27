import { Prisma } from "@prisma/client";
import { HttpStatusCode } from "axios";
import * as yup from 'yup';
import qs from "qs";
import { authenticate } from "./shopify.server";
import { HttpMethod, ProxyParams } from "./types/Utils";
import { trimObject } from "./utils";
import { AuthenticateAppProxyType, CustomResponseData, CustomResponseDataFormError, CustomResponseDataFormFieldError, ValidationFieldError, CustomResponseMessage, CustomResponseOperation, ShopSettings } from "./types/Utils";
import { UserError } from "./types/codegen/admin/admin.types";
import db from "./db.server";
import queue from "./pqueue.server";
import { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";

// Export the ShopifyMedia and ShopifyBulk classes
export { ShopifyBulk } from "./utils/shopify-bulk.server";
export { ShopifyMedia } from "./utils/shopify-media.server";

/**
 * Gets shop settings from the session storage based on shop handle
 * @param shopHandle - The handle of the shop to get settings for
 * @returns A promise that resolves to the shop settings or null if not found
 */
export async function getShopSettings(shopHandle: string): Promise<ShopSettings | null> {
  try {
    const shopSession = await db.session.findFirst({
      where: { shop: shopHandle }
    });

    if (!shopSession) {
      console.error(`No session found for shop: ${shopHandle}`);
      return null;
    }

    return shopSession.settings as ShopSettings || null;
  } catch (error) {
    console.error(`Error retrieving settings for shop ${shopHandle}:`, error);
    return null;
  }
}

/**
 * Custom error handling class for application-specific error management
 * @remarks
 * Provides standardized error handling for different types of errors including 
 * GraphQL responses, Prisma database errors, and authentication errors.
 */
export class CustomError {
  /**
   * Handles errors caught in action functions
   * @param error - The error object caught in the action
   * @returns A standardized CustomResponse with error details
   */
  static actionCatchError = (error: any) => {
    console.log("actionCatchError", error);
    return this.handle(error);
  };

  /**
   * Handles errors caught in loader functions
   * @param error - The error object caught in the loader
   * @returns A standardized CustomResponse with error details
   */
  static loaderCatchError = (error: any) => {
    console.log("loaderCatchError", error);
    return this.handle(error);
  };

  /**
   * Internal error handling logic for different error types
   * @param error - The error object to handle
   * @returns A standardized CustomResponse with appropriate status and message
   * @private
   */
  private static handle(error: any): CustomResponse {
    if (error instanceof CustomResponse) {
      // TODO: Handle custom response error
      if (error.responseType === "json") {
      } else if (error.responseType === "text") {
      }

      return error;
    }

    if (error instanceof Response && error.status === HttpStatusCode.Unauthorized) return CustomResponse.customJson({
      operation: CustomResponseOperation.FAILURE,
      message: CustomResponseMessage.UNAUTHORIZED,
      error: "Unauthorized",
    }, HttpStatusCode.Unauthorized);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      // TODO: Handle specific Prisma errors here

      // Default generic error
      return CustomResponse.customJson({
        operation: CustomResponseOperation.FAILURE,
        message: CustomResponseMessage.DATABASE,
        error: error.message,
      }, HttpStatusCode.InternalServerError);
    }

    return CustomResponse.customJson({
      operation: CustomResponseOperation.FAILURE,
      message: CustomResponseMessage.UNKNOWN,
      error: error.message,
    }, HttpStatusCode.InternalServerError);
  }

  /**
   * Handles Shopify GraphQL user errors and throws a standardized response
   * @param userErrors - Array of user errors from Shopify GraphQL responses
   * @throws CustomResponse with formatted error details if user errors exist
   * @remarks
   * This method should be called after every GraphQL mutation to handle user errors.
   * It will throw a CustomResponse if errors are found, or return void if no errors.
   */
  static shopifyUserErrors = (userErrors: Pick<UserError, "field" | "message">[] | undefined) => {
    if (!userErrors || userErrors.length === 0) return;
    console.error(JSON.stringify(userErrors, null, 2));

    const stringFormattedErrors = userErrors.map(error => `${error.field}: ${error.message}`).join(", ");
    throw CustomResponse.customJson({
      operation: CustomResponseOperation.FAILURE,
      message: CustomResponseMessage.SHOPIFY_GRAPHQL_ERROR,
      error: stringFormattedErrors,
    }, HttpStatusCode.BadRequest);
  }
}

/**
 * Authentication utility class for handling app proxy requests
 * @remarks
 * Provides methods to authenticate and validate app proxy requests with different access levels.
 */
export class Authenticate {
  /**
   * Authenticates app proxy requests with optional protection levels
   * @param request - The incoming HTTP request
   * @param type - The authentication type/protection level required
   * @returns Object containing admin context, session, storefront, search params, and liquid context
   * @throws Response with 401 status if admin context is not available
   * @throws Response with 403 status if protected access is required but customer is not logged in
   * @template ExtendedProxyParams - Extended type for search parameters beyond the base ProxyParams
   */
  static appProxy = async <ExtendedProxyParams>(request: Request, type: AuthenticateAppProxyType = AuthenticateAppProxyType.PUBLIC) => {
    const { admin, session, storefront, liquid } = await authenticate.public.appProxy(request);
    if (!admin) throw new Response(null, { status: HttpStatusCode.Unauthorized });

    const url = new URL(request.url);
    const searchParams = Object.fromEntries(url.searchParams) as ExtendedProxyParams extends ProxyParams ? ExtendedProxyParams : ProxyParams;

    // Guards
    if ((type == AuthenticateAppProxyType.PROTECTED || type == AuthenticateAppProxyType.PROTECTED_API) && !searchParams.logged_in_customer_id) throw new Response(null, { status: HttpStatusCode.Forbidden });

    return {
      admin,
      session,
      storefront,
      searchParams,
      liquid
    }
  }
}

/**
 * GraphQL utility class for executing Shopify Admin API queries with rate limiting
 * @remarks
 * Provides a standardized way to execute GraphQL operations through the queue system
 * to handle Shopify's API rate limits and include proper error handling.
 */
export class GraphQL {
  /**
   * Executes a GraphQL query or mutation through the rate-limited queue system
   * @param admin - Shopify Admin API context
   * @param query - The GraphQL query or mutation string
   * @param variables - Variables to pass to the GraphQL operation
   * @returns Promise resolving to the parsed JSON response
   * @throws Error if the GraphQL operation fails or returns errors
   * @remarks
   * This method automatically handles:
   * - Rate limiting through the queue system
   * - Error logging and propagation
   * - JSON response parsing
   * - User error checking for mutations
   *
   * @example
   * ```typescript
   * const response = await GraphQL.execute(admin, GET_PRODUCT, {
   *   variables: { id: 'gid://shopify/Product/123' }
   * });
   *
   * const product = response.data.product;
   * ```
   */
  static async execute<T = any, U = any>(
    admin: AdminApiContextWithoutRest,
    query: string,
    options: {
      variables?: U;
    } = {}
  ): Promise<T> {
    try {
      const response = await queue.add(() =>
        admin.graphql(query, {
          variables: options.variables || {}
        }).catch((error: any) => {
          console.error('GraphQL execution error:', error);
          throw error;
        })
      );

      const responseJson = await response?.json();
      return responseJson?.data as T;
    } catch (error) {
      console.error('GraphQL.execute failed:', error);
      throw error;
    }
  }
}

/**
 * Custom response class extending the standard Response with additional functionality
 * @remarks
 * Provides methods for creating standardized JSON and text responses with proper headers
 * and includes development-specific utilities.
 */
export class CustomResponse extends Response {
  responseType: "json" | "text";

  constructor(body: BodyInit | null, options: ResponseInit, responseType: "json" | "text") {
    super(body, options);
    this.responseType = responseType;
  }

  /**
   * Creates a standardized JSON response
   * @param data - The data object to include in the response
   * @param status - HTTP status code (defaults to 200)
   * @param headers - Additional headers to include
   * @returns CustomResponse instance with JSON content type
   */
  static customJson = (
    data: CustomResponseData,
    status: HttpStatusCode = HttpStatusCode.Ok,
    headers: Record<string, string> = {}
  ) => {
    return new CustomResponse(JSON.stringify(data), {
      status,
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
    }, "json");
  };

  /**
   * Creates a standardized text response
   * @param data - The text content to include in the response
   * @param status - HTTP status code (defaults to 200)
   * @param headers - Additional headers to include
   * @returns CustomResponse instance with text content type
   */
  static customText = (
    data: string,
    status: HttpStatusCode = HttpStatusCode.Ok,
    headers: Record<string, string> = {}
  ) => {
    return new CustomResponse(data, {
      status,
      headers: {
        "Content-Type": "text/plain",
        ...headers,
      },
    }, "text");
  };

  /**
   * Returns the provided object in development, null in production
   * @param object - Object to conditionally return based on environment
   * @returns The object in development, null in production
   * @remarks
   * Useful for including debug information that should not be exposed in production
   */
  static meta = (object: any): any => {
    if (process.env.NODE_ENV === "production") return null;
    return object;
  }
}

/**
 * Request parsing utility class for handling different content types
 * @remarks
 * Provides methods to parse request bodies and query parameters from various content types
 * including JSON, form data, and method override detection.
 */
export class CustomRequest {
  /**
   * Extracts and parses body and query parameters from a request
   * @param request - The HTTP request to parse
   * @returns Object containing parsed body and URL parameters
   * @template bodyType - Type of the expected request body
   * @template paramsType - Type of the expected query parameters
   * @remarks
   * Handles both JSON and form data content types, preserving File objects from form data.
   * All values are trimmed using the trimObject utility.
   */
  static data = async <bodyType = any, paramsType = any>(request: Request) => {
    const contentType = request.headers.get("Content-Type");

    const returnObject: { body: bodyType | null, params: any } = {
      body: null,
      params: null,
    };

    const url = new URL(request.url);
    returnObject.params = Object.fromEntries(url.searchParams) as paramsType;

    if (contentType) if (contentType.includes("application/json")) {
      const json = await request.json();
      returnObject.body = trimObject<bodyType>(json);
    } else {
      const formData = await request.formData();
      const parsedFormData = qs.parse(new URLSearchParams(formData as any).toString());
      returnObject.body = trimObject<bodyType>(parsedFormData as any);
      // Restore File objects
      for (const [key, value] of formData.entries()) {
        if (value instanceof File && value.name) {
          (returnObject.body as any)[key] = value;
        }
      }
    };

    return returnObject;
  }

  /**
   * Checks if a POST request includes a method override and returns the intended HTTP method
   * @param request - The incoming request object
   * @returns The overridden method or the original method if no override exists
   * @remarks
   * This is useful for HTML forms that can only use GET/POST but need to perform PUT/PATCH/DELETE operations.
   * Checks both the X-HTTP-Method-Override header and _method query parameter.
   */
  static getMethodOverride = (request: Request): HttpMethod => {
    if (request.method !== HttpMethod.POST) return request.method as HttpMethod;

    const validMethods = Object.values(HttpMethod);

    const headerOverride = request.headers.get('X-HTTP-Method-Override');
    if (headerOverride) {
      const normalizedMethod = headerOverride.trim().toUpperCase();
      if (validMethods.includes(normalizedMethod as HttpMethod)) return normalizedMethod as HttpMethod;
      console.warn(`Invalid method override in header: ${headerOverride}`);
    }

    const url = new URL(request.url);
    const queryOverride = url.searchParams.get('_method');
    if (queryOverride) {
      const normalizedMethod = queryOverride.trim().toUpperCase();
      if (validMethods.includes(normalizedMethod as HttpMethod)) return normalizedMethod as HttpMethod;
      console.warn(`Invalid method override in query: ${queryOverride}`);
    }

    return HttpMethod.POST;
  }
}

/**
 * Yup validation utility class for form and data validation
 * @remarks
 * Provides methods to validate data using Yup schemas and format validation errors
 * in a standardized format compatible with the application's error handling.
 */
export class Yup {
  /**
   * Validates fields against a Yup schema and throws formatted errors
   * @param fields - The data object to validate
   * @param fields_validation - The Yup schema object for validation
   * @throws CustomResponse with validation errors if validation fails
   * @remarks
   * Performs synchronous validation and formats errors for consistent client-side handling.
   * Validation errors are formatted using the formatProblem method.
   */
  static validate = (fields: { [key: string]: any }, fields_validation: yup.AnyObject) => {
    const FieldsValidation = yup.object(fields_validation);
    interface CustomerRegisterData extends yup.InferType<typeof FieldsValidation> { };

    try {
      FieldsValidation.validateSync(fields, { abortEarly: false });
    } catch (error) {
      const problem = error as yup.ValidationError;

      throw CustomResponse.customJson({
        operation: CustomResponseOperation.FAILURE,
        message: CustomResponseMessage.VALIDATION,
        error: problem.message,
        form: Yup.formatProblem(problem),
      }, HttpStatusCode.BadRequest);
    }
  };

  /**
   * Formats Yup validation errors into a standardized structure
   * @param error - The Yup ValidationError to format
   * @returns Formatted error object with field-specific error messages
   * @remarks
   * Converts Yup's internal error format into the application's standard form error format
   * for consistent client-side error handling and display.
   */
  static formatProblem = (error: yup.ValidationError) => {
    const formattedErrors: CustomResponseDataFormError = {
      posted_successfully: false,
      errors: null
    };

    const errors: CustomResponseDataFormFieldError[] = [];
    error.inner.forEach((e) => {
      const field = e.path || "unknown";

      const messages = e.errors as ValidationFieldError[] || [];
      if (messages.length > 0) errors.push({ field, messages });
    });

    if (errors.length > 0) formattedErrors.errors = errors;
    return formattedErrors;
  }
}

/**
 * ResponseHelper class provides utility methods for creating standardized API responses
 * @remarks
 * Similar to Remix's json helper but with additional functionality for CORS handling,
 * error responses, and no-content responses. Used primarily for public endpoints
 * and cross-origin requests that don't use the CustomResponse class.
 */
export class ResponseHelper {
  /**
   * Creates a JSON response with appropriate headers
   * @param data - The data to be serialized as JSON and included in the response body
   * @param init - Optional response initialization options
   * @returns A Response object with the provided data and headers
   * @template T - Type of the data being serialized
   * @remarks
   * Automatically sets the Content-Type header to application/json if not already present.
   * Prefer using CustomResponse.customJson() for internal app responses.
   */
  static json<T>(data: T, init: ResponseInit = {}): Response {
    const headers = new Headers(init.headers);

    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json; charset=utf-8");

    return new Response(JSON.stringify(data), {
      ...init,
      headers
    });
  }

  /**
   * Creates a CORS-enabled JSON response for cross-origin requests
   * @param data - The data to be serialized as JSON and included in the response body
   * @param init - Optional response initialization options
   * @returns A Response object with CORS headers and the provided data
   * @template T - Type of the data being serialized
   * @remarks
   * Automatically adds CORS headers allowing all origins and common HTTP methods.
   * Use this for public API endpoints that need to be accessed from external domains.
   */
  static corsJson<T>(data: T, init: ResponseInit = {}): Response {
    const headers = new Headers(init.headers);

    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, X-Shopify-Shop-Domain");

    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json; charset=utf-8");

    return new Response(JSON.stringify(data), {
      ...init,
      headers
    });
  }

  /**
   * Creates a "no content" response (HTTP 204)
   * @param init - Optional response initialization options
   * @returns A Response object with 204 status code
   * @remarks
   * Used for successful operations that don't need to return data,
   * such as DELETE operations or successful form submissions.
   */
  static noContent(init: ResponseInit = {}): Response {
    return new Response(null, {
      ...init,
      status: 204
    });
  }

  /**
   * Creates a CORS-enabled "no content" response (HTTP 204)
   * @param init - Optional response initialization options
   * @returns A Response object with 204 status code and CORS headers
   * @remarks
   * Combines no-content response with CORS headers for cross-origin DELETE
   * operations or other successful operations that don't return data.
   */
  static corsNoContent(init: ResponseInit = {}): Response {
    const headers = new Headers(init.headers);
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, X-Shopify-Shop-Domain");
    return new Response(null, {
      ...init,
      status: 204,
      headers
    });
  }

  /**
   * Creates an error response with appropriate status code
   * @param message - Error message or object to include in the response
   * @param status - HTTP status code for the error (defaults to 400)
   * @param init - Optional additional response initialization options
   * @returns A Response object representing an error
   * @remarks
   * Formats error messages in a consistent structure. If a string is provided,
   * it's wrapped in an error object. For internal app errors, prefer using
   * CustomError class methods instead.
   */
  static errorJson(message: string | object, status = 400, init: ResponseInit = {}): Response {
    const headers = new Headers(init.headers);

    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json; charset=utf-8");

    const errorBody = typeof message === 'string'
      ? { error: message }
      : { error: message };

    return new Response(JSON.stringify(errorBody), {
      ...init,
      status,
      headers
    });
  }
}

