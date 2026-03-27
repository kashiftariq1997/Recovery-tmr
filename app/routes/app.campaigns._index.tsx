import { Outlet, useNavigation } from "@remix-run/react";
import { Page, Grid, Box, Text, LegacyCard } from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { LoaderFunctionArgs } from "@remix-run/node";
import { OperationCard } from "~/components/OperationCard";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return { session };
};

export default function CampaignsPage() {
  const nav = useNavigation();
  const isLoading = ["loading", "submitting"].includes(nav.state) && nav.formMethod === "POST";

  return (
    <>
      <Page>
        <Box paddingBlockEnd="400">
          <LegacyCard>
            <Box padding="600">
              <img
                alt="Campaigns"
                width="100%"
                height="300px"
                style={{
                  objectFit: 'cover',
                  objectPosition: 'center',
                  borderRadius: '8px',
                  marginBottom: '16px'
                }}
                src="/assets/shopify/banners/marketing.png"
              />
              <Text variant="headingLg" as="h1">Campaigns</Text>
              <Text as="p" tone="subdued">
                Streamline and Manage Your Campaigns with Ease: All the Tools You Need in One Place.
              </Text>
            </Box>
          </LegacyCard>
        </Box>

        <Grid>
          <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
            <OperationCard
              title="I Feel Lucky"
              description="A limited-time campaign where users arriving via special links can enter a daily lucky draw to win a free flower. Promotes engagement and lead capture through a custom form and exit-intent popups."
              illustration="/assets/shopify/icons/coin.png"
              url="/app/campaigns/i-feel-lucky"
              badge={{ content: "New", tone: "success" }}
            />
          </Grid.Cell>
        </Grid>
      </Page>
      <Outlet />
    </>
  );
}