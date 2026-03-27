// filepath: /Users/brahim.benzarti/Shopify/Apps/tmr-app/app/routes/app.function.delivery-customization.$id.tsx
import { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "@remix-run/react";
import { Page, Layout, BlockStack, Banner, Badge, Button, Card, Text, InlineStack, Spinner } from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { CREATE_DELIVERY_CUSTOMIZATION, DELETE_DELIVERY_CUSTOMIZATION, UPDATE_DELIVERY_CUSTOMIZATION, GET_DELIVERY_CUSTOMIZATIONS, GET_SHOPIFY_FUNCTION } from "../graphql/admin";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { GraphQL } from "../utils.server";
import { useEffect } from "react";

/**
 * Loads Shopify Function and its associated Delivery Customizations
 * @param {LoaderFunctionArgs} args - The loader function arguments
 */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  if (!params.id) {
    return {
      shopifyFunction: null,
      deliveryCustomizations: null,
      error: "Function ID is required"
    };
  }

  try {
    const shopifyFunctionResponse = await GraphQL.execute(admin, GET_SHOPIFY_FUNCTION, {
      variables: {
        id: String(params.id)
      }
    });

    const deliveryCustomizationsResponse = await GraphQL.execute(admin, GET_DELIVERY_CUSTOMIZATIONS, {
      variables: {
        query: `function_id:"${params.id}"`,
        first: 10
      }
    });

    return {
      shopifyFunction: shopifyFunctionResponse?.shopifyFunction,
      deliveryCustomizations: deliveryCustomizationsResponse?.deliveryCustomizations,
    };
  } catch (error) {
    console.error("Failed to load function data:", error);
    return {
      shopifyFunction: null,
      deliveryCustomizations: null,
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

/**
 * Define action handlers for delivery customization operations
 */
const handlers: ActionProcessor = {
  create_delivery_customization: async ({ admin, input }) => {
    const appName = `TMR App ${process.env.NODE_ENV != "production" ? "(Development)" : "(Production)"}`;

    try {
      const deliveryCustomizationCreateResponse = await GraphQL.execute(admin, CREATE_DELIVERY_CUSTOMIZATION, {
        variables: {
          deliveryCustomization: {
            title: `${appName} - Delivery Customization`,
            functionId: String(input.id),
            enabled: false,
            metafields: [
              {
                namespace: "tmr_app",
                key: "additional_information",
                type: "single_line_text_field",
                value: `Delivery Customization for ${appName} for function ${input.id}, Created at ${new Date().toISOString()}`
              }
            ]
          }
        }
      });

      // Check for user errors with safe access
      const userErrors = deliveryCustomizationCreateResponse?.deliveryCustomizationCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to create delivery customization: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        deliveryCustomizationCreateResponse?.deliveryCustomizationCreate?.deliveryCustomization,
        "Delivery customization created successfully"
      );
    } catch (error) {
      console.error("Create delivery customization error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  delete_delivery_customization: async ({ admin, input }) => {
    try {
      const deliveryCustomizationDeleteResponse = await GraphQL.execute(admin, DELETE_DELIVERY_CUSTOMIZATION, {
        variables: {
          id: String(input.id)
        }
      });

      // Check for user errors with safe access
      const userErrors = deliveryCustomizationDeleteResponse?.deliveryCustomizationDelete?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to delete delivery customization: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        deliveryCustomizationDeleteResponse?.deliveryCustomizationDelete?.deletedId,
        "Delivery customization deleted successfully"
      );
    } catch (error) {
      console.error("Delete delivery customization error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  update_delivery_customization: async ({ admin, input }) => {
    const appName = `TMR App ${process.env.NODE_ENV != "production" ? "(Development)" : "(Production)"}`;

    try {
      const deliveryCustomizationUpdateResponse = await GraphQL.execute(admin, UPDATE_DELIVERY_CUSTOMIZATION, {
        variables: {
          id: String(input.id),
          deliveryCustomization: {
            enabled: input.enabled,
            metafields: [
              {
                namespace: "tmr_app",
                key: "additional_information",
                type: "single_line_text_field",
                value: `Delivery Customization for ${appName} for function ${input.id}, Updated at ${new Date().toISOString()}`
              }
            ],
          }
        }
      });

      // Check for user errors with safe access
      const userErrors = deliveryCustomizationUpdateResponse?.deliveryCustomizationUpdate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to update delivery customization: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        deliveryCustomizationUpdateResponse?.deliveryCustomizationUpdate?.deliveryCustomization,
        input.enabled
          ? "Delivery customization activated successfully"
          : "Delivery customization deactivated successfully"
      );
    } catch (error) {
      console.error("Update delivery customization error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  }
};

/**
 * Export the action function using the createAction utility
 */
export const action = createAction(handlers, {
  source: "delivery-customization"
});

/**
 * DeliveryCustomizationDetail - Main component for managing delivery customizations
 * @returns {JSX.Element} The DeliveryCustomizationDetail component
 */
export default function DeliveryCustomizationDetail() {
  const nav = useNavigation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();

  // Extract data from loader
  const { shopifyFunction, deliveryCustomizations } = loaderData;
  const error = "error" in loaderData ? loaderData.error : undefined;

  // Define loading states
  const isLoading = nav.state === "loading";
  const isSubmitting = nav.state === "submitting";

  // Determine data states
  const isDataLoaded = !!shopifyFunction;
  const hasCustomization = isDataLoaded &&
    !!deliveryCustomizations?.edges &&
    deliveryCustomizations.edges.length > 0;

  const targetDeliveryCustomization = hasCustomization
    ? deliveryCustomizations.edges[0].node
    : null;

  // Safe access to IDs and state
  const functionId = shopifyFunction?.id || "";
  const customizationId = targetDeliveryCustomization?.id || "";
  const isCustomizationEnabled = targetDeliveryCustomization?.enabled || false;

  /** 
   * Component text content
   */
  const coms = {
    pageTitle: shopifyFunction?.title || "Function Details",
    pageSubtitle: shopifyFunction?.description || "No description available",
    backAction: "Functions",
    loadingState: "Loading function details...",
    badge: (id: string) => `Function Id: ${id}`,
    buttons: {
      create: "Create",
      activate: "Activate",
      deactivate: "Deactivate",
      delete: "Delete"
    },
    bannerMessages: {
      noData: {
        title: "Function Data Not Available",
        content: "Unable to load function data. Please try refreshing the page."
      },
      noCustomization: {
        title: "No Delivery Customization Found",
        content: "This function does not have a delivery customization associated with it."
      },
      disabled: {
        title: "Delivery Customization Disabled",
        content: "This delivery customization is currently disabled."
      },
      active: {
        title: "Delivery Customization Active",
        content: "This delivery customization is currently active."
      }
    },
    errors: {
      generic: "An error occurred. Please try again.",
      loading: "Failed to load function data. Please refresh the page."
    }
  };

  /**
   * Creates an action handler with validation and submission
   * @param {string} actionType - The type of action to perform
   * @returns {Function} The action handler function
   */
  const createAction = (actionType: string) => () => {
    switch (actionType) {
      case "create_delivery_customization":
        if (!isDataLoaded || !functionId) {
          console.warn("Cannot create: missing function ID");
          return;
        }

        submit({
          action: actionType,
          id: functionId
        }, { replace: true, method: "POST", encType: "application/json" });
        break;

      case "delete_delivery_customization":
        if (!hasCustomization || !customizationId) {
          console.warn("Cannot delete: missing customization ID");
          return;
        }

        submit({
          action: actionType,
          id: customizationId
        }, { replace: true, method: "POST", encType: "application/json" });
        break;

      case "update_delivery_customization":
        if (!hasCustomization || !customizationId) {
          console.warn("Cannot update: missing customization ID");
          return;
        }

        submit({
          action: actionType,
          id: customizationId,
          enabled: !isCustomizationEnabled
        }, { replace: true, method: "POST", encType: "application/json" });
        break;

      default:
        console.warn(`Unknown action type: ${actionType}`);
    }
  };

  /**
   * Gets appropriate banner info based on function and customization status
   * @returns {Object} Banner info object with title, content, and tone
   */
  const getBannerInfo = () => {
    if (!isDataLoaded) {
      return {
        tone: "critical",
        title: coms.bannerMessages.noData.title,
        content: coms.bannerMessages.noData.content
      };
    }

    if (!hasCustomization) {
      return {
        tone: "critical",
        title: coms.bannerMessages.noCustomization.title,
        content: coms.bannerMessages.noCustomization.content
      };
    } else if (!isCustomizationEnabled) {
      return {
        tone: "warning",
        title: coms.bannerMessages.disabled.title,
        content: coms.bannerMessages.disabled.content
      };
    } else {
      return {
        tone: "success",
        title: coms.bannerMessages.active.title,
        content: coms.bannerMessages.active.content
      };
    }
  };

  // Setup toast notifications (use as any to avoid type issues)
  useActionToast(actionData as any);
  useLoaderToast(
    { error },
    "error",
    {
      errorMessage: error || coms.errors.loading
    }
  );

  // App Bridge loading with proper timing and cleanup
  useAppBridgeLoading(isLoading);

  // We no longer return a separate loading state UI
  // that changes the layout, instead we just disable buttons

  if (!isDataLoaded) {
    return (
      <Page backAction={{ content: coms.backAction, url: "/app/function" }}>
        <Layout.Section>
          <Banner title={coms.bannerMessages.noData.title} tone="critical">
            <p>{coms.bannerMessages.noData.content}</p>
          </Banner>
        </Layout.Section>
      </Page>
    );
  }

  const bannerInfo = getBannerInfo();

  return (
    <Page
      backAction={{ content: coms.backAction, url: "/app/function" }}
      title={coms.pageTitle}
      subtitle={coms.pageSubtitle}
      titleMetadata={functionId && <Badge>{coms.badge(functionId)}</Badge>}
      primaryAction={{
        content: coms.buttons.create,
        disabled: isSubmitting || hasCustomization || !functionId,
        loading: isSubmitting,
        onAction: createAction("create_delivery_customization")
      }}
      secondaryActions={[
        {
          content: coms.buttons.activate,
          disabled: isLoading || !hasCustomization || isCustomizationEnabled || !customizationId,
          onAction: createAction("update_delivery_customization")
        },
        {
          content: coms.buttons.deactivate,
          destructive: true,
          disabled: isLoading || !hasCustomization || !isCustomizationEnabled || !customizationId,
          onAction: createAction("update_delivery_customization")
        },
        {
          content: coms.buttons.delete,
          destructive: true,
          disabled: isLoading || !hasCustomization || !customizationId,
          onAction: createAction("delete_delivery_customization")
        },
      ]}
    >
      <Layout.Section>
        <BlockStack gap="1000">
          <Banner title={bannerInfo.title} tone={bannerInfo.tone as any}>
            <p>{bannerInfo.content}</p>
          </Banner>

          <Card>
            <BlockStack gap="400">
              <Text variant="headingMd" as="h2">Customization Details</Text>

              {hasCustomization ? (
                <BlockStack gap="300">
                  <InlineStack gap="300" align="space-between" blockAlign="center">
                    <Text variant="bodyMd" as="span">Status:</Text>
                    <Badge tone={isCustomizationEnabled ? "success" : "warning"}>
                      {isCustomizationEnabled ? "Active" : "Inactive"}
                    </Badge>
                  </InlineStack>

                  <InlineStack gap="300" align="space-between" blockAlign="center">
                    <Text variant="bodyMd" as="span">ID:</Text>
                    <Text variant="bodyMd" as="span">{customizationId}</Text>
                  </InlineStack>

                  <InlineStack gap="300" align="space-between" blockAlign="center">
                    <Text variant="bodyMd" as="span">Title:</Text>
                    <Text variant="bodyMd" as="span">{targetDeliveryCustomization?.title}</Text>
                  </InlineStack>
                </BlockStack>
              ) : (
                <Text as="p">No customization data available</Text>
              )}
            </BlockStack>
          </Card>

          {/* Optional developer section for response data */}
          {actionData && (
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Action Response</Text>
                <pre style={{ overflowX: "auto", padding: "10px" }}>
                  {JSON.stringify(actionData, null, 2)}
                </pre>
              </BlockStack>
            </Card>
          )}
        </BlockStack>
      </Layout.Section>
    </Page>
  );
}
