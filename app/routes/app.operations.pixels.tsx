import type { LoaderFunctionArgs } from "@remix-run/node";
import { Layout, Page, BlockStack, ResourceListProps, CalloutCard } from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { useNavigation } from "@remix-run/react";
import { useState } from "react";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  // const serverPixelQuery = `#graphql
  //   query GetServerPixel {
  //     serverPixel {
  //       id
  //       status
  //       webhookEndpointAddress
  //     }
  //   }
  // `;

  // const serverPixelResponse = await queue.add(() => admin.graphql(serverPixelQuery).catch((error) => { console.error(error); throw error; }));
  // const serverPixelResponseJson = await serverPixelResponse?.json() as GraphQlResponse<ServerPixel>;

  return {
    // serverPixel: serverPixelResponseJson.data.serverPixel
  };
};

export default function ShippingRates() {
  const nav = useNavigation();

  const [selectedItems, setSelectedItems] = useState<ResourceListProps['selectedItems']>([]);

  const isLoading = ["loading", "submitting"].includes(nav.state) && nav.formMethod === "POST";

  return (
    <Page
      backAction={{ content: 'Operations', url: '/app/operations' }}
      title={'Pixels'}
    >
      <Layout.Section>
        <BlockStack gap="1000">
          <CalloutCard
            title="Kinkly APP - Server Pixel"
            illustration="https://cdn.shopify.com/s/assets/admin/checkout/settings-customizecart-705f57c725ac05be5a34ec20c05b94298cb8afd10aac7bd9c7ad02030f48cfa0.svg"
            primaryAction={{ content: 'Create the server pixel' }}
            secondaryAction={{ content: 'Delete the server pixel', accessibilityLabel: 'Delete the server pixel', variant: "tertiary" }}
          >
            <p>A server pixel stores configuration for streaming customer interactions to an EventBridge or PubSub endpoint.</p>
            <p>This API is still invite only.</p>
          </CalloutCard>

          {/* <BlockStack gap="300">
            <Text as='h1'>Loader Data</Text>
            {menus && ( <Code json={menus} /> )}
          </BlockStack> */}

          {/* <BlockStack gap="300">
            <Text as='h1'>Action Data</Text>
            {selectedItems && ( <Code json={selectedItems} /> )}
          </BlockStack> */}
        </BlockStack>
      </Layout.Section>
    </Page>
  );
}