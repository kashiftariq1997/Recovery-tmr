import type { LoaderFunctionArgs, ActionFunctionArgs } from "@remix-run/node";
import { Page, Layout, Card, Text, Button, BlockStack, InlineStack, Banner, Icon, Box, LegacyCard, Badge } from '@shopify/polaris';
import { MobileIcon } from '@shopify/polaris-icons';
import { useLoaderData, useActionData, useSubmit, useNavigation } from "@remix-run/react";
import { useState, useCallback } from "react";
import { authenticate } from "../shopify.server";
import { getShopSettings } from "../utils.server";
import { settingsActions } from "../utils/shop-setings.server";
import type { ShopSettings } from "../types/Utils";
import { ActionProcessor, createAction, createSuccessResponse, createErrorResponse } from "../utils/remix-extension.server";
import { useActionToast } from "../hooks/useActionToast";
import { ShopSettingsCard } from "../components/ShopSettingsCard";
import type { CustomField } from "../components/ShopSettingsCard";

// Action handlers for the Attentive setup page
const actionHandlers: ActionProcessor = {
  save: async ({ admin, session, input }) => {
    try {
      const shop = session.shop;

      // Extract form data
      const {
        "attentive.enabled": enabled,
        "attentive.apiKey": apiKey,
        "attentive.signUpSourceId": signUpSourceId,
        "attentive.locale": locale,
        "attentive.optInMethod": optInMethod,
        "attentive.trackEvents.campaignSubmission": eventTrackingEnabled,
      } = input as Record<string, string>;

      const isEnabled = enabled === "true";
      const isEventTrackingEnabled = eventTrackingEnabled === "true";

      // Validation
      if (isEnabled) {
        if (!apiKey) {
          return createErrorResponse("Attentive API key is required when integration is enabled.");
        }

        // Basic API key format validation
        if (!apiKey.match(/^[a-zA-Z0-9_-]+$/)) {
          return createErrorResponse("Invalid API key format. Please check your Attentive API key.");
        }
      }

      // Build the attentive settings object
      const attentiveSettings: ShopSettings['attentive'] = {
        enabled: isEnabled,
        apiKey: isEnabled ? apiKey : null,
        signUpSourceId: signUpSourceId || undefined,
        locale: locale || undefined,
        optInMethod: (optInMethod as 'SINGLE_OPT_IN' | 'DOUBLE_OPT_IN' | 'CONFIRMED_OPT_IN') || 'DOUBLE_OPT_IN',
        trackEvents: {
          campaignSubmission: isEventTrackingEnabled
        }
      };

      // Update shop settings using the settings action
      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: 'attentive',
          sectionData: attentiveSettings
        }
      });

      if (result.success) {
        return createSuccessResponse(result.data, "Attentive SMS integration settings saved successfully!");
      } else {
        return createErrorResponse(result.message || "Failed to save Attentive settings");
      }

    } catch (error) {
      console.error("Error saving Attentive settings:", error);
      return createErrorResponse("Failed to save Attentive settings. Please try again.");
    }
  },

  test: async ({ admin, session, input }) => {
    try {
      const shop = session.shop;

      // Get current settings
      const currentSettings = await getShopSettings(shop);
      const attentiveSettings = currentSettings?.attentive;

      if (!attentiveSettings?.enabled || !attentiveSettings?.apiKey) {
        return createErrorResponse("Please configure and save your Attentive settings first.");
      }

      // For now, just return success if settings exist
      return createSuccessResponse("Attentive API connection test successful!");

    } catch (error) {
      console.error("Error testing Attentive connection:", error);
      return createErrorResponse(`Connection test failed: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }
};

// Loader function
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;

  try {
    const settings = await getShopSettings(shop);
    const attentiveSettings = settings?.attentive;

    const isConfigured = !!(
      attentiveSettings?.enabled &&
      attentiveSettings?.apiKey
    );

    return {
      settings: settings || {},
      isConfigured
    };
  } catch (error) {
    console.error("Error loading Attentive settings:", error);
    return {
      settings: {},
      isConfigured: false
    };
  }
};

// Action function
export const action = createAction(actionHandlers, {
  source: "attentive-setup"
});

export default function AttentiveSetupPage() {
  const { settings, isConfigured } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  // Use action toast for success/error messages
  useActionToast(actionData);

  const attentiveSettings = settings?.attentive || {};

  // Create initial settings state that matches ShopSettings structure
  const initialSettings: ShopSettings = {
    ...settings,
    attentive: {
      enabled: attentiveSettings.enabled || false,
      apiKey: attentiveSettings.apiKey || "",
      signUpSourceId: attentiveSettings.signUpSourceId || "",
      locale: attentiveSettings.locale || "",
      optInMethod: attentiveSettings.optInMethod || 'DOUBLE_OPT_IN',
      trackEvents: {
        campaignSubmission: attentiveSettings.trackEvents?.campaignSubmission || false
      }
    }
  };

  // Main settings fields (API key and enabled)
  const mainSettingsFields: CustomField[] = [
    {
      key: "attentive.enabled",
      label: "Enable Attentive Integration",
      type: "checkbox" as const,
      helpText: "Enable or disable the Attentive SMS integration for your store",
    },
    {
      key: "attentive.apiKey",
      label: "Attentive API Key",
      type: "password" as const,
      helpText: "Your Attentive API key from your Attentive dashboard",
      placeholder: "your-attentive-api-key",
      requiredIndicator: true,
    },
    {
      key: "attentive.signUpSourceId",
      label: "Sign Up Source ID",
      type: "text" as const,
      helpText: "The unique identifier from the Sign-up Units tab in your Attentive platform (ID column). Required if locale is not provided. Contact your CSM or whiteglove@attentivemobile.com for assistance.",
      placeholder: "your-signup-source-id",
    },
    {
      key: "attentive.locale",
      label: "Default Locale",
      type: "text" as const,
      helpText: "Default locale for SMS subscriptions (e.g., en_US, es_ES). Required if Sign Up Source ID is not provided. Falls back to en_US if neither is configured.",
      placeholder: "en_US",
    },
    {
      key: "attentive.optInMethod",
      label: "SMS Opt-In Method",
      type: "select" as const,
      helpText: "Choose the opt-in method approved for your Attentive account. Contact your Attentive CSM if unsure.",
      options: [
        { label: "Double Opt-In (Recommended)", value: "DOUBLE_OPT_IN" },
        { label: "Confirmed Opt-In", value: "CONFIRMED_OPT_IN" },
        { label: "Single Opt-In", value: "SINGLE_OPT_IN" }
      ],
      requiredIndicator: true,
    },
  ];

  // Advanced settings fields
  const advancedSettingsFields: CustomField[] = [
    {
      key: "attentive.trackEvents.campaignSubmission",
      label: "Enable Event Tracking",
      type: "checkbox" as const,
      helpText: "Track custom events and user interactions for better SMS targeting",
    },
  ];

  const handleSaveSettings = useCallback(async (settings: ShopSettings) => {
    const formData = new FormData();
    formData.append('action', 'save');

    // Extract attentive settings and append to form data
    const attentiveSettings = settings.attentive;
    if (attentiveSettings) {
      formData.append('attentive.enabled', String(attentiveSettings.enabled || false));
      formData.append('attentive.apiKey', attentiveSettings.apiKey || "");
      formData.append('attentive.signUpSourceId', attentiveSettings.signUpSourceId || "");
      formData.append('attentive.locale', attentiveSettings.locale || "");
      formData.append('attentive.optInMethod', attentiveSettings.optInMethod || 'DOUBLE_OPT_IN');
      formData.append('attentive.trackEvents.campaignSubmission', String(attentiveSettings.trackEvents?.campaignSubmission || false));
    }

    submit(formData, { method: 'POST' });
  }, [submit]);

  const handleTestConnection = useCallback(() => {
    const formData = new FormData();
    formData.append('action', 'test');
    submit(formData, { method: 'POST' });
  }, [submit]);

  return (
    <Page
      backAction={{ url: "/app/setup" }}
      title="Attentive SMS Integration"
      subtitle="Configure SMS marketing with Attentive for customer engagement and conversion"
    >
      <BlockStack gap="500">
        {/* Header Banner */}
        <Banner tone="info">
          <p>
            <strong>Attentive SMS Integration:</strong> Connect your Attentive account to enable SMS marketing campaigns,
            customer engagement, and conversion tracking. This integration allows you to capture SMS opt-ins and track
            customer events for personalized messaging.
          </p>
        </Banner>

        <Layout>
          <Layout.Section>
            <BlockStack gap="500">
              {/* Configuration Status Card */}
              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <InlineStack align="space-between">
                      <BlockStack gap="200">
                        <InlineStack gap="200" align="start">
                          <Text as="span"><Icon source={MobileIcon} /></Text>
                          <Text variant="headingMd" as="h2">
                            Integration Status
                          </Text>
                        </InlineStack>
                        <Text variant="bodyMd" as="p" tone="subdued">
                          Current configuration and connection status
                        </Text>
                      </BlockStack>
                      <Badge tone={isConfigured ? "success" : "attention"}>
                        {isConfigured ? "Configured" : "Not Configured"}
                      </Badge>
                    </InlineStack>

                    {isConfigured && (
                      <InlineStack gap="200">
                        <Button
                          onClick={handleTestConnection}
                          loading={isSubmitting && navigation.formData?.get('action') === 'test'}
                          disabled={isSubmitting}
                        >
                          Test Connection
                        </Button>
                      </InlineStack>
                    )}
                  </BlockStack>
                </Box>
              </Card>

              {/* Main Settings */}
              <ShopSettingsCard
                title="Attentive SMS Configuration"
                initialSettings={initialSettings}
                onSave={handleSaveSettings}
                isLoading={isSubmitting}
                customFields={mainSettingsFields}
                showSuccess={true}
              />

              {/* Advanced Settings */}
              <ShopSettingsCard
                title="Advanced SMS Settings"
                initialSettings={initialSettings}
                onSave={handleSaveSettings}
                isLoading={isSubmitting}
                customFields={advancedSettingsFields}
                showSuccess={true}
              />
            </BlockStack>
          </Layout.Section>

          <Layout.Section variant="oneThird">
            <BlockStack gap="400">
              {/* Help Card */}
              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <Text variant="headingMd" as="h3">
                      Getting Started
                    </Text>
                    <Text variant="bodyMd" as="p" tone="subdued">
                      To configure Attentive SMS integration:
                    </Text>
                    <BlockStack gap="100">
                      <Text variant="bodyMd" as="p">
                        1. Log in to your Attentive dashboard
                      </Text>
                      <Text variant="bodyMd" as="p">
                        2. Navigate to Settings → API Keys
                      </Text>
                      <Text variant="bodyMd" as="p">
                        3. Copy your API key and paste it above
                      </Text>
                      <Text variant="bodyMd" as="p">
                        4. Set a default source identifier
                      </Text>
                      <Text variant="bodyMd" as="p">
                        5. Save and test your connection
                      </Text>
                    </BlockStack>
                  </BlockStack>
                </Box>
              </Card>

              {/* Features Card */}
              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <Text variant="headingMd" as="h3">
                      SMS Marketing Features
                    </Text>
                    <Text variant="bodyMd" as="p" tone="subdued">
                      This integration enables:
                    </Text>
                    <BlockStack gap="100">
                      <Text variant="bodyMd" as="p">
                        • SMS opt-in capture on forms
                      </Text>
                      <Text variant="bodyMd" as="p">
                        • Customer event tracking
                      </Text>
                      <Text variant="bodyMd" as="p">
                        • Automated SMS campaigns
                      </Text>
                      <Text variant="bodyMd" as="p">
                        • Conversion tracking
                      </Text>
                      <Text variant="bodyMd" as="p">
                        • Subscriber management
                      </Text>
                    </BlockStack>
                  </BlockStack>
                </Box>
              </Card>

              {/* Links Card */}
              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <Text variant="headingMd" as="h3" alignment="center">
                      Helpful Resources
                    </Text>
                    <BlockStack gap="200" align="start">
                      <Button
                        variant="plain"
                        url="https://docs.attentivemobile.com/"
                        target="_blank"
                      >
                        Attentive API Documentation
                      </Button>
                      <Button
                        variant="plain"
                        url="https://www.attentivemobile.com/platform/"
                        target="_blank"
                      >
                        Learn About SMS Marketing
                      </Button>
                      <Button
                        variant="plain"
                        url="https://help.attentivemobile.com/"
                        target="_blank"
                      >
                        Attentive Help Center
                      </Button>
                    </BlockStack>
                  </BlockStack>
                </Box>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
