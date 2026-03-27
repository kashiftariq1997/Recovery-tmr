import { Page, Text, BlockStack, Card, Button, Badge, Banner, Link, InlineStack, EmptyState, Box, Divider, Bleed, Thumbnail, ResourceList, ResourceItem, Modal, RadioButton, InlineGrid, Grid } from "@shopify/polaris";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { useActionData, useLoaderData, useSubmit, useNavigation } from "@remix-run/react";
import { PostIFeelLuckyProperties } from "../types/shopify-proxy-api/IFeelLucky";
import { type LoaderFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { renderShopifyId } from "../utils";
import { GID } from "../types/Utils";
import { DateTime } from "luxon";
import React from "react";
import db from "../db.server";

import { GET_CUSTOMER, GET_CUSTOMERS, GET_PRODUCT_DETAILED } from "../graphql/admin";
import { GetCustomerQuery, GetCustomerQueryVariables, GetCustomersQuery, GetCustomersQueryVariables, GetProductDetailedQuery, GetProductDetailedQueryVariables } from "../types/codegen/admin/admin.generated";
import { useActionToast } from "../hooks/useActionToast";
import { trackCustomCampaignEvent } from "../utils/klaviyo-events.server";
import { GraphQL } from "../utils.server";


/**
 * Handle React useLayoutEffect SSR warnings with useEffect
 * This follows the recommendation from React team for handling useLayoutEffect in SSR
 */
React.useLayoutEffect = React.useEffect;

/**
 * Interface for the banner info
 * @interface
 */
interface BannerInfo {
  success: string | null;
  errors: string[] | null;
}

/**
 * Loader function to fetch application details and related applications
 * @param {LoaderFunctionArgs} param0 - Loader function arguments
 */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const { id } = params;

  if (!id) {
    throw new Response("Missing application ID", { status: 400 });
  }

  try {
    // Get the main application by ID
    const mainApplication = await db.luckyDraw.findUnique({
      where: {
        id,
        shop: session.shop // Add shop filter for security
      }
    });

    if (!mainApplication) {
      throw new Response("Application not found", { status: 404 });
    }

    // Format the date to get the same day range
    const applicationDate = DateTime.fromJSDate(mainApplication.createdAt);
    const startOfDay = applicationDate.startOf('day').toJSDate();
    const endOfDay = applicationDate.endOf('day').toJSDate();

    // Parse the form body as PostIFeelLucky type
    const formBody = JSON.parse(mainApplication.formBody as any) as PostIFeelLuckyProperties;

    // Get other applications for the same email or customer ID on the same day
    // Filter based on whether the main application has a customer ID
    const whereCondition = mainApplication.customerId
      ? {
        // If main application has customer ID, only show applications from same customer
        shop: session.shop,
        id: { not: mainApplication.id },
        customerId: mainApplication.customerId,
        createdAt: {
          gte: startOfDay,
          lte: endOfDay
        }
      }
      : {
        // If main application has no customer ID, show applications with same email (but exclude those with customer IDs)
        shop: session.shop,
        id: { not: mainApplication.id },
        email: mainApplication.email,
        customerId: null, // Only show applications without customer ID
        createdAt: {
          gte: startOfDay,
          lte: endOfDay
        }
      };

    const sameDayApplications = await db.luckyDraw.findMany({
      where: whereCondition
    });

    // Check if there's already a winner for this day
    const existingWinnerForDay = await db.luckyDraw.findFirst({
      where: {
        shop: session.shop,
        isWinner: true,
        createdAt: {
          gte: startOfDay,
          lte: endOfDay
        }
      }
    });

    let product: GetProductDetailedQuery["product"] | null = null;
    if (mainApplication.productId) {
      const productResponse = await GraphQL.execute<GetProductDetailedQuery, GetProductDetailedQueryVariables>(admin, GET_PRODUCT_DETAILED, {
        variables: {
          id: renderShopifyId(mainApplication.productId, GID.PRODUCT).gid,
          variantsFirst: 100,
          metafieldsFirst: 10
        }
      }).catch((error) => {
        console.error(error);
        throw error;
      });

      product = productResponse?.product;
    }

    const customers = await GraphQL.execute<GetCustomersQuery, GetCustomersQueryVariables>(admin, GET_CUSTOMERS, {
      variables: {
        query: `email:${mainApplication.email}`,
        first: 10,
        after: null
      }
    }).catch((error) => {
      console.error(error);
      throw error;
    });

    let customer: GetCustomerQuery["customer"] | null = null;
    if (mainApplication.customerId) {
      const customerResponse = await GraphQL.execute<GetCustomerQuery, GetCustomerQueryVariables>(admin, GET_CUSTOMER, {
        variables: {
          customerId: renderShopifyId(mainApplication.customerId!, GID.CUSTOMER).gid
        }
      }).catch((error) => {
        console.error(error);
        throw error;
      });
      customer = customerResponse?.customer;
    }

    return {
      application: mainApplication,
      formBody,
      sameDayApplications,
      product,
      customerInfo: {
        existing: {
          customerId: mainApplication.customerId || null,
          customer
        },
        guest: {
          email: mainApplication.email,
          customers: customers?.customers?.edges.map(edge => edge.node) || []
        }
      },
      shopName: session.shop.split('.').at(0),
      hasCustomer: !!mainApplication.customerId,
      existingWinnerForDay
    };
  } catch (error) {
    if (error instanceof Response) throw error;
    throw new Response(`Failed to load application details: ${error instanceof Error ? error.message : 'Unknown error'}`, { status: 500 });
  }
};

/**
 * Action handler for selecting winners
 * @type {ActionProcessor}
 */
const actionHandlers: ActionProcessor = {
  selectWinner: async ({ input, session }) => {
    try {
      const { applicationId, allApplications } = input as {
        applicationId: string;
        allApplications?: { id: string; email: string }[];
      };

      // Get the winning application to verify shop ownership and get related info
      const winnerApplication = await db.luckyDraw.findUnique({
        where: { id: applicationId }
      });

      if (!winnerApplication) {
        return createErrorResponse("Application not found");
      }

      if (winnerApplication.shop !== session.shop) {
        return createErrorResponse("Unauthorized access to application");
      }

      // Get the application date to find all applications for the same day
      const applicationDate = DateTime.fromJSDate(winnerApplication.createdAt);
      const startOfDay = applicationDate.startOf('day').toJSDate();
      const endOfDay = applicationDate.endOf('day').toJSDate();

      // Get all applications for the same day that will be affected
      const allSameDayApplications = await db.luckyDraw.findMany({
        where: {
          shop: session.shop,
          createdAt: {
            gte: startOfDay,
            lte: endOfDay
          }
        }
      });

      // Update the selected application as winner
      await db.luckyDraw.update({
        where: { id: applicationId },
        data: {
          isWinner: true,
          wonAt: new Date(),
          status: "WON"
        }
      });

      // Mark all other applications for the same day as lost
      const loserApplications = allSameDayApplications.filter(app => app.id !== applicationId);
      if (loserApplications.length > 0) {
        await db.luckyDraw.updateMany({
          where: {
            id: { in: loserApplications.map(app => app.id) },
          },
          data: {
            isWinner: false,
            lostAt: new Date(),
            status: "LOST"
          }
        });
      }

      const winnerFormBody = JSON.parse(winnerApplication.formBody as any) as PostIFeelLuckyProperties;

      // Track events asynchronously in the background (don't wait for completion)
      const trackEventsAsync = async () => {
        try {
          // Determine if winner is logged-in customer or guest
          const isWinnerLoggedIn = !!winnerApplication.customerId;

          // Parse name for winner
          const winnerNameParts = (winnerFormBody.name || '').trim().split(' ');
          const winnerFirstName = winnerNameParts[0] || '';
          const winnerLastName = winnerNameParts.slice(1).join(' ') || '';

          // Track winner event
          const winnerEventPromise = trackCustomCampaignEvent(
            session,
            winnerApplication.email,
            "I Feel Lucky Winner Selected",
            {
              campaign_id: "ifl_2025",
              winner_application_id: applicationId,
              product_id: winnerApplication.productId,
              variant_id: winnerApplication.variantId,
              customer_id: winnerApplication.customerId,
              user_type: isWinnerLoggedIn ? "logged_in" : "guest",
              selection_date: new Date().toISOString(),
              selected_by: "admin",
              shop: session.shop,
              form_data: {
                name: winnerFormBody.name,
                phone: winnerFormBody.phone,
                occasion: winnerFormBody.occasion,
                delivery_date: winnerFormBody.delivery_date,
                has_gift_message: !!winnerFormBody.gift_message
              }
            },
            {
              firstName: winnerFirstName,
              lastName: winnerLastName,
              phone: winnerFormBody.phone || ''
            }
          ).catch((error) => {
            console.error("Failed to track winner event:", error);
          });

          // Group loser applications by email and exclude winner's email
          const loserEmailGroups = new Map<string, typeof loserApplications[0]>();

          loserApplications.forEach(loserApp => {
            // Only add to map if this email is not the winner's email and we haven't seen this email yet
            if (loserApp.email !== winnerApplication.email && !loserEmailGroups.has(loserApp.email)) {
              loserEmailGroups.set(loserApp.email, loserApp);
            }
          });

          // Send one event per unique email (excluding winner's email)
          const loserEventPromises = Array.from(loserEmailGroups.values()).map(async (loserApp) => {
            try {
              const loserFormBody = JSON.parse(loserApp.formBody as any) as PostIFeelLuckyProperties;
              const isLoserLoggedIn = !!loserApp.customerId;

              const loserNameParts = (loserFormBody.name || '').trim().split(' ');
              const loserFirstName = loserNameParts[0] || '';
              const loserLastName = loserNameParts.slice(1).join(' ') || '';

              return trackCustomCampaignEvent(
                session,
                loserApp.email,
                "I Feel Lucky Not Selected",
                {
                  campaign_id: "ifl_2025",
                  application_id: loserApp.id,
                  product_id: loserApp.productId,
                  variant_id: loserApp.variantId,
                  customer_id: loserApp.customerId,
                  user_type: isLoserLoggedIn ? "logged_in" : "guest",
                  selection_date: new Date().toISOString(),
                  winner_application_id: applicationId,
                  shop: session.shop,
                  form_data: {
                    name: loserFormBody.name,
                    phone: loserFormBody.phone,
                    occasion: loserFormBody.occasion,
                    delivery_date: loserFormBody.delivery_date,
                    has_gift_message: !!loserFormBody.gift_message
                  }
                },
                {
                  firstName: loserFirstName,
                  lastName: loserLastName,
                  phone: loserFormBody.phone || ''
                }
              );
            } catch (error) {
              console.error(`Failed to track "not selected" event for ${loserApp.email}:`, error);
            }
          });

          await Promise.allSettled([winnerEventPromise, ...loserEventPromises]);
        } catch (error) {
          console.error("Failed to track Klaviyo events:", error);
        }
      };

      trackEventsAsync();

      // Calculate unique email addresses that will receive "not selected" notifications
      const uniqueLoserEmails = new Set(
        loserApplications
          .filter(app => app.email !== winnerApplication.email)
          .map(app => app.email)
      );

      return createSuccessResponse(
        {
          selectedApplication: applicationId,
          affectedApplications: allSameDayApplications.length,
          closedApplications: loserApplications.length,
          notificationEmails: uniqueLoserEmails.size
        },
        `Application selected as winner successfully. ${uniqueLoserEmails.size > 0 ? `${uniqueLoserEmails.size} unique customer(s) will receive "not selected" email notifications.` : 'The winner will receive an email notification about winning.'}`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  }
};

/**
 * Action function to handle form submissions
 * @param {ActionFunctionArgs} args - Action function arguments
 * @returns {Promise<object>} The action result
 */
export const action = createAction(actionHandlers, {
  source: "lucky-draw-details"
});

/**
 * Application Details Page Component
 */
export default function ApplicationDetailsPage() {
  const { application, sameDayApplications, formBody, hasCustomer, customerInfo, shopName, product, existingWinnerForDay } = useLoaderData<typeof loader>();
  const actionData = useActionData() as BannerInfo;
  const submit = useSubmit();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === 'submitting';
  const isLoading = navigation.state === 'loading';

  // Convert BannerInfo to SerializedActionResponse format for useActionToast
  const actionResponse = actionData ? {
    success: !!actionData.success,
    message: actionData.success || undefined,
    error: actionData.errors || undefined
  } : null;

  // Use action toast for success notifications
  useActionToast(actionResponse);

  // State for confirmation modal
  const [showConfirmModal, setShowConfirmModal] = React.useState(false);
  const [selectedApplicationId, setSelectedApplicationId] = React.useState(application.id);

  // Combine main application with same-day applications for selection
  const allApplications = [application, ...sameDayApplications];
  const hasMultipleApplications = allApplications.length > 1;

  /**
   * Handler for opening the winner selection confirmation modal
   */
  const handleOpenConfirmModal = () => {
    setShowConfirmModal(true);
  };

  /**
   * Handler for confirming winner selection
   */
  const handleConfirmWinner = () => {
    const formData = new FormData();
    formData.append("action", "selectWinner");
    formData.append("applicationId", selectedApplicationId);

    // Pass information about all applications for reference
    if (hasMultipleApplications) {
      formData.append("allApplications", JSON.stringify(
        allApplications.map(app => ({ id: app.id, email: app.email, productId: app.productId }))
      ));
    }

    submit(formData, { method: "post" });
    setShowConfirmModal(false);
  };

  /**
   * Handler for canceling winner selection
   */
  const handleCancelSelection = () => {
    setShowConfirmModal(false);
    setSelectedApplicationId(application.id); // Reset to default
  };

  /**
   * Handler for selecting a winner (legacy - keeping for compatibility but not used for buttons)
   * @param {string} applicationId - The ID of the application to mark as winner
   */
  const handleSelectWinner = (applicationId: string) => {
    const formData = new FormData();
    formData.append("action", "selectWinner");
    formData.append("applicationId", applicationId);
    submit(formData, { method: "post" });
  };

  /**
   * Generate a link to the Shopify product
   * @param {string} productId - The product ID
   * @returns {string} The URL to the product in Shopify admin
   */
  const getProductUrl = (productId: string) => {
    const cleanId = renderShopifyId(productId, GID.PRODUCT).id;
    return `https://admin.shopify.com/store/${shopName}/products/${cleanId}`;
  };

  /**
   * Generate a link to the Shopify product variant
   * @param {string} productId - The product ID
   * @param {string} variantId - The variant ID
   * @returns {string} The URL to the product variant in Shopify admin
   */
  const getVariantUrl = (productId: string, variantId: string) => {
    const productCleanId = renderShopifyId(productId, GID.PRODUCT).id;
    const variantCleanId = renderShopifyId(variantId, GID.PRODUCTVARIANT).id;
    return `https://admin.shopify.com/store/${shopName}/products/${productCleanId}/variants/${variantCleanId}`;
  };

  /**
   * Generate a link to the Shopify customer
   * @param {string} customerId - The customer ID
   * @returns {string} The URL to the customer in Shopify admin
   */
  const getCustomerUrl = (customerId: string) => {
    const cleanId = renderShopifyId(customerId, GID.CUSTOMER).id;
    return `https://admin.shopify.com/store/${shopName}/customers/${cleanId}`;
  };

  // Ensure dates are properly converted for display
  const processedApplication = {
    ...application,
    createdAt: typeof application.createdAt === "string" ? new Date(application.createdAt) : application.createdAt,
    wonAt: application.wonAt && typeof application.wonAt === "string" ? new Date(application.wonAt) : application.wonAt,
    lostAt: application.lostAt && typeof application.lostAt === "string" ? new Date(application.lostAt) : application.lostAt,
  };

  // Process all related applications to handle date serialization
  const processedSameDayApplications = sameDayApplications.map(app => ({
    ...app,
    createdAt: typeof app.createdAt === "string" ? new Date(app.createdAt) : app.createdAt,
    wonAt: app.wonAt && typeof app.wonAt === "string" ? new Date(app.wonAt) : app.wonAt,
    lostAt: app.lostAt && typeof app.lostAt === "string" ? new Date(app.lostAt) : app.lostAt,
  }));


  return (
    <Page
      title="Application Details"
      subtitle={`Application ID: ${processedApplication.id.substring(0, 12)}...`}
      backAction={{ content: "Back", url: "/app/campaigns/i-feel-lucky" }}
      primaryAction={
        processedApplication.isWinner ? {
          content: "Already Selected as Winner",
          disabled: true
        } : existingWinnerForDay ? {
          content: "Winner Already Selected for Day",
          disabled: true
        } : {
          content: "Select as Winner",
          onAction: handleOpenConfirmModal,
          loading: isSubmitting
        }
      }
    >
      <Grid>
        <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 8, xl: 8 }}>
          <BlockStack gap="500">
            {/* Show info banner when there's already a winner for the day but this isn't it */}
            {existingWinnerForDay && !processedApplication.isWinner && (
              <Banner tone="info" title="Winner Already Selected">
                <BlockStack gap="300">
                  <Text variant="bodyMd" as="p">
                    A winner has already been selected for {processedApplication.createdAt.toLocaleDateString()}.
                    {existingWinnerForDay.id !== processedApplication.id && (
                      <> The winning application ID is {existingWinnerForDay.id.substring(0, 8)}...</>
                    )}
                  </Text>
                  {existingWinnerForDay.id !== processedApplication.id && (
                    <Box>
                      <Button
                        variant="primary"
                        size="slim"
                        url={`/app/campaigns/i-feel-lucky/${existingWinnerForDay.id}`}
                      >
                        View Winning Application
                      </Button>
                    </Box>
                  )}
                </BlockStack>
              </Banner>
            )}

            {/* Application Status Card */}
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h2" variant="headingMd">Application Status</Text>
                  {processedApplication.isWinner ? (
                    <Badge tone="success" size="large">Winner</Badge>
                  ) : (
                    <Badge tone="attention" size="large">Pending</Badge>
                  )}
                </InlineStack>

                <InlineGrid columns={2} gap="400">
                  <Box>
                    <Text variant="headingSm" as="h3" tone="subdued">Submitted</Text>
                    <Text variant="bodyLg" as="p" fontWeight="medium">
                      {new Date(processedApplication.createdAt).toLocaleDateString()}
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      {new Date(processedApplication.createdAt).toLocaleTimeString()}
                    </Text>
                  </Box>

                  {processedApplication.wonAt && (
                    <Box>
                      <Text variant="headingSm" as="h3" tone="subdued">Won Date</Text>
                      <Text variant="bodyLg" as="p" fontWeight="medium">
                        {new Date(processedApplication.wonAt).toLocaleDateString()}
                      </Text>
                      <Text variant="bodySm" as="p" tone="subdued">
                        {new Date(processedApplication.wonAt).toLocaleTimeString()}
                      </Text>
                    </Box>
                  )}
                </InlineGrid>
              </BlockStack>
            </Card>

            {/* Application Details Card */}
            <Card>
              <BlockStack gap="500">
                <Text as="h2" variant="headingMd">Application Details</Text>

                {!formBody ? (
                  <Banner tone="warning">
                    <Text variant="bodyMd" as="p">
                      Form data is not available for this application.
                    </Text>
                  </Banner>
                ) : (
                  <BlockStack gap="500">
                    {/* Contact Information */}
                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Text variant="headingSm" as="h3">Contact Information</Text>
                        <InlineGrid columns={{ xs: 1, sm: 2, md: 3 }} gap="400">
                          <Box>
                            <Text variant="bodySm" as="p" tone="subdued">Name</Text>
                            <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                              {formBody?.name || "N/A"}
                            </Text>
                          </Box>
                          <Box>
                            <Text variant="bodySm" as="p" tone="subdued">Email</Text>
                            <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                              {formBody?.email || "N/A"}
                            </Text>
                          </Box>
                          <Box>
                            <Text variant="bodySm" as="p" tone="subdued">Phone</Text>
                            <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                              {formBody?.phone || "N/A"}
                            </Text>
                          </Box>
                        </InlineGrid>
                      </BlockStack>
                    </Card>

                    {/* Address Information */}
                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Text variant="headingSm" as="h3">Shipping Address</Text>
                        <BlockStack gap="200">
                          <Text variant="bodyMd" as="p">
                            {formBody?.address || "N/A"}
                            {formBody?.address2 && (
                              <><br />{formBody.address2}</>
                            )}
                          </Text>
                          <Text variant="bodyMd" as="p">
                            {[formBody?.city, formBody?.province, formBody?.zip]
                              .filter(Boolean)
                              .join(", ") || "N/A"}
                          </Text>
                          <Text variant="bodyMd" as="p" fontWeight="medium">
                            {formBody?.country || "N/A"}
                          </Text>
                        </BlockStack>
                      </BlockStack>
                    </Card>

                    {/* Order Details */}
                    {(formBody.delivery_date || formBody.gift_message || formBody.occasion) && (
                      <Card background="bg-surface-secondary">
                        <BlockStack gap="300">
                          <Text variant="headingSm" as="h3">Order Details</Text>
                          <InlineGrid columns={formBody.gift_message ? 1 : 2} gap="400">
                            {formBody.delivery_date && (
                              <Box>
                                <Text variant="bodySm" as="p" tone="subdued">Delivery Date</Text>
                                <Text variant="bodyMd" as="p" fontWeight="medium">
                                  {formBody.delivery_date}
                                </Text>
                              </Box>
                            )}
                            {formBody.occasion && (
                              <Box>
                                <Text variant="bodySm" as="p" tone="subdued">Occasion</Text>
                                <Text variant="bodyMd" as="p" fontWeight="medium">
                                  {formBody.occasion}
                                </Text>
                              </Box>
                            )}
                            {formBody.gift_message && (
                              <Box>
                                <Text variant="bodySm" as="p" tone="subdued">Gift Message</Text>
                                <Card>
                                  <Text variant="bodyMd" as="p">
                                    <em>"{formBody.gift_message}"</em>
                                  </Text>
                                </Card>
                              </Box>
                            )}
                          </InlineGrid>
                        </BlockStack>
                      </Card>
                    )}
                  </BlockStack>
                )}
              </BlockStack>
            </Card>

            {/* Similar Applications */}
            <Card>
              <BlockStack gap="500">
                <Text as="h2" variant="headingMd">
                  Similar Applications {hasCustomer ? "- Same Customer" : "- Same Email"}
                </Text>

                <Bleed marginInline="500">
                  <Divider />
                </Bleed>

                {processedSameDayApplications.length > 0 ? (
                  <ResourceList
                    resourceName={{ singular: "application", plural: "applications" }}
                    items={processedSameDayApplications}
                    renderItem={(item) => {
                      const { id, email, customerId, productId, variantId, createdAt, isWinner } = item;

                      return (
                        <ResourceItem
                          id={id}
                          url={`/app/campaigns/i-feel-lucky/${id}`}
                          accessibilityLabel={`View application ${id}`}
                        >
                          <InlineStack align="space-between" gap="400">
                            <BlockStack gap="200">
                              <Text variant="headingSm" as="h3">
                                Application {id.substring(0, 8)}...
                              </Text>
                              <Text variant="bodyMd" as="p" tone="subdued">
                                {email}
                              </Text>
                              <Text variant="bodySm" as="p" tone="subdued">
                                {createdAt.toLocaleString()}
                              </Text>
                            </BlockStack>

                            <BlockStack gap="200" align="end">
                              {isWinner ? (
                                <Badge tone="success">Winner</Badge>
                              ) : (
                                <Badge tone="attention">Pending</Badge>
                              )}

                              <InlineStack gap="200">
                                <Link url={getProductUrl(productId)} target="_blank" removeUnderline>
                                  <Button size="micro" variant="plain">
                                    Product
                                  </Button>
                                </Link>
                                {customerId && (
                                  <Link url={getCustomerUrl(customerId)} target="_blank" removeUnderline>
                                    <Button size="micro" variant="plain">
                                      Customer
                                    </Button>
                                  </Link>
                                )}
                              </InlineStack>
                            </BlockStack>
                          </InlineStack>
                        </ResourceItem>
                      );
                    }}
                  />
                ) : (
                  <EmptyState
                    heading="No similar applications found"
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <Text variant="bodyMd" as="p" tone="subdued">
                      {hasCustomer
                        ? "No other applications from this customer were found on the same day."
                        : "No other applications with this email address were found on the same day."
                      }
                    </Text>
                  </EmptyState>
                )}
              </BlockStack>
            </Card>
          </BlockStack>
        </Grid.Cell>

        <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 2, lg: 4, xl: 4 }}>
          <BlockStack gap="500">
            {/* Customer Information Card */}
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h2" variant="headingMd">
                    Customer Information
                  </Text>
                  {hasCustomer ? (
                    <Badge tone="success">Registered</Badge>
                  ) : (
                    <Badge tone="info">Guest</Badge>
                  )}
                </InlineStack>

                <Box>
                  <Text variant="headingSm" as="h3" tone="subdued">Contact Email</Text>
                  <Text variant="bodyLg" as="p" fontWeight="medium" breakWord>{customerInfo.guest.email}</Text>
                </Box>

                {hasCustomer && customerInfo?.existing?.customer ? (
                  <BlockStack gap="400">
                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Text variant="headingSm" as="h3">Customer Details</Text>
                        <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                          <Box>
                            <Text variant="bodySm" as="p" tone="subdued">Name</Text>
                            <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                              {`${customerInfo.existing.customer.firstName || ''} ${customerInfo.existing.customer.lastName || ''}`.trim() || customerInfo.existing.customer.displayName || 'N/A'}
                            </Text>
                          </Box>
                          <Box>
                            <Text variant="bodySm" as="p" tone="subdued">Customer ID</Text>
                            <Link url={getCustomerUrl(customerInfo.existing.customerId!)} target="_blank" removeUnderline>
                              <Text variant="bodyMd" as="span" fontWeight="medium" breakWord>
                                {customerInfo.existing.customerId?.substring(0, 12)}...
                              </Text>
                            </Link>
                          </Box>
                        </InlineGrid>

                        {customerInfo.existing.customer.defaultPhoneNumber?.phoneNumber && (
                          <Box>
                            <Text variant="bodySm" as="p" tone="subdued">Phone</Text>
                            <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                              {customerInfo.existing.customer.defaultPhoneNumber.phoneNumber}
                            </Text>
                          </Box>
                        )}
                      </BlockStack>
                    </Card>

                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Text variant="headingSm" as="h3">Customer Metrics</Text>
                        <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                          <Box>
                            <Text variant="bodySm" as="p" tone="subdued">Total Spent</Text>
                            <Text variant="bodyLg" as="p" fontWeight="semibold" tone="success">
                              {customerInfo.existing.customer.amountSpent?.amount
                                ? `${customerInfo.existing.customer.amountSpent.amount} ${customerInfo.existing.customer.amountSpent.currencyCode || 'USD'}`
                                : '$0.00'}
                            </Text>
                          </Box>
                          <Box>
                            <Text variant="bodySm" as="p" tone="subdued">Orders</Text>
                            <Text variant="bodyLg" as="p" fontWeight="semibold">
                              {customerInfo.existing.customer.numberOfOrders || 0}
                            </Text>
                          </Box>
                        </InlineGrid>

                        <Box>
                          <Text variant="bodySm" as="p" tone="subdued">Customer Since</Text>
                          <Text variant="bodyMd" as="p" fontWeight="medium">
                            {new Date(customerInfo.existing.customer.createdAt).toLocaleDateString()}
                          </Text>
                        </Box>
                      </BlockStack>
                    </Card>

                    {customerInfo.existing.customer.defaultAddress && (
                      <Card background="bg-surface-secondary">
                        <BlockStack gap="300">
                          <Text variant="headingSm" as="h3">Default Address</Text>
                          <Text variant="bodyMd" as="p">
                            {[
                              customerInfo.existing.customer.defaultAddress.address1,
                              customerInfo.existing.customer.defaultAddress.city,
                              customerInfo.existing.customer.defaultAddress.province,
                              customerInfo.existing.customer.defaultAddress.country
                            ].filter(Boolean).join(', ')}
                          </Text>
                        </BlockStack>
                      </Card>
                    )}

                    {customerInfo.existing.customer.tags && customerInfo.existing.customer.tags.length > 0 && (
                      <Card background="bg-surface-secondary">
                        <BlockStack gap="300">
                          <Text variant="headingSm" as="h3">Customer Tags</Text>
                          <InlineStack gap="200" wrap>
                            {customerInfo.existing.customer.tags.map((tag, tagIndex) => (
                              <Badge key={tagIndex} tone="info">{tag}</Badge>
                            ))}
                          </InlineStack>
                        </BlockStack>
                      </Card>
                    )}
                  </BlockStack>
                ) : hasCustomer ? (
                  <BlockStack gap="300">
                    <Banner tone="warning" title="Customer Data Unavailable">
                      <Text variant="bodyMd" as="p">
                        Customer ID is linked but detailed information could not be retrieved.
                      </Text>
                    </Banner>

                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Box>
                          <Text variant="bodySm" as="p" tone="subdued">Customer ID</Text>
                          <Link url={getCustomerUrl(customerInfo?.existing?.customerId || '')} target="_blank" removeUnderline>
                            <Text variant="bodyMd" as="span" fontWeight="medium">
                              {customerInfo?.existing?.customerId?.substring(0, 12)}...
                            </Text>
                          </Link>
                        </Box>
                      </BlockStack>
                    </Card>
                  </BlockStack>
                ) : customerInfo?.guest?.customers && customerInfo.guest.customers.length > 0 ? (
                  <BlockStack gap="300">
                    <Banner tone="info" title="Matching Customer Account Found">
                      <Text variant="bodyMd" as="p">
                        This guest application matches an existing customer account.
                      </Text>
                    </Banner>

                    {customerInfo.guest.customers.map((customer, index) => (
                      <Card key={customer.id} background="bg-surface-secondary">
                        <BlockStack gap="400">
                          <InlineStack align="space-between" blockAlign="center">
                            <Text variant="headingSm" as="h3">Matching Customer</Text>
                            <Link url={getCustomerUrl(customer.id)} target="_blank" removeUnderline>
                              <Button size="micro" variant="plain">View Customer</Button>
                            </Link>
                          </InlineStack>

                          <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                            <Box>
                              <Text variant="bodySm" as="p" tone="subdued">Name</Text>
                              <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                                {`${customer.firstName || ''} ${customer.lastName || ''}`.trim() || customer.displayName || 'N/A'}
                              </Text>
                            </Box>
                            <Box>
                              <Text variant="bodySm" as="p" tone="subdued">Total Spent</Text>
                              <Text variant="bodyMd" as="p" fontWeight="semibold" tone="success" breakWord>
                                {customer.amountSpent?.amount
                                  ? `${customer.amountSpent.amount} ${customer.amountSpent.currencyCode || 'USD'}`
                                  : '$0.00'}
                              </Text>
                            </Box>
                          </InlineGrid>

                          <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                            <Box>
                              <Text variant="bodySm" as="p" tone="subdued">Orders</Text>
                              <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                                {customer.numberOfOrders || 0}
                              </Text>
                            </Box>
                            <Box>
                              <Text variant="bodySm" as="p" tone="subdued">Customer Since</Text>
                              <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                                {new Date(customer.createdAt).toLocaleDateString()}
                              </Text>
                            </Box>
                          </InlineGrid>

                          {customer.tags && customer.tags.length > 0 && (
                            <Box>
                              <Text variant="bodySm" as="p" tone="subdued">Tags</Text>
                              <InlineStack gap="200" wrap>
                                {customer.tags.slice(0, 3).map((tag, tagIndex) => (
                                  <Badge key={tagIndex} tone="info" size="small">{tag}</Badge>
                                ))}
                                {customer.tags.length > 3 && (
                                  <Text variant="bodySm" as="span" tone="subdued">
                                    +{customer.tags.length - 3} more
                                  </Text>
                                )}
                              </InlineStack>
                            </Box>
                          )}
                        </BlockStack>
                      </Card>
                    ))}
                  </BlockStack>
                ) : (
                  <Banner tone="info" title="Guest Application">
                    <Text variant="bodyMd" as="p">
                      This application came from a guest with no existing customer account.
                    </Text>
                  </Banner>
                )}
              </BlockStack>
            </Card>

            {/* Product Information Card */}
            <Card roundedAbove="sm">
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">
                  Product Information
                </Text>

                <Bleed marginInline="500">
                  <Divider />
                </Bleed>

                {product ? (
                  <BlockStack gap="400">
                    {/* Product Header with Image */}
                    <Box>
                      <InlineStack gap="300" align="start">
                        {product.featuredMedia?.preview?.image && (
                          <Thumbnail
                            source={product.featuredMedia.preview.image.url}
                            alt={product.title}
                            size="medium"
                          />
                        )}
                        <BlockStack gap="300" align="start">
                          <Box>
                            <Text variant="headingMd" as="h3">{product.title}</Text>
                            <Text variant="bodyMd" as="p" tone="subdued">
                              {product.vendor ? `by ${product.vendor}` : ''}
                            </Text>
                          </Box>
                          <InlineStack gap="200">
                            <Badge tone={product.status === 'ACTIVE' ? 'success' : 'critical'}>
                              {product.status || 'Unknown'}
                            </Badge>
                            {product.productType && (
                              <Badge tone="info">{product.productType}</Badge>
                            )}
                          </InlineStack>
                          <Link url={getProductUrl(application.productId)} target="_blank" removeUnderline>
                            <Button size="slim" variant="plain">View in Admin</Button>
                          </Link>
                        </BlockStack>
                      </InlineStack>
                    </Box>

                    <Divider />

                    {/* Variant Information */}
                    {application.variantId && product.variants?.edges && (
                      <>
                        <Box>
                          <BlockStack gap="400">
                            <Text variant="headingMd" as="h3">Selected Variant</Text>
                            <Divider />
                            {(() => {
                              const selectedVariant = product.variants.edges.find(
                                edge => edge.node.id === renderShopifyId(application.variantId, GID.PRODUCTVARIANT).gid
                              )?.node;

                              if (selectedVariant) {
                                return (
                                  <BlockStack gap="300">
                                    <Box>
                                      <Text variant="bodyMd" as="p" fontWeight="semibold">
                                        {selectedVariant.title}
                                      </Text>
                                      <Text variant="bodySm" as="p" tone="subdued">
                                        Variant ID: {application.variantId}
                                      </Text>
                                    </Box>

                                    {/* Price Information */}
                                    <Card>
                                      <BlockStack gap="300">
                                        <Text variant="headingXs" as="h4">Pricing</Text>
                                        <InlineStack gap="400" align="start">
                                          <Box>
                                            <Text variant="bodyMd" as="p" fontWeight="semibold" tone="success">
                                              ${selectedVariant.price || "0.00"}
                                            </Text>
                                            <Text variant="bodySm" as="p" tone="subdued">Current Price</Text>
                                          </Box>
                                          {selectedVariant.compareAtPrice && (
                                            <Box>
                                              <Text variant="bodyMd" as="p" tone="subdued" textDecorationLine="line-through">
                                                ${selectedVariant.compareAtPrice}
                                              </Text>
                                              <Text variant="bodySm" as="p" tone="subdued">Compare At</Text>
                                            </Box>
                                          )}
                                        </InlineStack>
                                      </BlockStack>
                                    </Card>

                                    {/* Inventory & Details */}
                                    <Card>
                                      <BlockStack gap="300">
                                        <Text variant="headingXs" as="h4">Inventory & Details</Text>
                                        <InlineStack gap="400" align="start">
                                          <Box>
                                            <InlineStack gap="200" align="center">
                                              <Text variant="bodyMd" as="p" fontWeight="semibold">
                                                {selectedVariant.inventoryQuantity?.toString() || "0"}
                                              </Text>
                                              <Badge
                                                tone={
                                                  !selectedVariant.inventoryQuantity || selectedVariant.inventoryQuantity === 0
                                                    ? "critical"
                                                    : selectedVariant.inventoryQuantity < 10
                                                      ? "warning"
                                                      : "success"
                                                }
                                                size="small"
                                              >
                                                {!selectedVariant.inventoryQuantity || selectedVariant.inventoryQuantity === 0
                                                  ? "Out of Stock"
                                                  : selectedVariant.inventoryQuantity < 10
                                                    ? "Low Stock"
                                                    : "In Stock"}
                                              </Badge>
                                            </InlineStack>
                                            <Text variant="bodySm" as="p" tone="subdued">Units Available</Text>
                                          </Box>
                                          {selectedVariant.sku && (
                                            <Box>
                                              <Text variant="bodyMd" as="p" fontWeight="medium">
                                                {selectedVariant.sku}
                                              </Text>
                                              <Text variant="bodySm" as="p" tone="subdued">SKU</Text>
                                            </Box>
                                          )}
                                        </InlineStack>
                                      </BlockStack>
                                    </Card>

                                    <Link url={getVariantUrl(application.productId, application.variantId)} target="_blank" removeUnderline>
                                      <Button size="slim" variant="plain">View Variant in Admin</Button>
                                    </Link>
                                  </BlockStack>
                                );
                              } else {
                                return (
                                  <Banner tone="warning">
                                    <Text variant="bodyMd" as="p">
                                      Selected variant not found in product data.
                                    </Text>
                                  </Banner>
                                );
                              }
                            })()}
                          </BlockStack>
                        </Box>
                      </>
                    )}

                    {/* Available Variants Summary */}
                    {product.variants?.edges && product.variants.edges.length > 1 && (
                      <>
                        <Divider />
                        <Box>
                          <Text variant="headingSm" as="h3">Other Available Variants</Text>
                          <Text variant="bodyMd" as="p" tone="subdued">
                            This product has {product.variants.edges.length} total variant{product.variants.edges.length !== 1 ? 's' : ''}.
                          </Text>
                          <Card>
                            <BlockStack gap="300">
                              {product.variants.edges.slice(0, 3).map((edge, index) => {
                                const isSelected = edge.node.id === renderShopifyId(application.variantId, GID.PRODUCTVARIANT).gid;
                                return (
                                  <InlineStack key={edge.node.id} gap="300" align="space-between" blockAlign="center">
                                    <Box>
                                      <InlineStack gap="200" align="start">
                                        <Text variant="bodyMd" as="p" fontWeight={isSelected ? "semibold" : "regular"}>
                                          {edge.node.title}
                                        </Text>
                                        {isSelected && (
                                          <Badge tone="info" size="small">Selected</Badge>
                                        )}
                                      </InlineStack>
                                    </Box>
                                    <Text variant="bodyMd" as="p" fontWeight="medium" tone="success">
                                      ${edge.node.price || '0.00'}
                                    </Text>
                                  </InlineStack>
                                );
                              })}
                              {product.variants.edges.length > 3 && (
                                <Box paddingBlockStart="200">
                                  <Text variant="bodySm" as="p" tone="subdued" alignment="center">
                                    ... and {product.variants.edges.length - 3} more variant{product.variants.edges.length - 3 !== 1 ? 's' : ''}
                                  </Text>
                                </Box>
                              )}
                            </BlockStack>
                          </Card>
                        </Box>
                      </>
                    )}
                  </BlockStack>
                ) : (
                  <BlockStack gap="300">
                    <Banner tone="warning" title="Product Data Unavailable">
                      <Text variant="bodyMd" as="p">
                        Product information could not be retrieved.
                      </Text>
                    </Banner>

                    <Box>
                      <Text variant="headingSm" as="h3">Product ID</Text>
                      <Link url={getProductUrl(application.productId)} target="_blank" removeUnderline>
                        <Text variant="bodyMd" as="span">{application.productId}</Text>
                      </Link>
                    </Box>

                    {application.variantId && (
                      <Box>
                        <Text variant="headingSm" as="h3">Variant ID</Text>
                        <Link url={getVariantUrl(application.productId, application.variantId)} target="_blank" removeUnderline>
                          <Text variant="bodyMd" as="span">{application.variantId}</Text>
                        </Link>
                      </Box>
                    )}
                  </BlockStack>
                )}
              </BlockStack>
            </Card>
          </BlockStack>
        </Grid.Cell>
      </Grid>

      {/* Winner Selection Confirmation Modal */}
      <Modal
        open={showConfirmModal}
        onClose={handleCancelSelection}
        title="Select Winner"
        size="large"
        primaryAction={{
          content: hasMultipleApplications ? "Confirm Selection" : "Select as Winner",
          onAction: handleConfirmWinner,
          loading: isSubmitting,
          destructive: hasMultipleApplications,
          accessibilityLabel: hasMultipleApplications
            ? `Confirm selection of application ${selectedApplicationId.substring(0, 8)} as winner`
            : `Select application ${application.id.substring(0, 8)} as winner`
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCancelSelection,
            accessibilityLabel: "Cancel winner selection"
          }
        ]}
        activator={undefined}
      >
        <Modal.Section>
          <BlockStack gap="500">
            {hasMultipleApplications ? (
              <Banner tone="warning" title="Multiple Applications Found">
                <Text variant="bodyMd" as="p">
                  There are <strong>{allApplications.length} applications</strong> for <strong>{application.email}</strong> on this day.
                  Selecting a winner will automatically mark all other applications as lost.
                </Text>
              </Banner>
            ) : (
              <Banner tone="info" title="Confirm Winner Selection">
                <Text variant="bodyMd" as="p">
                  You are about to select application <strong>{application.id.substring(0, 8)}...</strong> as the winner.
                </Text>
              </Banner>
            )}

            {hasMultipleApplications && (
              <BlockStack gap="400">
                <Text variant="headingSm" as="h3">Choose the winning application:</Text>
                <BlockStack gap="300">
                  {allApplications.map((app) => {
                    const appFormBody = app.id === application.id ? formBody : JSON.parse(app.formBody as any) as PostIFeelLuckyProperties;
                    const isSelected = selectedApplicationId === app.id;

                    return (
                      <Card
                        key={app.id}
                        background={isSelected ? "bg-surface-selected" : "bg-surface"}
                      >
                        <InlineStack gap="400" align="start" blockAlign="start">
                          <RadioButton
                            label={`Select application ${app.id.substring(0, 8)}... as winner`}
                            labelHidden
                            checked={isSelected}
                            id={`radio-${app.id}`}
                            name="selectedApplication"
                            onChange={() => setSelectedApplicationId(app.id)}
                            ariaDescribedBy={`app-details-${app.id}`}
                          />
                          <BlockStack gap="300" align="start">
                            <InlineStack gap="200" align="start" blockAlign="center">
                              <Text variant="headingSm" as="h4" id={`app-details-${app.id}`}>
                                Application {app.id.substring(0, 8)}...
                              </Text>
                              {app.id === application.id && (
                                <Badge tone="info" size="small">Current</Badge>
                              )}
                            </InlineStack>

                            <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                              <Box>
                                <Text variant="bodySm" as="p" tone="subdued">Contact</Text>
                                <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                                  {appFormBody?.name}
                                </Text>
                                <Text variant="bodySm" as="p" tone="subdued" breakWord>
                                  {appFormBody?.email}
                                </Text>
                              </Box>
                              <Box>
                                <Text variant="bodySm" as="p" tone="subdued">Submitted</Text>
                                <Text variant="bodyMd" as="p" fontWeight="medium" breakWord>
                                  {new Date(typeof app.createdAt === "string" ? app.createdAt : app.createdAt).toLocaleDateString()}
                                </Text>
                                <Text variant="bodySm" as="p" tone="subdued" breakWord>
                                  {new Date(typeof app.createdAt === "string" ? app.createdAt : app.createdAt).toLocaleTimeString()}
                                </Text>
                              </Box>
                            </InlineGrid>

                            <InlineStack gap="200" align="start">
                              <Link url={getProductUrl(app.productId)} target="_blank" removeUnderline>
                                <Button size="micro" variant="plain" accessibilityLabel={`View product for application ${app.id.substring(0, 8)}`}>
                                  View Product
                                </Button>
                              </Link>
                              {app.variantId && (
                                <Link url={getVariantUrl(app.productId, app.variantId)} target="_blank" removeUnderline>
                                  <Button size="micro" variant="plain" accessibilityLabel={`View variant for application ${app.id.substring(0, 8)}`}>
                                    View Variant
                                  </Button>
                                </Link>
                              )}
                            </InlineStack>
                          </BlockStack>
                        </InlineStack>
                      </Card>
                    );
                  })}
                </BlockStack>
              </BlockStack>
            )}

            <Banner tone="critical" title="This action cannot be undone">
              <BlockStack gap="300">
                <Text variant="bodyMd" as="p">
                  Selecting a winner will automatically:
                </Text>
                <BlockStack gap="200">
                  <InlineStack gap="200" align="start">
                    <Text variant="bodyMd" as="span">•</Text>
                    <Text variant="bodyMd" as="p">Mark the selected application as the winner</Text>
                  </InlineStack>
                  <InlineStack gap="200" align="start">
                    <Text variant="bodyMd" as="span">•</Text>
                    <Text variant="bodyMd" as="p">Mark all other applications for this day as lost</Text>
                  </InlineStack>
                  <InlineStack gap="200" align="start">
                    <Text variant="bodyMd" as="span">•</Text>
                    <Text variant="bodyMd" as="p">Send email notifications to all applicants about the results</Text>
                  </InlineStack>
                </BlockStack>
              </BlockStack>
            </Banner>
          </BlockStack>
        </Modal.Section>
      </Modal>
    </Page>
  );
}
