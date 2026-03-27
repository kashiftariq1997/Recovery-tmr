import { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "@remix-run/react";
import { Page, Layout, BlockStack, Banner, Badge, Card, Text, InlineStack } from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { CREATE_CART_TRANSFORM, DELETE_CART_TRANSFORM, GET_CART_TRANSFORMS, GET_SHOPIFY_FUNCTION } from "../graphql/admin";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { GraphQL } from "../utils.server";
import { CreateCartTransformMutation, CreateCartTransformMutationVariables, DeleteCartTransformMutation, DeleteCartTransformMutationVariables, GetCartTransformsQuery, GetCartTransformsQueryVariables, GetShopifyFunctionQuery, GetShopifyFunctionQueryVariables } from "../types/codegen/admin/admin.generated";
import { useCallback, useEffect } from "react";

/**
 * Loads Shopify Function and its associated Cart Transforms
 * @param {LoaderFunctionArgs} args - The loader function arguments
 */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  if (!params.id) {
    return {
      shopifyFunction: null,
      cartTransforms: null,
      error: "Function ID is required"
    };
  }

  try {
    const shopifyFunctionResponse = await GraphQL.execute<GetShopifyFunctionQuery, GetShopifyFunctionQueryVariables>(admin, GET_SHOPIFY_FUNCTION, {
      variables: {
        id: String(params.id)
      }
    });

    const cartTransformsResponse = await GraphQL.execute<GetCartTransformsQuery, GetCartTransformsQueryVariables>(admin, GET_CART_TRANSFORMS, {
      variables: {
        first: 10
      }
    });

    // Filter cart transforms by function ID since the API doesn't support query filtering
    const allCartTransforms = cartTransformsResponse?.cartTransforms;
    const filteredCartTransforms = allCartTransforms ? {
      ...allCartTransforms,
      edges: allCartTransforms.edges.filter((edge: any) => edge.node.functionId === params.id)
    } : null;

    return {
      shopifyFunction: shopifyFunctionResponse?.shopifyFunction,
      cartTransforms: filteredCartTransforms,
    };
  } catch (error) {
    console.error("Failed to load function data:", error);
    return {
      shopifyFunction: null,
      cartTransforms: null,
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

/**
 * Define action handlers for cart transform operations
 */
const handlers: ActionProcessor = {
  create_cart_transform: async ({ admin, input }) => {
    const appName = `TMR App ${process.env.NODE_ENV != "production" ? "(Development)" : "(Production)"}`;

    try {
      const metafields = [{
        namespace: "tmr_app",
        key: "additional_information",
        type: "single_line_text_field",
        value: `Cart Transform for ${appName} for function ${input.id}, Created at ${new Date().toISOString()}`
      }];

      const response = await GraphQL.execute<CreateCartTransformMutation, CreateCartTransformMutationVariables>(admin, CREATE_CART_TRANSFORM, {
        variables: {
          functionId: String(input.id),
          blockOnFailure: false,
          metafields
        }
      });

      // Check for user errors with safe access
      const userErrors = response?.cartTransformCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to create cart transform: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        response?.cartTransformCreate?.cartTransform,
        "Cart transform created successfully"
      );
    } catch (error) {
      console.error("Create cart transform error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  delete_cart_transform: async ({ admin, input }) => {
    try {
      const response = await GraphQL.execute<DeleteCartTransformMutation, DeleteCartTransformMutationVariables>(admin, DELETE_CART_TRANSFORM, {
        variables: {
          id: String(input.id)
        }
      });

      // Check for user errors with safe access
      const userErrors = response?.cartTransformDelete?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to delete cart transform: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        response?.cartTransformDelete?.deletedId,
        "Cart transform deleted successfully"
      );
    } catch (error) {
      console.error("Delete cart transform error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },
};

/**
 * Export the action function using the createAction utility
 */
export const action = createAction(handlers, {
  source: "cart-transform"
});

/**
 * CartTransformDetail - Main component for managing cart transforms
 */
export default function CartTransformDetail() {
  const nav = useNavigation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();

  // Extract data from loader
  const { shopifyFunction, cartTransforms } = loaderData;
  const error = "error" in loaderData ? loaderData.error : undefined;

  // Define loading states
  const isLoading = nav.state === "loading";
  const isSubmitting = nav.state === "submitting";

  // Determine data states
  const isDataLoaded = !!shopifyFunction;
  const hasCartTransform = isDataLoaded &&
    !!cartTransforms?.edges &&
    cartTransforms.edges.length > 0;

  const targetCartTransform = hasCartTransform
    ? cartTransforms.edges[0].node
    : null;

  // Safe access to IDs
  const functionId = shopifyFunction?.id || "";
  const cartTransformId = targetCartTransform?.id || "";

  /**
   * Action handlers
   */
  const handleCreateCartTransform = useCallback(() => {
    if (!isDataLoaded || !functionId) {
      console.warn("Cannot create: missing function ID");
      return;
    }

    submit({
      action: "create_cart_transform",
      id: functionId
    }, { replace: true, method: "POST", encType: "application/json" });
  }, [isDataLoaded, functionId, submit]);

  const handleDeleteCartTransform = useCallback(() => {
    if (!hasCartTransform || !cartTransformId) {
      console.warn("Cannot delete: missing cart transform ID");
      return;
    }

    submit({
      action: "delete_cart_transform",
      id: cartTransformId
    }, { replace: true, method: "POST", encType: "application/json" });
  }, [hasCartTransform, cartTransformId, submit]);

  /**
   * Gets appropriate banner info based on function and cart transform status
   */
  const getBannerInfo = () => {
    if (!isDataLoaded) {
      return {
        tone: "critical" as const,
        title: "Function Data Not Available",
        content: "Unable to load function data. Please try refreshing the page."
      };
    }

    if (!hasCartTransform) {
      return {
        tone: "critical" as const,
        title: "No Cart Transform Found",
        content: "This function does not have a cart transform associated with it."
      };
    } else {
      return {
        tone: "success" as const,
        title: "Cart Transform Active",
        content: "This cart transform is currently active."
      };
    }
  };

  // Setup toast notifications
  useActionToast(actionData as any);
  useLoaderToast(
    { error },
    "error",
    {
      errorMessage: error || "Failed to load function data. Please refresh the page."
    }
  );

  // App Bridge loading with proper timing and cleanup
  useAppBridgeLoading(isLoading);

  if (!isDataLoaded) {
    return (
      <Page backAction={{ content: "Functions", url: "/app/function" }}>
        <Layout.Section>
          <Banner title="Function Data Not Available" tone="critical">
            <p>Unable to load function data. Please try refreshing the page.</p>
          </Banner>
        </Layout.Section>
      </Page>
    );
  }

  const bannerInfo = getBannerInfo();

  return (
    <Page
      backAction={{ content: "Functions", url: "/app/function" }}
      title={shopifyFunction?.title || "Function Details"}
      subtitle={shopifyFunction?.description || "No description available"}
      titleMetadata={functionId && <Badge>{`Function Id: ${functionId}`}</Badge>}
      primaryAction={{
        content: "Create",
        disabled: isSubmitting || hasCartTransform || !functionId,
        loading: isSubmitting,
        onAction: handleCreateCartTransform
      }}
      secondaryActions={[
        {
          content: "Delete",
          destructive: true,
          disabled: isLoading || !hasCartTransform || !cartTransformId,
          onAction: handleDeleteCartTransform
        },
      ]}
    >
      <Layout.Section>
        <BlockStack gap="1000">
          <Banner title={bannerInfo.title} tone={bannerInfo.tone}>
            <p>{bannerInfo.content}</p>
          </Banner>

          <Card>
            <BlockStack gap="400">
              <Text variant="headingMd" as="h2">Cart Transform Details</Text>

              {hasCartTransform ? (
                <BlockStack gap="300">
                  <InlineStack gap="300" align="space-between" blockAlign="center">
                    <Text variant="bodyMd" as="span">Status:</Text>
                    <Badge tone="success">Active</Badge>
                  </InlineStack>

                  <InlineStack gap="300" align="space-between" blockAlign="center">
                    <Text variant="bodyMd" as="span">ID:</Text>
                    <Text variant="bodyMd" as="span">{cartTransformId}</Text>
                  </InlineStack>

                  <InlineStack gap="300" align="space-between" blockAlign="center">
                    <Text variant="bodyMd" as="span">Function ID:</Text>
                    <Text variant="bodyMd" as="span">{targetCartTransform?.functionId}</Text>
                  </InlineStack>

                  <InlineStack gap="300" align="space-between" blockAlign="center">
                    <Text variant="bodyMd" as="span">Block on Failure:</Text>
                    <Text variant="bodyMd" as="span">{targetCartTransform?.blockOnFailure ? 'Yes' : 'No'}</Text>
                  </InlineStack>
                </BlockStack>
              ) : (
                <Text as="p">No cart transform data available</Text>
              )}
            </BlockStack>
          </Card>
        </BlockStack>
      </Layout.Section>
    </Page>
  );
}