import type { LoaderFunctionArgs } from "@remix-run/node";
import { Outlet, useLoaderData, useNavigation } from "@remix-run/react";
import { BlockStack, Box, Card, Grid, LegacyCard, Page, Text } from "@shopify/polaris";
import { OperationCard } from "~/components/OperationCard";
import { GET_SHOPIFY_FUNCTIONS } from "../graphql/admin";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { authenticate } from "../shopify.server";
import type { GetShopifyFunctionsQuery, GetShopifyFunctionsQueryVariables } from "../types/codegen/admin/admin.generated";
import { GraphQL } from "../utils.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  try {
    const shopifyFunctionsResponse = await GraphQL.execute<GetShopifyFunctionsQuery, GetShopifyFunctionsQueryVariables>(admin, GET_SHOPIFY_FUNCTIONS, {
      variables: {
        first: 50,
      }
    });

    return {
      shopifyFunctions: shopifyFunctionsResponse?.shopifyFunctions,
    };
  } catch (error) {
    console.error("Failed to load function data:", error);
    return {
      shopifyFunctions: null,
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

export default function FunctionsPage() {
  const loaderData = useLoaderData<typeof loader>();
  const { shopifyFunctions } = loaderData;
  const error = 'error' in loaderData ? loaderData.error : undefined;

  const nav = useNavigation();

  const isDataLoaded = !!shopifyFunctions;
  const hasFunctions = isDataLoaded && !!shopifyFunctions?.edges && shopifyFunctions.edges.length > 0;

  const generateFunctionConfigURL = (apiType: string, id: string, title?: string): string => {
    if ((apiType === 'discount' || apiType === 'product_discounts') &&
      title?.toLowerCase().includes('abandoned-checkout')) {
      return `/app/function/abandoned-checkout-discount/${id}`;
    }

    if ((apiType === 'discount' || apiType === 'product_discounts') &&
      title?.toLowerCase().includes('three for price')) {
      return `/app/function/three-for-price-discount/${id}`;
    }

    switch (apiType) {
      case 'payment_customization':
        return `/app/function/payment-customization/${id}`;
      case 'delivery_customization':
        return `/app/function/delivery-customization/${id}`;
      case 'discount':
      case 'product_discounts':
        return `/app/function/product-discount/${id}`;
      case 'cart_transform':
        return `/app/function/cart-transform/${id}`;
      default:
        return '/app/function';
    }
  };

  const getIllustrationForApiType = (apiType: string): string => {
    switch (apiType) {
      case 'discount':
      case 'product_discounts':
        return '/assets/shopify/icons/heart.png';
      case 'delivery_customization':
        return '/assets/shopify/icons/check.png';
      case 'payment_customization':
        return '/assets/shopify/icons/coin.png';
      case 'cart_transform':
        return '/assets/shopify/icons/cart.png';
      default:
        return '/assets/shopify/icons/function.png';
    }
  };

  const getStatusBadge = (func: any): { content: string; tone: "info" | "success" | "warning" | "critical" | "attention" | "magic" } | undefined => {
    if (func.apiType === 'product_discounts') {
      return { content: "Deprecated", tone: "critical" };
    }

    if (func.title?.toLowerCase().includes('abandoned-checkout')) {
      return { content: "Enhanced", tone: "magic" };
    }

    if (func.title?.toLowerCase().includes('three for price')) {
      return { content: "New", tone: "success" };
    }

    return undefined;
  };

  useLoaderToast(
    { error },
    'error',
    {
      errorMessage: error || "Failed to load function data. Please refresh the page."
    }
  );


  const functionSections = [
    {
      apiType: 'discount',
      title: 'Discount Functions',
      description: 'Product discounts and promotional pricing strategies'
    },
    {
      apiType: 'delivery_customization',
      title: 'Delivery Customization Functions',
      description: 'Shipping options and delivery experience customization'
    },
    {
      apiType: 'payment_customization',
      title: 'Payment Customization Functions',
      description: 'Payment methods and checkout flow customization'
    },
    {
      apiType: 'cart_transform',
      title: 'Cart Transform Functions',
      description: 'Cart modifications and dynamic behavior'
    }
  ];

  return (
    <>
      <Page>
        <Box paddingBlockEnd="400">
          <LegacyCard>
            <Box padding="600">
              <img
                alt="Functions"
                width="100%"
                height="300px"
                style={{
                  objectFit: 'cover',
                  objectPosition: 'center',
                  borderRadius: '8px',
                  marginBottom: '16px'
                }}
                src="/assets/shopify/banners/functions-hero.png"
              />
              <Text variant="headingLg" as="h1">Shopify Functions</Text>
              <Text as="p" tone="subdued">
                Configure and manage your Shopify Functions and customizations with ease.
              </Text>
            </Box>
          </LegacyCard>
        </Box>

        <BlockStack gap="800">
          {hasFunctions ? (
            <>

              {functionSections.map((section) => {
                const functionsOfType = shopifyFunctions.edges
                  .map(({ node }) => node)
                  .filter(node =>
                    node.apiType === section.apiType ||
                    (section.apiType === 'discount' && node.apiType === 'product_discounts')
                  )
                  .sort((a, b) => {
                    const aIsDeprecated = a.apiType === 'product_discounts';
                    const bIsDeprecated = b.apiType === 'product_discounts';

                    if (aIsDeprecated && !bIsDeprecated) return 1;
                    if (!aIsDeprecated && bIsDeprecated) return -1;
                    return 0;
                  });

                if (functionsOfType.length === 0) return null;

                return (
                  <BlockStack key={section.apiType} gap="400">
                    <Card>
                      <Box padding="400">
                        <Text variant="headingMd" as="h2">{section.title}</Text>
                        <Text as="p" tone="subdued">{section.description}</Text>
                      </Box>
                    </Card>

                    <Grid>
                      {functionsOfType.map((func) => (
                        <Grid.Cell key={func.id} columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                          <OperationCard
                            title={func.title}
                            description={func.description || 'No description available'}
                            illustration={getIllustrationForApiType(func.apiType)}
                            url={generateFunctionConfigURL(func.apiType, func.id, func.title)}
                            badge={getStatusBadge(func)}
                          />
                        </Grid.Cell>
                      ))}
                    </Grid>
                  </BlockStack>
                );
              })}


              {(() => {
                const otherFunctions = shopifyFunctions.edges
                  .map(({ node }) => node)
                  .filter(node => !['payment_customization', 'delivery_customization', 'discount', 'cart_transform', 'product_discounts'].includes(node.apiType))
                  .sort((a, b) => {
                    const aIsDeprecated = a.apiType === 'product_discounts';
                    const bIsDeprecated = b.apiType === 'product_discounts';

                    if (aIsDeprecated && !bIsDeprecated) return 1;
                    if (!aIsDeprecated && bIsDeprecated) return -1;
                    return 0;
                  });

                if (otherFunctions.length === 0) return null;

                return (
                  <BlockStack key="other" gap="400">
                    <Card>
                      <Box padding="400">
                        <Text variant="headingMd" as="h2">Other Functions</Text>
                        <Text as="p" tone="subdued">Additional Shopify Functions and customizations</Text>
                      </Box>
                    </Card>

                    <Grid>
                      {otherFunctions.map((func) => (
                        <Grid.Cell key={func.id} columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                          <OperationCard
                            title={func.title}
                            description={func.description || 'No description available'}
                            illustration={getIllustrationForApiType(func.apiType)}
                            url={generateFunctionConfigURL(func.apiType, func.id, func.title)}
                            badge={getStatusBadge(func)}
                          />
                        </Grid.Cell>
                      ))}
                    </Grid>
                  </BlockStack>
                );
              })()}
            </>
          ) : (
            <Card>
              <Box padding="400">
                <Text as="p">No functions available</Text>
              </Box>
            </Card>
          )}
        </BlockStack>
      </Page>
      <Outlet />
    </>
  );
}