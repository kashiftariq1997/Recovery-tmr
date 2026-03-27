import type { LoaderFunctionArgs } from "@remix-run/node";
import { GraphQL } from "../utils.server";
import { redirect } from '@remix-run/node';
import { Layout, Page, Text, BlockStack, InlineStack, Banner, Badge, Card, Button, Divider } from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "@remix-run/react";
import { renderShopifyId } from "../utils";
import { GID, ShopSettings } from "../types/Utils";
import { GET_CARRIER_SERVICE, CREATE_CARRIER_SERVICE, DELETE_CARRIER_SERVICE, UPDATE_CARRIER_SERVICE, UPDATE_DELIVERY_PROFILE, GET_DELIVERY_PROFILES } from "../graphql/admin";
import { DeliveryLocationGroupZoneInput, DeliveryMethodDefinitionInput, DeliveryProfileLocationGroupInput } from "../types/codegen/admin/admin.types";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { CreateCarrierServiceMutation, CreateCarrierServiceMutationVariables, DeleteCarrierServiceMutationVariables, DeleteCarrierServiceMutation, GetCarrierServiceQuery, GetCarrierServiceQueryVariables, UpdateCarrierServiceMutation, UpdateCarrierServiceMutationVariables, GetDeliveryProfilesQuery, GetDeliveryProfilesQueryVariables, UpdateDeliveryProfileMutation, UpdateDeliveryProfileMutationVariables } from "../types/codegen/admin/admin.generated";
import { useEffect } from "react";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const callbackUrl = `${process.env.SHOPIFY_APP_URL}/carrier-service`;
  const carrierServiceName = `TMR App - ${process.env.NODE_ENV != 'production' ? 'Development' : 'Production'}`;

  if (!params.id) return redirect('/app/setup/carrier-service');

  try {
    const carrierServicesResponse = await GraphQL.execute<GetCarrierServiceQuery, GetCarrierServiceQueryVariables>(admin, GET_CARRIER_SERVICE, {
      variables: {
        id: renderShopifyId(params.id!, GID.DELIVERYCARRIERSERVICE).gid!
      }
    });

    if (!carrierServicesResponse) {
      throw new Error("Failed to fetch carrier service");
    }

    const responseWithErrors = carrierServicesResponse as any;
    if (responseWithErrors?.errors) {
      return {
        error: responseWithErrors.errors[0].message,
        carrierService: null,
        env: {
          callbackUrl,
          carrierServiceName
        }
      };
    }

    const shopSettings = (session as any).settings as ShopSettings || {};
    const carrierSettings = shopSettings.carrier_service || {
      defaultCallbackUrl: callbackUrl,
      serviceNamePrefix: "TMR App",
      autoApplyToProfiles: false,
      customParameters: {}
    };

    return {
      carrierService: carrierServicesResponse?.carrierService,
      env: {
        callbackUrl,
        carrierServiceName
      },
      settings: carrierSettings
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Unknown error occurred",
      carrierService: null,
      env: {
        callbackUrl,
        carrierServiceName
      },
      settings: null
    };
  }
};

const actionHandlers: ActionProcessor = {
  force_recreate_carrier: async ({ admin, input, session }) => {
    const callbackUrl = `${process.env.SHOPIFY_APP_URL}/carrier-service`;
    const carrierServiceName = `TMR App - ${process.env.NODE_ENV != 'production' ? 'Development' : 'Production'}`;

    try {
      const carrierServiceCreateResponse = await GraphQL.execute<CreateCarrierServiceMutation, CreateCarrierServiceMutationVariables>(admin, CREATE_CARRIER_SERVICE, {
        variables: {
          input: {
            active: true,
            callbackUrl,
            name: carrierServiceName,
            supportsServiceDiscovery: true
          }
        }
      }).catch((error: Error) => {
        throw error;
      });

      if (carrierServiceCreateResponse?.carrierServiceCreate?.userErrors?.length && carrierServiceCreateResponse?.carrierServiceCreate?.userErrors?.length > 0) {
        const userErrors = carrierServiceCreateResponse.carrierServiceCreate.userErrors;
        return createErrorResponse(userErrors[0].message);
      }

      return createSuccessResponse(
        carrierServiceCreateResponse?.carrierServiceCreate?.carrierService,
        "Carrier service recreated successfully"
      );
    } catch (error: unknown) {
      return createErrorResponse(error instanceof Error ? error.message : "Unknown error occurred");
    }
  },

  update_carrier: async ({ admin, input }) => {
    const callbackUrl = `${process.env.SHOPIFY_APP_URL}/carrier-service`;
    const carrierServiceName = `TMR App - ${process.env.NODE_ENV != 'production' ? 'Development' : 'Production'}`;

    try {
      const carrierServiceUpdateResponse = await GraphQL.execute<UpdateCarrierServiceMutation, UpdateCarrierServiceMutationVariables>(admin, UPDATE_CARRIER_SERVICE, {
        variables: {
          input: {
            id: input.id,
            active: input.active,
            callbackUrl,
            name: carrierServiceName,
            supportsServiceDiscovery: true
          }
        }
      }).catch((error: Error) => {
        throw error;
      });

      if (carrierServiceUpdateResponse?.carrierServiceUpdate?.userErrors?.length && carrierServiceUpdateResponse?.carrierServiceUpdate?.userErrors?.length > 0) {
        const userErrors = carrierServiceUpdateResponse.carrierServiceUpdate.userErrors;
        return createErrorResponse(userErrors[0].message);
      }

      const actionDescription = input.active !== undefined ?
        (input.active ? "activated" : "deactivated") :
        "updated";

      return createSuccessResponse(
        carrierServiceUpdateResponse?.carrierServiceUpdate?.carrierService,
        `Carrier service ${actionDescription} successfully`
      );
    } catch (error: unknown) {
      return createErrorResponse(error instanceof Error ? error.message : "Unknown error occurred");
    }
  },

  delete_carrier: async ({ admin, input }) => {
    try {
      const gid = renderShopifyId(input.id, GID.DELIVERYCARRIERSERVICE).gid!;

      const carrierServiceDeleteResponse = await GraphQL.execute<DeleteCarrierServiceMutation, DeleteCarrierServiceMutationVariables>(admin, DELETE_CARRIER_SERVICE, {
        variables: {
          id: gid
        }
      }).catch((error: Error) => {
        throw error;
      });

      if (carrierServiceDeleteResponse?.carrierServiceDelete?.userErrors?.length && carrierServiceDeleteResponse?.carrierServiceDelete?.userErrors?.length > 0) {
        const userErrors = carrierServiceDeleteResponse.carrierServiceDelete.userErrors;
        return createErrorResponse(userErrors[0].message);
      }

      return createSuccessResponse(
        carrierServiceDeleteResponse?.carrierServiceDelete,
        "Carrier service deleted successfully"
      );
    } catch (error: unknown) {
      return createErrorResponse(error instanceof Error ? error.message : "Unknown error occurred");
    }
  },

  apply_to_custom_profiles: async ({ admin, input }) => {
    try {
      const callbackUrl = `${process.env.SHOPIFY_APP_URL}/carrier-service`;
      const carrierServiceName = `TMR App - ${process.env.NODE_ENV != 'production' ? 'Development' : 'Production'}`;

      const shippingProfilesResponse = await GraphQL.execute<GetDeliveryProfilesQuery, GetDeliveryProfilesQueryVariables>(admin, GET_DELIVERY_PROFILES, {
        variables: {
          first: 10,
          firstLocationGroupZones: 10
        }
      }).catch((error: Error) => {
        throw error;
      });

      if (!shippingProfilesResponse) {
        throw new Error("Failed to fetch delivery profiles");
      }

      const responseWithErrors = shippingProfilesResponse as any;
      if (responseWithErrors?.errors) {
        return createErrorResponse(responseWithErrors.errors[0].message);
      }

      const customDeliveryProfiles = shippingProfilesResponse?.deliveryProfiles.edges.filter(
        (profile: any) => !profile.node.default
      );

      if (!customDeliveryProfiles?.length) {
        return createSuccessResponse(
          { appliedCount: 0 },
          "No custom delivery profiles found"
        );
      }

      const results = [];
      let successCount = 0;

      for (const profileEdge of customDeliveryProfiles) {
        const customDeliveryProfile = profileEdge.node;

        try {
          const updateResponse = await GraphQL.execute<UpdateDeliveryProfileMutation, UpdateDeliveryProfileMutationVariables>(admin, UPDATE_DELIVERY_PROFILE, {
            variables: {
              id: customDeliveryProfile.id,
              firstLocationGroupZones: 5,
              profile: {
                locationGroupsToUpdate: customDeliveryProfile.profileLocationGroups.map(
                  (locationGroup: any) => {
                    return {
                      id: locationGroup.locationGroup.id,
                      zonesToUpdate: locationGroup.locationGroupZones.edges.map(
                        (locationGroupZone: any) => {
                          return {
                            id: locationGroupZone.node.zone.id,
                            methodDefinitionsToCreate: {
                              active: true,
                              name: carrierServiceName,
                              participant: {
                                adaptToNewServices: true,
                                carrierServiceId: input.id,
                              }
                            } as DeliveryMethodDefinitionInput
                          }
                        }
                      ) as DeliveryLocationGroupZoneInput[]
                    }
                  }
                ) as DeliveryProfileLocationGroupInput[]
              }
            }
          }).catch((error: Error) => {
            throw error;
          });

          if (!updateResponse) {
            throw new Error(`Failed to update delivery profile ${customDeliveryProfile.name}`);
          }

          const updateResponseWithErrors = updateResponse as any;

          if (!updateResponseWithErrors.errors &&
            !updateResponseWithErrors?.deliveryProfileUpdate?.userErrors?.length) {
            successCount++;
          }

          results.push(updateResponse);
        } catch (error) {
          results.push({ error: error instanceof Error ? error.message : String(error) });
        }
      }

      return createSuccessResponse(
        { results, appliedCount: successCount },
        `Successfully applied carrier service to ${successCount} of ${customDeliveryProfiles.length} custom profiles`
      );
    } catch (error: unknown) {
      return createErrorResponse(error instanceof Error ? error.message : "Unknown error occurred");
    }
  },

  save_carrier_settings: async ({ admin, input, session }) => {
    try {
      const { settingsActions } = await import("../utils/shop-setings.server");

      const updatedSettings = {
        carrier_service: input.settings
      };

      const result = await settingsActions.updateSettings({
        admin,
        session,
        input: { settings: updatedSettings }
      });

      if (!result.success) {
        return result;
      }

      const updatedCarrierSettings = (result.data as ShopSettings)?.carrier_service || {};

      return createSuccessResponse(
        { settings: updatedCarrierSettings },
        "Carrier service settings saved successfully"
      );
    } catch (error: unknown) {
      return createErrorResponse(error instanceof Error ? error.message : "Unknown error occurred");
    }
  }
};

export const action = createAction(actionHandlers);

export default function CarrierServiceDetail() {
  const nav = useNavigation();
  const submit = useSubmit();

  const loaderData = useLoaderData<typeof loader>();
  const { carrierService, env } = loaderData;
  const settings = 'settings' in loaderData ? loaderData.settings : undefined;
  const error = 'error' in loaderData ? loaderData.error : undefined;
  const actionData = useActionData<typeof action>();

  const isLoading = nav.state === "loading";
  const isSubmitting = nav.state === "submitting";

  const hasCarrierService = !!carrierService;
  const carrierServiceId = carrierService?.id || '';
  const isCarrierServiceActive = carrierService?.active || false;
  const callbackUrlMatch = hasCarrierService && carrierService.callbackUrl === env.callbackUrl;

  const content = {
    pageTitle: "Carrier Service Details",
    pageSubtitle: "Manage carrier service configuration and settings",
    backAction: "Carrier Service",
    loadingState: "Loading carrier service details...",
    carrierService: {
      active: {
        title: "Carrier Service Active",
        content: "This carrier service is currently active and properly configured.",
        tone: "success"
      },
      inactive: {
        title: "Carrier Service Inactive",
        content: "This carrier service is currently inactive. Activate it to enable shipping rates.",
        tone: "critical"
      },
      urlMismatch: {
        title: "Callback URL Mismatch",
        content: "The callback URL does not match the expected URL. Consider updating the carrier service.",
        tone: "warning"
      },
      notFound: {
        title: "Carrier Service Not Found",
        content: "The requested carrier service could not be found or loaded. Please check the ID and try again.",
        tone: "critical"
      }
    },
    buttons: {
      forceRecreate: "Force Recreate",
      applyToProfiles: "Apply to Custom Profiles",
      activate: "Activate",
      deactivate: "Deactivate",
      delete: "Delete",
      toggleAutoApply: (isEnabled: boolean) => isEnabled ? 'Disable Auto-Apply' : 'Enable Auto-Apply'
    },
    sections: {
      settings: {
        title: "Carrier Service Settings",
        callbackUrl: "Default Callback URL",
        servicePrefix: "Service Name Prefix",
        autoApply: {
          title: "Auto-Apply to Profiles",
          description: "When enabled, new carrier services will automatically be applied to all shipping profiles."
        }
      }
    }
  };

  const forceRecreateCarrierService = () => {
    if (!hasCarrierService) return;
    submit({
      action: 'force_recreate_carrier',
      id: carrierServiceId
    }, { replace: true, method: "POST", encType: "application/json" });
  };

  const updateCarrierService = () => {
    if (!hasCarrierService || !carrierServiceId) return;
    submit({
      action: 'update_carrier',
      id: carrierServiceId,
      active: !isCarrierServiceActive
    }, { replace: true, method: "POST", encType: "application/json" });
  };

  const deleteCarrierService = () => {
    if (!hasCarrierService || !carrierServiceId) return;
    submit({
      action: 'delete_carrier',
      id: carrierServiceId
    }, { replace: true, method: "POST", encType: "application/json" });
  };

  const applyToCustomProfiles = () => {
    if (!hasCarrierService || !carrierServiceId) return;
    submit({
      action: 'apply_to_custom_profiles',
      id: carrierServiceId
    }, { replace: true, method: "POST", encType: "application/json" });
  };

  const toggleAutoApplyToProfiles = () => {
    submit({
      action: 'save_carrier_settings',
      settings: {
        autoApplyToProfiles: !(settings?.autoApplyToProfiles || false)
      }
    }, { replace: true, method: "POST", encType: "application/json" });
  };

  const getBannerInfo = () => {
    if (error) {
      return {
        title: "Error Occurred",
        description: error || "An error occurred. Please try again.",
        tone: "critical"
      };
    }

    if (!hasCarrierService) {
      return {
        title: content.carrierService.notFound.title,
        description: content.carrierService.notFound.content,
        tone: content.carrierService.notFound.tone
      };
    }

    if (!isCarrierServiceActive) {
      return {
        title: content.carrierService.inactive.title,
        description: content.carrierService.inactive.content,
        action: {
          onAction: updateCarrierService,
          content: content.buttons.activate,
          disabled: isSubmitting,
          loading: isSubmitting
        },
        tone: content.carrierService.inactive.tone
      };
    } else if (!callbackUrlMatch) {
      return {
        title: content.carrierService.urlMismatch.title,
        description: content.carrierService.urlMismatch.content,
        action: {
          onAction: forceRecreateCarrierService,
          content: "Update callback URL",
          disabled: isSubmitting || !carrierServiceId,
          loading: isSubmitting
        },
        tone: content.carrierService.urlMismatch.tone
      };
    } else {
      return {
        title: content.carrierService.active.title,
        description: content.carrierService.active.content,
        action: {
          onAction: updateCarrierService,
          content: content.buttons.deactivate,
          disabled: isSubmitting || !carrierServiceId,
          loading: isSubmitting
        },
        tone: content.carrierService.active.tone
      };
    }
  };

  useActionToast(actionData);
  useLoaderToast(
    { error },
    'error',
    {
      errorMessage: error || "Failed to load carrier service data. Please refresh the page."
    }
  );

  // App Bridge loading with proper timing and cleanup
  useAppBridgeLoading(isLoading);

  if (!hasCarrierService) {
    return (
      <Page backAction={{ content: content.backAction, url: '/app/setup/carrier-service' }}>
        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <Text as="h2" variant="headingMd">
                Carrier Service Configuration
              </Text>
              <Divider />
              <Banner
                title={content.carrierService.notFound.title}
                tone={content.carrierService.notFound.tone as any}
              >
                <p>{content.carrierService.notFound.content}</p>
              </Banner>
            </BlockStack>
          </Card>
        </Layout.Section>
      </Page>
    );
  }

  const bannerInfo = getBannerInfo();

  return (
    <Page
      backAction={{ content: content.backAction, url: '/app/setup/carrier-service' }}
      title={carrierService?.name || content.pageTitle}
      subtitle={carrierService?.formattedName || content.pageSubtitle}
      titleMetadata={carrierServiceId && <Badge tone="info">{"ID: " + carrierServiceId}</Badge>}
      primaryAction={{
        content: content.buttons.forceRecreate,
        disabled: isLoading,
        onAction: forceRecreateCarrierService,
        destructive: true
      }}
      secondaryActions={[
        {
          content: content.buttons.applyToProfiles,
          disabled: isLoading || !hasCarrierService || !isCarrierServiceActive,
          onAction: applyToCustomProfiles
        },
        {
          content: isCarrierServiceActive ? content.buttons.deactivate : content.buttons.activate,
          destructive: isCarrierServiceActive,
          disabled: isLoading || !hasCarrierService,
          onAction: updateCarrierService
        },
        {
          content: content.buttons.delete,
          destructive: true,
          disabled: isLoading,
          onAction: deleteCarrierService
        }
      ]}
    >
      <Layout.Section>
        <BlockStack gap="800">
          <Card>
            <BlockStack gap="400">
              <InlineStack align="space-between" blockAlign="center">
                <Text as="h2" variant="headingMd">
                  Carrier Service Configuration
                </Text>
                {hasCarrierService && (
                  <InlineStack gap="300" align="start" blockAlign="start">
                    <Badge tone={isCarrierServiceActive ? 'success' : 'critical'}>
                      {isCarrierServiceActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </InlineStack>
                )}
              </InlineStack>

              <Divider />

              <Banner
                title={bannerInfo.title}
                action={bannerInfo.action}
                tone={bannerInfo.tone as any}
              >
                <p>{bannerInfo.description}</p>
              </Banner>
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="400">
              <Text as="h2" variant="headingMd">{content.sections.settings.title}</Text>
              <Divider />
              <BlockStack gap="400">
                <div>
                  <Text as="p" fontWeight="bold">{content.sections.settings.callbackUrl}</Text>
                  <Text as="p" variant="bodyMd" tone="subdued">{settings?.defaultCallbackUrl || env.callbackUrl}</Text>
                </div>

                <div>
                  <Text as="p" fontWeight="bold">{content.sections.settings.servicePrefix}</Text>
                  <Text as="p" variant="bodyMd" tone="subdued">{settings?.serviceNamePrefix || "TMR App"}</Text>
                </div>

                <div>
                  <BlockStack gap="300">
                    <Text as="p" fontWeight="bold">{content.sections.settings.autoApply.title}</Text>
                    <Text as="p" variant="bodyMd" tone="subdued">
                      {content.sections.settings.autoApply.description}
                    </Text>
                    <Button
                      size="medium"
                      disabled={isLoading || !hasCarrierService}
                      onClick={toggleAutoApplyToProfiles}
                    >
                      {content.buttons.toggleAutoApply(settings?.autoApplyToProfiles || false)}
                    </Button>
                  </BlockStack>
                </div>
              </BlockStack>
            </BlockStack>
          </Card>
        </BlockStack>
      </Layout.Section>
    </Page>
  );
}
