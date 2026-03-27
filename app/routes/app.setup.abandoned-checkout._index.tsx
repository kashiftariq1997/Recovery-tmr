import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { Card, Layout, Page, BlockStack, InlineStack, Button, Text } from '@shopify/polaris';
import { authenticate } from "../shopify.server";
import { useLoaderToast } from "../hooks/useLoaderToast";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);

  try {
    return {
      error: null
    };
  } catch (error) {
    console.error("Failed to load abandoned checkout setup:", error);
    return {
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};


export default function AbandonedCheckoutSetupPage() {
  const { error } = useLoaderData<typeof loader>();

  // Use hooks for toast notifications
  useLoaderToast(
    { error },
    "error",
    {
      errorMessage: error || "Failed to load setup data. Please refresh the page."
    }
  );

  return (
    <Page
      backAction={{ content: "Setup", url: "/app/setup" }}
      title="Abandoned Checkout Management"
      subtitle="Sync abandoned checkouts and configure offers for your store"
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            {/* Navigation Cards */}
            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingSm">
                  Choose an Action
                </Text>
                <Text as="p" variant="bodyMd" tone="subdued">
                  Select what you'd like to do with abandoned checkouts.
                </Text>

                <InlineStack gap="400">
                  <div style={{ flex: 1 }}>
                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Text as="h3" variant="headingMd">
                          Sync Abandoned Checkouts
                        </Text>
                        <Text as="p" variant="bodyMd">
                          Import and sync abandoned checkouts from your store to enable recovery features.
                        </Text>
                        <Button
                          variant="primary"
                          url="/app/setup/abandoned-checkout/sync"
                          size="large"
                        >
                          Go to Sync
                        </Button>
                      </BlockStack>
                    </Card>
                  </div>

                  <div style={{ flex: 1 }}>
                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Text as="h3" variant="headingMd">
                          Configure Offers
                        </Text>
                        <Text as="p" variant="bodyMd">
                          Set up product offers and discounts for customers returning to complete their purchase.
                        </Text>
                        <Button
                          variant="primary"
                          url="/app/setup/abandoned-checkout/configure"
                          size="large"
                        >
                          Configure Offers
                        </Button>
                      </BlockStack>
                    </Card>
                  </div>
                </InlineStack>
              </BlockStack>
            </Card>

            {/* Information Card */}
            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingSm">
                  About Abandoned Checkout Management
                </Text>
                <Text as="p" variant="bodyMd">
                  This system helps you recover lost sales by offering personalized incentives to customers who abandoned their checkout. Offers are available globally by default, with optional market restrictions.
                </Text>

                <Text as="h4" variant="headingXs">
                  How it works:
                </Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodyMd">
                    <strong>1. Sync:</strong> Import abandoned checkout data from your store for analysis and recovery campaigns.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>2. Configure:</strong> Set up product offers, discount codes, and market restrictions for returning customers.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>3. Recovery:</strong> When qualified customers return, they automatically see personalized offers in checkout (subject to market restrictions if configured).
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