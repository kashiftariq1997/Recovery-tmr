import type { LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { TitleBar } from "@shopify/app-bridge-react";
import {
  Badge,
  Banner,
  BlockStack,
  Box,
  Card,
  Icon,
  InlineStack,
  Layout,
  LegacyCard,
  Link,
  List,
  Page,
  Text,
} from "@shopify/polaris";
import {
  CollectionFeaturedIcon,
  DeliveryIcon,
  ShippingLabelIcon,
} from "@shopify/polaris-icons";
import { ScopeStatus } from "../components/ScopeStatus";
import { GET_APP_SCOPES } from "../graphql/admin";
import { updateShopifyQueueFromShopPlan } from "../pqueue.server";
import { authenticate } from "../shopify.server";
import type {
  GetAppScopesQuery,
  GetAppScopesQueryVariables,
} from "../types/codegen/admin/admin.generated";
import { GraphQL } from "../utils.server";

/**
 * Loader function to fetch data for the index page
 * @param param0 - Object containing the request
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  try {
    // Update Shopify queue based on current shop plan for optimal rate limiting
    await updateShopifyQueueFromShopPlan(admin);

    const response = await GraphQL.execute<
      GetAppScopesQuery,
      GetAppScopesQueryVariables
    >(admin, GET_APP_SCOPES);

    return json({
      scopes: response?.currentAppInstallation?.accessScopes || [],
    });
  } catch (error) {
    return json({ scopes: [] });
  }
};

/**
 * Home page component for The Million Roses App
 * @returns The rendered index page
 */
export default function Index() {
  const { scopes } = useLoaderData<typeof loader>();
  const appVersion = "v3.0.126";

  /**
   * Features list for the application's main capabilities
   */
  const features = [
    {
      title: "Dynamic Shipping Rates",
      description: "Configure and manage custom shipping rates for your store",
      icon: ShippingLabelIcon,
    },
    {
      title: "Checkout Extensions",
      description: "Customize the checkout experience for your customers",
      icon: DeliveryIcon,
    },
    {
      title: "Custom Functions",
      description:
        "Implement specialized functionality for your business needs",
      icon: CollectionFeaturedIcon,
    },
  ];

  return (
    <Page>
      <TitleBar title="Welcome to TMR App" />
      <BlockStack gap="400">
        {/* Header section */}
        <Box paddingBlockEnd="400">
          <LegacyCard>
            <Box padding="600">
              <img
                alt="Home"
                width="100%"
                height="300px"
                style={{
                  objectFit: "cover",
                  objectPosition: "center",
                  borderRadius: "8px",
                  marginBottom: "16px",
                }}
                src="/assets/shopify/banners/home-page.png"
              />
              <Text variant="headingLg" as="h1">
                Welcome to The Million Roses App
              </Text>
              <Text as="p" tone="subdued">
                Your comprehensive toolkit for managing and enhancing your
                Shopify store experience.
              </Text>
            </Box>
          </LegacyCard>
        </Box>

        {/* Main content section */}
        <Layout>
          {/* Main content column */}
          <Layout.Section>
            <BlockStack gap="500">
              <Card>
                <BlockStack gap="400">
                  <BlockStack gap="200">
                    <Text as="h2" variant="headingLg">
                      Welcome to The Million Roses App
                    </Text>
                    <Text as="p" variant="bodyMd">
                      This application provides powerful tools to enhance your
                      Shopify store's capabilities. Use it to customize shipping
                      rates, checkout experiences, and implement specialized
                      functionality.
                    </Text>
                  </BlockStack>

                  <Banner title="Getting Started" tone="success">
                    <p>
                      Explore the features below and navigate through the app
                      using the sidebar menu.
                    </p>
                  </Banner>

                  <BlockStack gap="400">
                    {features.map((feature, index) => (
                      <InlineStack key={index} align="start" gap="400">
                        <div style={{ paddingTop: "4px" }}>
                          <Icon source={feature.icon} tone="base" />
                        </div>
                        <BlockStack gap="100">
                          <Text as="h3" variant="headingMd">
                            {feature.title}
                          </Text>
                          <Text as="p" variant="bodyMd">
                            {feature.description}
                          </Text>
                        </BlockStack>
                      </InlineStack>
                    ))}
                  </BlockStack>
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>

          {/* Sidebar column */}
          <Layout.Section variant="oneThird">
            <BlockStack gap="500">
              {/* App specs card */}
              <Card>
                <BlockStack gap="400">
                  <BlockStack gap="200">
                    <InlineStack align="space-between">
                      <Text as="h2" variant="headingMd">
                        App Specifications
                      </Text>
                      <Badge tone="info">{appVersion}</Badge>
                    </InlineStack>
                    <Text as="p" variant="bodySm">
                      Built with modern technologies for optimal performance
                    </Text>
                  </BlockStack>

                  <BlockStack gap="300">
                    <InlineStack align="space-between">
                      <Text as="span" variant="bodyMd">
                        Framework
                      </Text>
                      <Link
                        url="https://remix.run"
                        target="_blank"
                        removeUnderline
                      >
                        Remix
                      </Link>
                    </InlineStack>
                    <InlineStack align="space-between">
                      <Text as="span" variant="bodyMd">
                        Database
                      </Text>
                      <Link
                        url="https://www.prisma.io/"
                        target="_blank"
                        removeUnderline
                      >
                        Prisma
                      </Link>
                    </InlineStack>
                    <InlineStack align="space-between">
                      <Text as="span" variant="bodyMd">
                        Interface
                      </Text>
                      <span>
                        <Link
                          url="https://polaris.shopify.com"
                          target="_blank"
                          removeUnderline
                        >
                          Polaris
                        </Link>
                        {", "}
                        <Link
                          url="https://shopify.dev/docs/apps/tools/app-bridge"
                          target="_blank"
                          removeUnderline
                        >
                          App Bridge
                        </Link>
                      </span>
                    </InlineStack>
                    <InlineStack align="space-between">
                      <Text as="span" variant="bodyMd">
                        API
                      </Text>
                      <Link
                        url="https://shopify.dev/docs/api/admin-graphql"
                        target="_blank"
                        removeUnderline
                      >
                        GraphQL API
                      </Link>
                    </InlineStack>
                  </BlockStack>
                </BlockStack>
              </Card>

              {/* Scope status card */}
              <ScopeStatus scopes={scopes} />

              {/* Quick links card */}
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">
                    Quick Links
                  </Text>
                  <List type="bullet">
                    <List.Item>
                      <Link url="/app/shipping-rates" removeUnderline>
                        Configure shipping rates
                      </Link>
                    </List.Item>
                    <List.Item>
                      <Link url="/app/function" removeUnderline>
                        Manage custom functions
                      </Link>
                    </List.Item>
                    <List.Item>
                      <Link url="/app/setup" removeUnderline>
                        Setup integrations
                      </Link>
                    </List.Item>
                  </List>
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
