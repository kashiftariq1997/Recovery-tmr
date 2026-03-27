import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { FlowPayload, FlowTopic } from "../types/shopify-flow/Payload";
import { StatusCodes } from "http-status-codes";
import { UPDATE_PUBLICATION, GET_ABANDONMENT_BY_ID } from "../graphql/admin";
import { GraphQL } from "../utils.server";
import { GetAbandonmentByIdQuery, GetAbandonmentByIdQueryVariables } from "../types/codegen/admin/admin.generated";
import { markCheckoutAsAbandoned } from "../utils/abandoned-checkout.server";
import { handleDatabaseError } from "../utils/database.server";
import translationService from "../services/translation.server";
import adminOperationsService from "../services/admin-operations.server";
import { SUPPORTED_RESOURCE_TYPES } from "../constants/translatable-resource-types";
import { TranslatableResourceType } from "../types/codegen/admin/admin.types";
import { AdminOperationType } from "../types/Utils";

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, payload, session } = await authenticate.flow(request);
  if (!admin) throw new Response();

  const { topic } = params;
  switch (topic) {
    case FlowTopic.MARKETS_UNLIST_PRODUCT: {
      if (session && admin) {
        const { properties } = payload as FlowPayload<FlowTopic.MARKETS_UNLIST_PRODUCT>;

        const publicationUpdateResult = await GraphQL.execute(admin, UPDATE_PUBLICATION, {
          variables: {
            id: properties.market_id,
            input: {
              publishablesToRemove: [properties.product_id]
            }
          }
        });

        if (publicationUpdateResult?.publicationUpdate?.userErrors?.length) {
          console.error(publicationUpdateResult.publicationUpdate.userErrors);
          throw new Response(`Error updating the publication, ${publicationUpdateResult.publicationUpdate.userErrors[0].message}`, { status: StatusCodes.NOT_ACCEPTABLE });
        }
      }

      break;
    }

    case FlowTopic.ABANDONED_CHECKOUT: {
      if (session && admin) {
        try {

          // Extract abandonment ID from the payload
          const { properties } = payload as FlowPayload<FlowTopic.ABANDONED_CHECKOUT>;
          const abandonmentId = properties.abandonment_id;

          if (!abandonmentId) {
            console.error("Missing abandonment ID in Flow payload");
            throw new Response("Missing abandonment ID in payload", { status: StatusCodes.BAD_REQUEST });
          }


          // Fetch the abandonment details from Shopify

          let result: GetAbandonmentByIdQuery | null = null;
          try {
            result = await GraphQL.execute<GetAbandonmentByIdQuery, GetAbandonmentByIdQueryVariables>(admin, GET_ABANDONMENT_BY_ID, {
              variables: {
                id: abandonmentId
              }
            });
          } catch (graphqlError) {
            const errorMessage = graphqlError instanceof Error ? graphqlError.message : String(graphqlError);
            console.error(`Failed to fetch abandonment:`, {
              abandonmentId,
              shop: session.shop,
              error: errorMessage
            });

            // Return 404 for non-existent abandonments - Flow won't retry 4xx errors
            // This correctly indicates the resource doesn't exist without false success reporting
            return new Response(JSON.stringify({
              message: `Abandonment ${abandonmentId} not found - likely processed, expired, or converted to order`
            }), {
              status: StatusCodes.NOT_FOUND,
              headers: { 'Content-Type': 'application/json' }
            });
          }


          const abandonment = result?.abandonment;
          const abandonedCheckout = abandonment?.abandonedCheckoutPayload;

          if (!abandonment || !abandonedCheckout) {
            console.warn(`Abandonment not found:`, {
              abandonmentId,
              shop: session.shop,
              hasAbandonment: !!abandonment,
              hasAbandonedCheckout: !!abandonedCheckout,
              status: 'not_found'
            });

            // Return 404 for non-existent abandonments - Flow won't retry 4xx errors
            return new Response(JSON.stringify({
              message: `Abandonment ${abandonmentId} not available - likely processed, expired, or converted to order`
            }), {
              status: StatusCodes.NOT_FOUND,
              headers: { 'Content-Type': 'application/json' }
            });
          }


          // Use the full GraphQL ID as stored in the database
          const checkoutGid = abandonedCheckout.id;

          if (!checkoutGid) {
            console.error("Missing checkout GraphQL ID:", abandonedCheckout.id);
            throw new Response("Invalid checkout ID format", { status: StatusCodes.BAD_REQUEST });
          }


          // Extract customer email and phone - try from both abandonment and checkout
          let email: string | undefined = undefined;
          let phone: string | undefined = undefined;

          // First try from the abandonment customer data
          if (abandonment.customer) {
            if (abandonment.customer.defaultEmailAddress) {
              email = abandonment.customer.defaultEmailAddress.emailAddress;
            }
            if (abandonment.customer.defaultPhoneNumber) {
              phone = abandonment.customer.defaultPhoneNumber.phoneNumber;
            }
          }

          // Fallback to checkout customer data if not found
          if (!email && abandonedCheckout.customer?.defaultEmailAddress) {
            email = abandonedCheckout.customer.defaultEmailAddress.emailAddress;
          }
          if (!phone && abandonedCheckout.customer?.defaultPhoneNumber) {
            phone = abandonedCheckout.customer.defaultPhoneNumber.phoneNumber;
          }


          // Mark the existing checkout as abandoned using checkout GID matching
          const wasMarked = await markCheckoutAsAbandoned(
            session.shop,
            checkoutGid,
            new Date(abandonedCheckout.updatedAt),
            {
              email,
              phone,
              totalPrice: abandonedCheckout.totalPriceSet.shopMoney.amount,
              subtotalPrice: abandonedCheckout.subtotalPriceSet.shopMoney.amount,
              lineItems: abandonedCheckout.lineItems,
              shippingAddress: abandonedCheckout.shippingAddress || undefined,
              billingAddress: abandonedCheckout.billingAddress || undefined,
            }
          );

          if (!wasMarked) {
            console.warn(`Failed to mark checkout as abandoned:`, {
              abandonmentId,
              checkoutGid,
              shop: session.shop,
              reason: 'missing_required_data_or_already_processed',
              status: 'failed'
            });
          }


        } catch (error: any) {
          // Handle different types of errors appropriately
          let errorMessage = 'Unknown error';
          let shouldRetry = false;

          if (error instanceof Response) {
            // If it's already a Response object, return it directly
            return error;
          } else if (error instanceof Error) {
            errorMessage = error.message;
            const dbError = handleDatabaseError(error);
            shouldRetry = dbError.isRetryable;
          } else {
            errorMessage = String(error);
          }

          console.error("Error processing abandoned checkout:", {
            error: errorMessage,
            stack: error instanceof Error ? error.stack : undefined,
            abandonmentId: (payload as any)?.properties?.abandonment_id,
            shouldRetry
          });

          // For retryable errors, return 503 (Service Unavailable) to signal temporary failure
          // For non-retryable errors, return 500 (Internal Server Error)
          const statusCode = shouldRetry ? StatusCodes.SERVICE_UNAVAILABLE : StatusCodes.INTERNAL_SERVER_ERROR;

          return new Response(JSON.stringify({
            message: `Error processing abandoned checkout: ${errorMessage}`
          }), {
            status: statusCode,
            headers: {
              'Content-Type': 'application/json',
              ...(shouldRetry ? { 'Retry-After': '30' } : {})
            }
          });
        }
      } else {
        console.error("Missing session or admin context for ABANDONED_CHECKOUT flow");
        return new Response("Missing required context", { status: StatusCodes.BAD_REQUEST });
      }

      break;
    }

    case FlowTopic.TRANSLATION_OPERATION: {
      if (session && admin) {
        try {
          const { properties } = payload as FlowPayload<FlowTopic.TRANSLATION_OPERATION>;
          const operation_type = properties['operation type'];
          const target_locale = properties['target locale'];
          const resource_types = properties['resource types'];
          const mark_existing_as_outdated = properties['mark existing as outdated'];

          // Validate required parameters
          if (!operation_type || !['sync', 'translation'].includes(operation_type)) {
            return new Response("Invalid operation_type. Must be 'sync' or 'translation'", {
              status: StatusCodes.BAD_REQUEST
            });
          }

          // Parse resource types - use ALL supported types when not specified
          let resourceTypesToProcess: TranslatableResourceType[];
          if (resource_types && resource_types.trim()) {
            const requestedTypes = resource_types.split(',').map((type: string) => type.trim());
            const invalidTypes = requestedTypes.filter((type: string) =>
              !SUPPORTED_RESOURCE_TYPES.includes(type as TranslatableResourceType)
            );
            if (invalidTypes.length > 0) {
              return new Response(`Invalid resource types: ${invalidTypes.join(', ')}`, {
                status: StatusCodes.BAD_REQUEST
              });
            }
            resourceTypesToProcess = requestedTypes as TranslatableResourceType[];
          } else {
            resourceTypesToProcess = SUPPORTED_RESOURCE_TYPES as TranslatableResourceType[];
          }

          // Parse other parameters
          const markAsOutdated = mark_existing_as_outdated === 'true';

          let result;

          if (operation_type === 'sync') {
            // Check for running sync operations
            const hasRunningSyncOperations = await adminOperationsService.hasRunningOperations(
              session.shop,
              [AdminOperationType.TRANSLATION_SYNC_RESOURCES]
            );

            if (hasRunningSyncOperations) {
              return new Response("A translation sync operation is already running. Please wait for it to complete.", {
                status: StatusCodes.CONFLICT
              });
            }

            result = await translationService.syncAllResourceTypes(
              admin,
              session.shop,
              resourceTypesToProcess,
              markAsOutdated,
              target_locale || undefined,
              'flow',
              'flow_automation'
            );

          } else if (operation_type === 'translation') {
            // Check for running translation operations
            const hasRunningTranslationOperations = await adminOperationsService.hasRunningOperations(
              session.shop,
              [AdminOperationType.TRANSLATION_CREATE_ENTRIES]
            );

            if (hasRunningTranslationOperations) {
              return new Response("A translation operation is already running. Please wait for it to complete.", {
                status: StatusCodes.CONFLICT
              });
            }

            result = await translationService.translateResourceTypes(
              admin,
              session.shop,
              resourceTypesToProcess,
              target_locale || undefined,
              'flow',
              'flow_automation'
            );
          }

          if (!result) {
            return new Response("Failed to start operation - no result returned", {
              status: StatusCodes.INTERNAL_SERVER_ERROR
            });
          }


          // Get target locales for response
          const { GraphQL } = await import("../utils.server");
          const { GET_SHOP_LOCALES } = await import("../graphql/admin/common");

          const localesResponse = await GraphQL.execute(admin, GET_SHOP_LOCALES, {
            variables: { published: true }
          });

          const shopLocales = localesResponse?.shopLocales || [];
          const targetLocales = target_locale
            ? [target_locale]
            : shopLocales
              .filter((locale: any) => !locale.primary)
              .map((locale: any) => locale.locale);

          return new Response(JSON.stringify({
            return_value: {
              operationId: result.operationId,
              operationType: operation_type.toUpperCase(),
              targetLocale: target_locale || null,
              targetLocales: targetLocales,
              resourceTypes: resourceTypesToProcess,
              totalResourceTypes: resourceTypesToProcess.length,
              message: `Successfully started ${operation_type} operation for ${target_locale || 'all locales'} with ${resourceTypesToProcess.length} resource types`
            }
          }), {
            status: StatusCodes.OK,
            headers: { 'Content-Type': 'application/json' }
          });

        } catch (error: any) {
          console.error("Error in translation operation:", error);
          return new Response(`Error: ${error?.message || 'Unknown error'}`, {
            status: StatusCodes.INTERNAL_SERVER_ERROR
          });
        }
      }
      break;
    }

    case FlowTopic.RETRY_REGISTRATION: {
      if (session && admin) {
        try {
          const { properties } = payload as FlowPayload<FlowTopic.RETRY_REGISTRATION>;
          const forceAll = properties['force all'];

          // Validate required parameters
          if (typeof forceAll !== 'boolean') {
            return new Response("Invalid force_all parameter. Must be a boolean.", {
              status: StatusCodes.BAD_REQUEST
            });
          }

          // Check for running retry registration operations
          const hasRunningRetryOperations = await adminOperationsService.hasRunningOperations(
            session.shop,
            [AdminOperationType.TRANSLATION_RETRY_REGISTRATION, AdminOperationType.TRANSLATION_FORCE_REGISTER_ALL]
          );

          if (hasRunningRetryOperations) {
            return new Response("A retry registration operation is already running. Please wait for it to complete.", {
              status: StatusCodes.CONFLICT
            });
          }

          // Create operation
          const operation = await adminOperationsService.createOperation({
            shop: session.shop,
            type: forceAll ? AdminOperationType.TRANSLATION_FORCE_REGISTER_ALL : AdminOperationType.TRANSLATION_RETRY_REGISTRATION,
            name: forceAll ? 'Force Register All Translations' : 'Retry Failed Registrations',
            status: 'RUNNING'
          });

          // Start the retry registration process
          await translationService.retryFailedRegistrations(
            admin,
            session.shop,
            operation.id,
            { forceAll }
          );

          // Return success response with operation details
          return new Response(JSON.stringify({
            operationId: operation.id,
            operationType: forceAll ? 'TRANSLATION_FORCE_REGISTER_ALL' : 'TRANSLATION_RETRY_REGISTRATION',
            forceAll,
            message: forceAll
              ? 'Force registration operation started successfully'
              : 'Retry registration operation started successfully'
          }), {
            status: StatusCodes.OK,
            headers: { 'Content-Type': 'application/json' }
          });

        } catch (error: any) {
          console.error("Error in retry registration operation:", error);
          return new Response(`Error: ${error?.message || 'Unknown error'}`, {
            status: StatusCodes.INTERNAL_SERVER_ERROR
          });
        }
      } else {
        console.error("Missing session or admin context for RETRY_REGISTRATION flow");
        return new Response("Missing required context", { status: StatusCodes.BAD_REQUEST });
      }
      break;
    }

    default:
      console.error(`Unhandled flow topic: ${topic}`);
      return new Response("Unhandled flow topic", { status: 404 });
  }

  // Return success response for handled topics
  return new Response("OK", { status: 200 });
};