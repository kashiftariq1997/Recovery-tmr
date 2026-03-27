import { useCallback } from "react";
import { type ActionFunctionArgs, type LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "@remix-run/react";
import { Page, Layout, Card, Text, BlockStack, Button, InlineStack, Box, Divider, Badge, List, EmptyState } from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { BULK_GET_ABANDONED_CHECKOUTS } from "../graphql/admin/specialized/abandoned-checkouts";
import { AdminOperationType } from "../types/Utils";
import { ShopifyBulk } from "../utils.server";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { LatestOperationBanner } from "../components/OperationProgress";
import prisma from "../db.server";
import { useActionToast } from "../hooks/useActionToast";
import { getAbandonedCheckoutStats, getValidAbandonedCheckouts } from "../utils/abandoned-checkout.server";

type DeleteOutdatedInput = {
  outdatedIds: string[];
};

const actionHandlers: ActionProcessor = {
  syncAbandonedCheckouts: async ({ admin, session }) => {
    try {
      const operation = await ShopifyBulk.query(
        admin,
        session.shop,
        BULK_GET_ABANDONED_CHECKOUTS,
        AdminOperationType.ABANDONED_CHECKOUTS_SYNC,
        {
          metadata: {
            description: "Sync all abandoned checkouts"
          }
        }
      );

      return createSuccessResponse(
        operation,
        "Started process to sync abandoned checkouts"
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  deleteOutdatedAbandonedCheckouts: async ({ session, input }) => {
    const { outdatedIds } = input as DeleteOutdatedInput;

    if (!outdatedIds || outdatedIds.length === 0) {
      return createErrorResponse("No outdated checkouts provided");
    }

    try {
      await prisma.abandonedCheckout.deleteMany({
        where: {
          id: {
            in: outdatedIds
          },
          shop: session.shop
        }
      });

      return createSuccessResponse(
        null,
        `Successfully deleted ${outdatedIds.length} outdated abandoned checkouts`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  }
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  try {
    // Get comprehensive stats using the new utility
    const stats = await getAbandonedCheckoutStats(session.shop);
    const recentCheckouts = await getValidAbandonedCheckouts(session.shop, 10);

    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [last24HoursCount, last7DaysCount, last30DaysCount] = await Promise.all([
      prisma.abandonedCheckout.count({
        where: {
          shop: session.shop,
          abandonedAt: { gte: last24Hours }
        }
      }),
      prisma.abandonedCheckout.count({
        where: {
          shop: session.shop,
          abandonedAt: { gte: last7Days }
        }
      }),
      prisma.abandonedCheckout.count({
        where: {
          shop: session.shop,
          abandonedAt: { gte: last30Days }
        }
      })
    ]);

    return {
      totalCount: stats.total,
      validCount: stats.valid,
      invalidCount: stats.invalid,
      sourceStats: stats.bySource,
      recentCheckouts,
      analytics: {
        last24Hours: last24HoursCount,
        last7Days: last7DaysCount,
        last30Days: last30DaysCount
      }
    };
  } catch (error) {
    console.error("Error loading abandoned checkouts:", error);
    return {
      totalCount: 0,
      validCount: 0,
      invalidCount: 0,
      sourceStats: {},
      recentCheckouts: [],
      analytics: {
        last24Hours: 0,
        last7Days: 0,
        last30Days: 0
      }
    };
  }
};

export const action = createAction(actionHandlers);

export default function AbandonedCheckoutsSetupPage() {
  const { totalCount, validCount, invalidCount, sourceStats, recentCheckouts, analytics } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const submit = useSubmit();
  const isLoading = ["loading", "submitting"].includes(navigation.state);

  const handleSync = useCallback(() => {
    submit(
      { action: "syncAbandonedCheckouts" },
      { method: "post" }
    );
  }, [submit]);

  useActionToast(actionData);

  return (
    <Page
      title="Abandoned Checkouts"
      backAction={{ content: "Abandoned Checkout", url: "/app/setup/abandoned-checkout" }}
      subtitle="Set up abandoned checkout tracking using Shopify webhooks and Flow automation"
    >
      <BlockStack gap="500">
        <LatestOperationBanner
          operationType={AdminOperationType.ABANDONED_CHECKOUTS_SYNC}
          returnPath="/app/setup/abandoned-checkouts"
          showDetails={false}
        />

        <Layout>
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">
                  Abandoned Checkout System Status
                </Text>
                <Text as="p" variant="bodyMd">
                  The abandoned checkout system now uses real-time Shopify webhooks and Flow automation.
                  Checkouts are automatically tracked when customers start the checkout process and marked as abandoned when confirmed by Shopify Flow.
                  You can still run a bulk sync to import historical data if needed.
                </Text>
                <Box paddingBlockStart="400">
                  <Button
                    variant="primary"
                    loading={isLoading}
                    disabled={isLoading}
                    onClick={handleSync}
                  >
                    Sync Historical Data
                  </Button>
                </Box>
              </BlockStack>
            </Card>
          </Layout.Section>

          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between">
                  <Text as="h2" variant="headingMd">
                    Abandoned Checkouts Overview
                  </Text>
                  <InlineStack gap="200">
                    <Badge tone="success">
                      {`${validCount} valid`}
                    </Badge>
                    <Badge tone="warning">
                      {`${invalidCount} invalid`}
                    </Badge>
                    <Badge tone="info">
                      {`${totalCount} total`}
                    </Badge>
                  </InlineStack>
                </InlineStack>

                <Divider />

                {totalCount === 0 ? (
                  <EmptyState
                    heading="No abandoned checkouts found"
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <p>Start a sync to fetch abandoned checkouts from your store.</p>
                  </EmptyState>
                ) : (
                  <BlockStack gap="400">
                    <Card>
                      <BlockStack gap="300">
                        <Text as="h3" variant="headingSm">
                          Analytics by Time Period
                        </Text>
                        <InlineStack gap="400">
                          <Box>
                            <Text as="p" variant="bodyMd">
                              Last 24 hours: <Text as="span" fontWeight="bold">{analytics.last24Hours}</Text>
                            </Text>
                          </Box>
                          <Box>
                            <Text as="p" variant="bodyMd">
                              Last 7 days: <Text as="span" fontWeight="bold">{analytics.last7Days}</Text>
                            </Text>
                          </Box>
                          <Box>
                            <Text as="p" variant="bodyMd">
                              Last 30 days: <Text as="span" fontWeight="bold">{analytics.last30Days}</Text>
                            </Text>
                          </Box>
                        </InlineStack>
                      </BlockStack>
                    </Card>

                    <Card>
                      <BlockStack gap="300">
                        <Text as="h3" variant="headingSm">
                          Analytics by Source
                        </Text>
                        <InlineStack gap="400" wrap>
                          {Object.entries(sourceStats).map(([source, stats]) => (
                            <Box key={source}>
                              <Text as="p" variant="bodyMd" fontWeight="bold">
                                {source.charAt(0).toUpperCase() + source.slice(1)}
                              </Text>
                              <Text as="p" variant="bodyMd">
                                Total: {stats.total}
                              </Text>
                              <Text as="p" variant="bodyMd">
                                Valid: {stats.valid}
                              </Text>
                            </Box>
                          ))}
                          {Object.keys(sourceStats).length === 0 && (
                            <Text as="p" variant="bodyMd" tone="subdued">
                              No data available yet
                            </Text>
                          )}
                        </InlineStack>
                      </BlockStack>
                    </Card>

                    <BlockStack gap="300">
                      <Text as="h3" variant="headingSm">
                        Recent Valid Abandoned Checkouts (Latest 10)
                      </Text>
                      <List type="bullet">
                        {recentCheckouts.map((checkout) => (
                          <List.Item key={checkout.id}>
                            <InlineStack gap="200">
                              <Text as="span">{checkout.email || "No email"}</Text>
                              <Text as="span">•</Text>
                              <Text as="span">${checkout.totalPrice}</Text>
                              <Text as="span">•</Text>
                              <Text as="span">{new Date(checkout.abandonedAt).toLocaleDateString()}</Text>
                              <Text as="span">•</Text>
                              <Badge tone="info" size="small">
                                {checkout.source}
                              </Badge>
                            </InlineStack>
                          </List.Item>
                        ))}
                      </List>
                      {validCount > 10 && (
                        <Text as="p" variant="bodyMd" tone="subdued">
                          And {validCount - 10} more valid checkouts...
                        </Text>
                      )}
                    </BlockStack>
                  </BlockStack>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
