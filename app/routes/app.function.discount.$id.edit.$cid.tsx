import { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { Page, Layout, Card, EmptyState, BlockStack, Text, Badge } from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { GET_SHOPIFY_FUNCTION } from "../graphql/admin";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { GraphQL } from "../utils.server";

/**
 * Loads Shopify Function and validates parameters for the discount editing page
 * @param {LoaderFunctionArgs} args - The loader function arguments
 */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  if (!params.id) {
    return {
      shopifyFunction: null,
      functionId: null,
      couponId: null,
      error: "Function ID is required"
    };
  }

  if (!params.cid) {
    return {
      shopifyFunction: null,
      functionId: params.id,
      couponId: null,
      error: "Coupon ID is required"
    };
  }

  try {
    const shopifyFunctionResponse = await GraphQL.execute(admin, GET_SHOPIFY_FUNCTION, {
      variables: {
        id: String(params.id)
      }
    });

    return {
      shopifyFunction: shopifyFunctionResponse?.shopifyFunction,
      functionId: params.id,
      couponId: params.cid
    };
  } catch (error) {
    console.error("Failed to load function data:", error);
    return {
      shopifyFunction: null,
      functionId: params.id,
      couponId: params.cid,
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

/**
 * DiscountEditPage - Component for editing discount customizations
 * @returns {JSX.Element} The DiscountEditPage component
 */
export default function DiscountEditPage() {
  const loaderData = useLoaderData<typeof loader>();

  // Extract data from loader
  const { shopifyFunction, functionId, couponId } = loaderData;
  const error = "error" in loaderData ? loaderData.error : undefined;

  /** 
   * Component text content
   */
  const coms = {
    pageTitle: shopifyFunction?.title || "Function Details",
    pageSubtitle: shopifyFunction?.description || "Edit discount configuration",
    backAction: "Functions",
    badge: (id: string) => `Function Id: ${id}`,
    couponBadge: (id: string) => `Coupon Id: ${id}`,
    emptyState: {
      heading: "Feature Coming Soon",
      content: "Discount editing functionality is not available yet. We're working hard to bring you this feature in a future update.",
      secondaryContent: "In the meantime, you can create new discounts or manage existing ones through the Shopify admin.",
      action: "Create New Discount",
      secondaryAction: "Back to Functions"
    },
    errors: {
      loading: "Failed to load function data. Please refresh the page."
    }
  };

  // Setup toast notifications for errors
  useLoaderToast(
    { error },
    "error",
    {
      errorMessage: error || coms.errors.loading
    }
  );

  return (
    <Page
      backAction={{ content: coms.backAction, url: "/app/function" }}
      title={coms.pageTitle}
      subtitle={coms.pageSubtitle}
      titleMetadata={
        <BlockStack gap="200">
          {couponId && <Badge tone="info">{coms.couponBadge(couponId)}</Badge>}
        </BlockStack>
      }
    >
      <Layout>
        <Layout.Section>
          <Card>
            <EmptyState
              heading={coms.emptyState.heading}
              image="https://cdn.shopify.com/shopifycloud/shopify_dev/assets/errors/error-hero-54733b3209de2fbbd2e0487b95a8ea5f7f301c0bbe18a2b992f3412314a70ada.png"
              imageContained={true}
              fullWidth={false}
              action={{
                content: coms.emptyState.action,
                url: functionId ? `/app/function/product-discount/${functionId}` : "/app/function"
              }}
              secondaryAction={{
                content: coms.emptyState.secondaryAction,
                url: "/app/function"
              }}
            >
              <BlockStack gap="400">
                <Text as="p" variant="bodyMd">
                  {coms.emptyState.content}
                </Text>
                <Text as="p" variant="bodyMd" tone="subdued">
                  {coms.emptyState.secondaryContent}
                </Text>
              </BlockStack>
            </EmptyState>
          </Card>
        </Layout.Section>

        <Layout.Section variant="oneThird">
          <BlockStack gap="400">
            <Card>
              <BlockStack gap="400" inlineAlign="center">
                <Text variant="headingMd" as="h2">Current Parameters</Text>
                <BlockStack gap="300">
                  {functionId && (
                    <Text as="p" variant="bodyMd">
                      <strong>Function ID:</strong> {functionId}
                    </Text>
                  )}
                  {couponId && (
                    <Text as="p" variant="bodyMd">
                      <strong>Coupon ID:</strong> {couponId}
                    </Text>
                  )}
                  {shopifyFunction?.title && (
                    <Text as="p" variant="bodyMd">
                      <strong>Function:</strong> {shopifyFunction.title}
                    </Text>
                  )}
                </BlockStack>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="400" inlineAlign="center">
                <Text variant="headingMd" as="h2">What's Coming</Text>
                <BlockStack gap="300">
                  <Text as="p" variant="bodyMd">
                    • Edit existing discount configurations
                  </Text>
                  <Text as="p" variant="bodyMd">
                    • Update discount parameters
                  </Text>
                  <Text as="p" variant="bodyMd">
                    • Modify active date ranges
                  </Text>
                  <Text as="p" variant="bodyMd">
                    • Change discount codes
                  </Text>
                  <Text as="p" variant="bodyMd">
                    • Update compatibility settings
                  </Text>
                </BlockStack>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
