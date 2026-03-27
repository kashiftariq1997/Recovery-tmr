import { Outlet } from "@remix-run/react";
import {
  Page,
  Grid,
  Box,
  Text,
  LegacyCard,
  Button,
  InlineStack,
} from "@shopify/polaris";
import { ViewIcon } from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";
import type { LoaderFunctionArgs } from "@remix-run/node";
import { OperationCard } from "~/components/OperationCard";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return { session };
};

export default function SetupPage() {
  return (
    <>
      <Page fullWidth>
        <Box paddingBlockEnd="400">
          <LegacyCard>
            <Box padding="600">
              <img
                alt="Operations"
                width="100%"
                height="300px"
                style={{
                  objectFit: "cover",
                  objectPosition: "center",
                  borderRadius: "8px",
                  marginBottom: "16px",
                }}
                src="/assets/shopify/banners/structure.png"
              />
              <Text variant="headingLg" as="h1">
                Operations
              </Text>
              <Text as="p" tone="subdued">
                Streamline and Manage Your Operations with Ease: All the Tools
                You Need in One Place.
              </Text>
              <Box paddingBlockStart="400">
                <InlineStack align="start">
                  <Button
                    variant="secondary"
                    size="large"
                    icon={ViewIcon}
                    url="/app/operations/status?returnTo=/app/operations"
                  >
                    View Operations Status
                  </Button>
                </InlineStack>
              </Box>
            </Box>
          </LegacyCard>
        </Box>

        <Grid>
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <OperationCard
              title="Price Management"
              description="Execute one-time bulk price operations with tag filtering, preview changes, and maintain operation history"
              illustration="/assets/shopify/icons/coin.png"
              url="/app/operations/prices"
              badge={{ content: "New", tone: "success" }}
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <OperationCard
              title="Product Export"
              description="View and create product exports, schedule exports, and more..."
              illustration="/assets/shopify/icons/changelog.png"
              url="/app/operations/export"
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <OperationCard
              title="Menus Operations"
              description="Duplicate menus, export, import and more..."
              illustration="/assets/shopify/icons/growth.png"
              url="/app/operations/menus"
              badge={{ content: "Enhanced", tone: "magic" }}
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <OperationCard
              title="Pixels Operations"
              description="Create and manage pixels, server and web"
              illustration="/assets/shopify/icons/hearts.png"
              url="/app/operations/pixels"
              badge={{ content: "Deprecated", tone: "critical" }}
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <OperationCard
              title="Publication Operations"
              description="Publish or unpublish all products and collections to/from publications"
              illustration="/assets/shopify/icons/globe.png"
              url="/app/operations/publications"
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <OperationCard
              title="Inventory Operations"
              description="Activate or deactivate products at specific locations in bulk"
              illustration="/assets/shopify/icons/structure.png"
              url="/app/operations/inventory"
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <OperationCard
              title="Translation Operations"
              description="Manage translations for all shop locales and translatable resources"
              illustration="/assets/shopify/icons/globe.png"
              url="/app/operations/translations"
            />
          </Grid.Cell>
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
            <OperationCard
              title="Okendo Review Recovery"
              description="Fix failed Okendo review imports by matching to current products"
              illustration="/assets/shopify/icons/hearts.png"
              url="/app/operations/okendo-recovery"
              badge={{ content: "Deprecated", tone: "critical" }}
            />
          </Grid.Cell>
        </Grid>
      </Page>
      <Outlet />
    </>
  );
}
