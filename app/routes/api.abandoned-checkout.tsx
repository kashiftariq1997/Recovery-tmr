import { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { HttpStatusCode } from "axios";
import prisma from "../db.server";
import * as yup from 'yup';
import { ValidationFieldError } from "../types/Utils";
import { ResponseHelper } from "~/utils.server";

// Define the validation schema for the request
const validationSchema = yup.object({
  checkoutToken: yup.string().required(ValidationFieldError.REQUIRED)
});

// Define the input type
type InputType = {
  checkoutToken: string;
};

// Define the response type
type ResponseType = {
  id: string;
  checkoutToken: string;
  email: string | null;
  phone: string | null;
  totalPrice: string;
  subtotalPrice: string;
  lineItems: any;
  shippingAddress: any | null;
  billingAddress: any | null;
  abandonedAt: string;
  source: string;
  isValid: boolean;
} | null;

// Define debug info type
type DebugInfo = {
  searchToken: string;
  foundCheckout: boolean;
  isValidCheckout: boolean;
  checkoutSource?: string;
  errorMessage?: string;
};

/**
 * Loader function to handle GET requests
 * @param request - The incoming HTTP request
 * @returns Method not allowed error for GET requests
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  return ResponseHelper.corsNoContent();
};

/**
 * Action function to handle POST and OPTIONS requests
 * @param request - The incoming HTTP request
 * @returns Response with abandoned checkout data or appropriate error
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  console.log("+++++ Abandoned Checkout API Action +++++");
  try {
    // Check the request method
    switch (request.method) {
      case "OPTIONS": {
        // Handle CORS preflight request
        return ResponseHelper.corsNoContent();
      }

      case "POST": {
        // Get the request body
        const body = await request.json() as InputType;

        if (!body) {
          return ResponseHelper.corsJson({
            error: "Invalid request body"
          }, { status: HttpStatusCode.BadRequest });
        }

        // Validate the request
        try {
          await validationSchema.validate(body);
        } catch (validationError) {
          return ResponseHelper.corsJson({
            error: "Validation failed",
            details: validationError instanceof Error ? validationError.message : "Unknown validation error"
          }, { status: HttpStatusCode.BadRequest });
        }

        const debugInfo: DebugInfo = {
          searchToken: body.checkoutToken,
          foundCheckout: false,
          isValidCheckout: false
        };

        // Find the abandoned checkout by token
        // Only look for valid checkouts with actual tokens
        const abandonedCheckout = await prisma.abandonedCheckout.findFirst({
          where: {
            checkoutToken: body.checkoutToken,
            isValid: true // Only return valid checkouts
          }
        });

        debugInfo.foundCheckout = !!abandonedCheckout;

        if (abandonedCheckout) {
          debugInfo.isValidCheckout = abandonedCheckout.isValid;
          debugInfo.checkoutSource = abandonedCheckout.source;
        } else {
          // Check if checkout exists but is invalid
          const invalidCheckout = await prisma.abandonedCheckout.findFirst({
            where: {
              checkoutToken: body.checkoutToken,
              isValid: false
            }
          });

          if (invalidCheckout) {
            debugInfo.foundCheckout = true;
            debugInfo.isValidCheckout = false;
            debugInfo.checkoutSource = invalidCheckout.source;
            debugInfo.errorMessage = `Checkout found but marked as invalid (source: ${invalidCheckout.source})`;
          } else {
            debugInfo.errorMessage = "No checkout found with the provided token";
          }
        }

        // Format the response
        const response: ResponseType = abandonedCheckout ? {
          id: abandonedCheckout.id,
          checkoutToken: abandonedCheckout.checkoutToken!,
          email: abandonedCheckout.email,
          phone: abandonedCheckout.phone,
          totalPrice: abandonedCheckout.totalPrice,
          subtotalPrice: abandonedCheckout.subtotalPrice,
          lineItems: abandonedCheckout.lineItems,
          shippingAddress: abandonedCheckout.shippingAddress,
          billingAddress: abandonedCheckout.billingAddress,
          abandonedAt: abandonedCheckout.abandonedAt.toISOString(),
          source: abandonedCheckout.source,
          isValid: abandonedCheckout.isValid
        } : null;

        // Log debug information for production debugging
        console.log("Abandoned Checkout API Debug:", {
          timestamp: new Date().toISOString(),
          ...debugInfo
        });

        // Return the response with debug info for easier troubleshooting
        return ResponseHelper.corsJson({
          success: !!response,
          data: response,
          meta: { debug: debugInfo } // Include debug info in meta for production testing
        }, { status: response ? HttpStatusCode.Ok : HttpStatusCode.NotFound });
      }

      default: {
        return ResponseHelper.corsNoContent();
      }
    }

  } catch (error) {
    console.error("Abandoned Checkout API Error:", {
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    });

    return ResponseHelper.corsJson({
      error: "Internal server error"
    }, { status: HttpStatusCode.InternalServerError });
  }
};