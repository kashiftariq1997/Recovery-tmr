import type { LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useNavigate, useNavigation, useSubmit } from "@remix-run/react";
import { Badge, Banner, BlockStack, Box, Button, Card, Divider, EmptyState, Icon, InlineStack, Page, ResourceItem, ResourceList, Text } from "@shopify/polaris";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { CollectionFeaturedIcon } from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";
import { CREATE_CARRIER_SERVICE, UPDATE_CARRIER_SERVICE, GET_CARRIER_SERVICES } from "../graphql/admin";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { renderShopifyId } from "../utils";
import { GraphQL } from "../utils.server";
import { GetCarrierServicesQuery, GetCarrierServicesQueryVariables } from "../types/codegen/admin/admin.generated";
import { useEffect } from "react";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const callbackUrl = `${process.env.SHOPIFY_APP_URL}/carrier-service`;
  const carrierServiceName = `TMR App - ${process.env.NODE_ENV != 'production' ? 'Development' : 'Production'}`;

  try {
    const carrierServicesResponse = await GraphQL.execute<GetCarrierServicesQuery, GetCarrierServicesQueryVariables>(admin, GET_CARRIER_SERVICES, {
      variables: { first: 10 }
    });

    return {
      carrierServices: carrierServicesResponse?.carrierServices,
      targetCarrierService: carrierServicesResponse?.carrierServices.edges.find(
        (edge) => edge.node.name === carrierServiceName
      )?.node,
      env: { callbackUrl, carrierServiceName }
    };
  } catch (error) {
    return {
      carrierServices: null,
      targetCarrierService: null,
      env: { callbackUrl, carrierServiceName },
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

const actionHandlers: ActionProcessor = {
  create_carrier: async ({ admin, input }) => {
    const callbackUrl = `${process.env.SHOPIFY_APP_URL}/carrier-service`;
    const carrierServiceName = `TMR App - ${process.env.NODE_ENV != 'production' ? 'Development' : 'Production'}`;

    try {
      const response = await GraphQL.execute(admin, CREATE_CARRIER_SERVICE, {
        variables: {
          input: {
            active: input.active,
            callbackUrl,
            name: carrierServiceName,
            supportsServiceDiscovery: true
          }
        }
      });

      if (response?.carrierServiceCreate?.userErrors?.length > 0) {
        throw new Error(response.carrierServiceCreate.userErrors[0].message);
      }

      return createSuccessResponse(
        response?.carrierServiceCreate?.carrierService,
        "Carrier service created successfully."
      );
    } catch (error: unknown) {
      return createErrorResponse(error instanceof Error ? error.message : "Unknown error occurred");
    }
  },

  update_carrier: async ({ admin, input }) => {
    const callbackUrl = `${process.env.SHOPIFY_APP_URL}/carrier-service`;
    const carrierServiceName = `TMR App - ${process.env.NODE_ENV != 'production' ? 'Development' : 'Production'}`;

    try {
      const response = await GraphQL.execute(admin, UPDATE_CARRIER_SERVICE, {
        variables: {
          input: {
            id: input.id,
            active: input.active,
            callbackUrl,
            name: carrierServiceName,
            supportsServiceDiscovery: true
          }
        }
      });

      if (response?.carrierServiceUpdate?.userErrors?.length > 0) {
        throw new Error(response.carrierServiceUpdate.userErrors[0].message);
      }

      const actionDescription = input.active !== undefined ?
        (input.active ? "activated" : "deactivated") : "updated";

      return createSuccessResponse(
        response?.carrierServiceUpdate?.carrierService,
        `Carrier service ${actionDescription} successfully.`
      );
    } catch (error: unknown) {
      return createErrorResponse(error instanceof Error ? error.message : "Unknown error occurred");
    }
  }
};

export const action = createAction(actionHandlers);

export default function CarrierService() {
  const loaderData = useLoaderData<typeof loader>();
  const { carrierServices, targetCarrierService, env } = loaderData;
  const error = 'error' in loaderData ? loaderData.error : undefined;
  const submit = useSubmit();
  const navigate = useNavigate();
  const actionData = useActionData<typeof action>();

  const nav = useNavigation();
  const isLoading = nav.state === "loading";
  const isSubmitting = nav.state === "submitting";

  const isDataLoaded = !!carrierServices;
  const hasCarrierService = isDataLoaded && !!targetCarrierService;
  const carrierServiceId = targetCarrierService?.id || '';
  const isCarrierServiceActive = targetCarrierService?.active || false;
  const callbackUrlMatch = hasCarrierService && targetCarrierService.callbackUrl === env.callbackUrl;

  const content = {
    heading: "Carrier services handle custom shipping rates that will be displayed to customers at checkout. Configure your carrier service here.",
    pageTitle: "Carrier Service",
    pageSubtitle: "Configure and manage your shipping rate carrier service"
  };

  const createCarrierService = () => {
    if (hasCarrierService) return;
    submit({
      action: 'create_carrier',
      active: true
    }, { replace: true, method: "POST", encType: "application/json" });
  };

  const refreshCarrierService = () => {
    if (!hasCarrierService || !carrierServiceId) return;
    submit({
      action: 'update_carrier',
      id: carrierServiceId,
      active: true
    }, { replace: true, method: "POST", encType: "application/json" });
  };

  const toggleCarrierService = (active: boolean) => {
    if (!hasCarrierService || !carrierServiceId) return;
    submit({
      action: 'update_carrier',
      id: carrierServiceId,
      active
    }, { replace: true, method: "POST", encType: "application/json" });
  };

  const getBannerInfo = () => {
    if (error) {
      return {
        title: "Unable to load carrier services",
        description: error,
        tone: "critical"
      };
    }

    if (!isDataLoaded) {
      return {
        title: "No carrier service data",
        description: "Unable to load carrier service configuration.",
        tone: "critical"
      };
    }

    if (!hasCarrierService) {
      return {
        title: "No carrier service configured",
        action: {
          onAction: createCarrierService,
          content: "Create carrier service",
          disabled: isSubmitting,
          loading: isSubmitting
        },
        description: "Create a carrier service to enable custom shipping rates at checkout.",
        tone: "info"
      };
    } else if (!callbackUrlMatch) {
      return {
        title: "Callback URL needs updating",
        description: "Your carrier service callback URL doesn't match your current server URL and needs to be updated.",
        action: {
          onAction: refreshCarrierService,
          content: "Fix URL",
          disabled: isSubmitting || !carrierServiceId,
          loading: isSubmitting
        },
        tone: "warning"
      };
    } else {
      return {
        title: "Carrier service is working correctly",
        description: "Your shipping rates are configured and will be displayed to customers at checkout.",
        action: isCarrierServiceActive ? {
          onAction: () => toggleCarrierService(false),
          content: "Disable service",
          disabled: isSubmitting || !carrierServiceId,
          loading: isSubmitting
        } : {
          onAction: () => toggleCarrierService(true),
          content: "Enable service",
          disabled: isSubmitting || !carrierServiceId,
          loading: isSubmitting
        },
        tone: "success"
      };
    }
  };

  const renderStatusBadge = (isActive: boolean) => (
    <Badge tone={isActive ? "success" : "critical"}>
      {isActive ? "Active" : "Inactive"}
    </Badge>
  );

  const bannerInfo = getBannerInfo();
  const carrierServicesList = isDataLoaded && carrierServices?.edges ?
    carrierServices.edges.map(({ node }) => node) : [];

  useActionToast(actionData, { showSuccessToast: true });
  useLoaderToast({ error }, 'error', {
    errorMessage: error || "Failed to load carrier service data. Please refresh the page."
  });

  // App Bridge loading with proper timing and cleanup
  useAppBridgeLoading(isLoading);

  return (
    <Page
      backAction={{ content: "Setup", url: "/app/setup" }}
      title={content.pageTitle}
      subtitle={content.pageSubtitle}
      primaryAction={
        hasCarrierService && (
          <Button
            onClick={refreshCarrierService}
            disabled={isSubmitting}
            loading={isSubmitting}
          >
            Refresh carrier service
          </Button>
        )
      }
    >
      <BlockStack gap="500">
        <Banner
          title={bannerInfo.title}
          action={bannerInfo.action}
          tone={bannerInfo.tone as any}
        >
          <p>{bannerInfo.description}</p>
        </Banner>

        {hasCarrierService && (
          <Card>
            <BlockStack gap="400">
              <InlineStack align="space-between" blockAlign="center">
                <Text as="h2" variant="headingMd">
                  Service Status
                </Text>
                <InlineStack gap="300" align="start" blockAlign="center">
                  {renderStatusBadge(isCarrierServiceActive)}
                  <Text as="span" variant="bodyMd" tone="subdued">
                    {isCarrierServiceActive ?
                      "Rates will be displayed at checkout" :
                      "Rates will not be displayed at checkout"}
                  </Text>
                </InlineStack>
              </InlineStack>
            </BlockStack>
          </Card>
        )}

        <Card>
          <BlockStack gap="400">
            <InlineStack align="space-between" blockAlign="center">
              <Text as="h2" variant="headingMd">
                Carrier Services
              </Text>
              {carrierServicesList.length > 0 && (
                <Text as="p" variant="bodyMd" tone="subdued">
                  {carrierServicesList.length} {carrierServicesList.length === 1 ? 'service' : 'services'}
                </Text>
              )}
            </InlineStack>

            {carrierServicesList.length > 0 ? (
              <ResourceList
                resourceName={{ singular: 'Carrier Service', plural: 'Carrier Services' }}
                items={carrierServicesList}
                selectable={false}
                renderItem={(item) => {
                  const { id, name, formattedName, active, callbackUrl, supportsServiceDiscovery } = item;
                  const isTargetService = targetCarrierService && targetCarrierService.id === id;
                  const parsedId = renderShopifyId(id).id;

                  return (
                    <ResourceItem
                      id={id}
                      onClick={() => navigate(`/app/setup/carrier-service/${renderShopifyId(id).id}`)}
                      shortcutActions={isTargetService ? [
                        {
                          content: active ? 'Disable' : 'Enable',
                          accessibilityLabel: active ? 'Disable carrier service' : 'Enable carrier service',
                          onAction: () => toggleCarrierService(!active),
                          disabled: isSubmitting
                        }
                      ] : []}
                    >
                      <BlockStack gap="300">
                        <InlineStack gap="300" align="space-between" blockAlign="center">
                          <InlineStack gap="300" align="start" blockAlign="center">
                            <Text variant="headingSm" fontWeight="bold" as="h3">
                              {name}
                            </Text>
                            {isTargetService && (
                              <Badge tone="info">TMR App</Badge>
                            )}
                            {renderStatusBadge(active)}
                          </InlineStack>
                        </InlineStack>

                        <BlockStack gap="300">
                          <InlineStack gap="400" wrap={false}>
                            <Box minWidth="80px">
                              <Text as="span" variant="bodyMd" fontWeight="semibold" tone="subdued">ID</Text>
                            </Box>
                            <Text as="span" variant="bodyMd">
                              <code style={{
                                backgroundColor: 'var(--p-color-bg-surface-secondary)',
                                padding: '4px 8px',
                                borderRadius: '6px',
                                fontFamily: 'monospace',
                                fontSize: '0.875em'
                              }}>
                                {parsedId}
                              </code>
                            </Text>
                          </InlineStack>

                          <InlineStack gap="400" wrap={false}>
                            <Box minWidth="80px">
                              <Text as="span" variant="bodyMd" fontWeight="semibold" tone="subdued">Service</Text>
                            </Box>
                            <InlineStack gap="200" blockAlign="center">
                              <Text as="span" variant="bodyMd">{formattedName || name}</Text>
                              <Badge tone={supportsServiceDiscovery ? "success" : "warning"} size="small">
                                {supportsServiceDiscovery ? "Discovery Enabled" : "Discovery Disabled"}
                              </Badge>
                            </InlineStack>
                          </InlineStack>

                          <InlineStack gap="400" wrap={false} blockAlign="start">
                            <Box minWidth="80px">
                              <Text as="span" variant="bodyMd" fontWeight="semibold" tone="subdued">Callback</Text>
                            </Box>
                            <BlockStack gap="200">
                              <Box maxWidth="400px">
                                <Text as="span" variant="bodyMd" tone={isTargetService && !callbackUrlMatch ? "critical" : undefined}>
                                  <code style={{
                                    backgroundColor: isTargetService && !callbackUrlMatch ? 'var(--p-color-bg-critical-subdued)' : 'var(--p-color-bg-surface-secondary)',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontFamily: 'monospace',
                                    fontSize: '0.875em',
                                    wordBreak: 'break-all',
                                    display: 'block'
                                  }}>
                                    {callbackUrl.length > 60 ? `${callbackUrl.substring(0, 60)}...` : callbackUrl}
                                  </code>
                                </Text>
                              </Box>
                              {isTargetService && !callbackUrlMatch && (
                                <InlineStack gap="200" blockAlign="center" align="start">
                                  <Text as="span" variant="bodySm" tone="critical">
                                    <Icon source={CollectionFeaturedIcon} />
                                  </Text>
                                  <Text as="span" variant="bodySm" tone="critical" alignment="start">
                                    URL mismatch - click "Fix URL" to update
                                  </Text>
                                </InlineStack>
                              )}
                            </BlockStack>
                          </InlineStack>
                        </BlockStack>
                      </BlockStack>
                    </ResourceItem>
                  );
                }}
              />
            ) : (
              <EmptyState
                heading="No carrier services found"
                image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
              >
                <p>
                  No carrier services are currently configured.
                  {!hasCarrierService && " Click the button above to create one."}
                </p>
              </EmptyState>
            )}
          </BlockStack>
        </Card>

      </BlockStack>
    </Page>
  );
}
