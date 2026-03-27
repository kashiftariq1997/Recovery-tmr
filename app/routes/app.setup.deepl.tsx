import type { LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useSubmit, useNavigation } from "@remix-run/react";
import { Card, Layout, Page, BlockStack, InlineStack, Button, Text, Divider, Banner } from '@shopify/polaris';
import { authenticate } from "../shopify.server";
import { getShopSettings } from "../utils.server";
import { settingsActions } from "../utils/shop-setings.server";
import type { ShopSettings } from "../types/Utils";
import deeplService from "../services/deepl.server";
import { ShopSettingsCard, type CustomField } from "../components/ShopSettingsCard";
import { useActionToast } from "../hooks/useActionToast";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await getShopSettings(session.shop);

  let usageInfo = null;
  if (settings?.deepl?.apiKey) {
    try {
      deeplService.initialize(settings.deepl.apiKey);
      if (deeplService.isInitialized()) {
        usageInfo = await deeplService.getUsage();
      }
    } catch (error) {
      console.warn("Failed to get DeepL usage info:", error);
    }
  }

  return {
    settings,
    isConfigured: Boolean(settings?.deepl?.apiKey),
    usageInfo,
  };
};

const actionHandlers: ActionProcessor = {
  save: async ({ admin, session, input }) => {
    try {
      const {
        "deepl.enabled": enabled,
        "deepl.apiKey": apiKey,
        "deepl.formalityPreference": formalityPreference,
        "deepl.preserveFormatting": preserveFormatting,
      } = input as Record<string, string>;

      const isEnabled = enabled === "true";

      // Validate API key if enabled
      if (isEnabled && apiKey) {
        try {
          deeplService.initialize(apiKey);
          if (!deeplService.isInitialized()) {
            throw new Error("Failed to initialize DeepL service");
          }

          // Test the connection
          const testResult = await deeplService.testConnection();
          if (!testResult.success) {
            throw new Error(testResult.message);
          }
        } catch (error) {
          return createErrorResponse("Invalid DeepL API key. Please check your API key and try again.");
        }
      }

      const deeplSettings: ShopSettings['deepl'] = {
        apiKey: isEnabled ? apiKey : null,
        enabled: isEnabled,
        formalityPreference: (formalityPreference as 'default' | 'more' | 'less') || 'default',
        preserveFormatting: preserveFormatting === "true",
      };

      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: 'deepl',
          sectionData: deeplSettings
        }
      });

      if (result.success) {
        return createSuccessResponse(result.data, "DeepL settings saved successfully!");
      } else {
        return createErrorResponse(result.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Error saving DeepL settings:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An error occurred while saving settings");
    }
  },

  test: async ({ session }) => {
    try {
      const settings = await getShopSettings(session.shop);
      const apiKey = settings?.deepl?.apiKey;

      if (!apiKey) {
        return createErrorResponse("Please save your API key first before testing the connection.");
      }

      deeplService.initialize(apiKey);
      const testResult = await deeplService.testConnection();

      if (testResult.success) {
        return createSuccessResponse(null, testResult.message);
      } else {
        return createErrorResponse(testResult.message);
      }
    } catch (error) {
      console.error("Error testing DeepL connection:", error);
      return createErrorResponse("DeepL connection test failed. Please check your API key.");
    }
  }
};

export const action = createAction(actionHandlers, {
  source: "deepl-setup"
});

export default function DeepLSetupPage() {
  const { settings, isConfigured, usageInfo } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  // Use action toast for success/error messages
  useActionToast(actionData);

  const deeplSettings = settings?.deepl || {};

  // Create initial settings state that matches ShopSettings structure
  const initialSettings: ShopSettings = {
    ...settings,
    deepl: {
      enabled: deeplSettings.enabled || false,
      apiKey: deeplSettings.apiKey || "",
      formalityPreference: deeplSettings.formalityPreference || 'default',
      preserveFormatting: deeplSettings.preserveFormatting || true,
    }
  };

  // Main settings fields
  const mainSettingsFields: CustomField[] = [
    {
      key: "deepl.enabled",
      label: "Enable DeepL Translation",
      type: "checkbox" as const,
      helpText: "Enable or disable the DeepL translation integration for your store",
    },
    {
      key: "deepl.apiKey",
      label: "DeepL API Key",
      type: "password" as const,
      helpText: "Your DeepL API key (starts with UUID format or 'xxx-xxx-xxx:fx')",
      placeholder: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx:fx",
      requiredIndicator: true,
    },
  ];

  // Advanced settings fields
  const advancedSettingsFields: CustomField[] = [
    {
      key: "deepl.formalityPreference",
      label: "Formality Preference",
      type: "select" as const,
      helpText: "Choose the formality level for translations (when supported by target language)",
      options: [
        { label: "Default", value: "default" },
        { label: "More formal", value: "more" },
        { label: "Less formal", value: "less" },
      ],
    },
    {
      key: "deepl.preserveFormatting",
      label: "Preserve Formatting",
      type: "checkbox" as const,
      helpText: "Preserve the original formatting in translations (recommended for HTML content)",
    },
  ];

  const handleSave = async (formSettings: ShopSettings) => {
    // Extract and submit DeepL settings with proper field names
    const deeplData = formSettings.deepl || {};

    const submitData = {
      action: 'save',
      'deepl.enabled': String(Boolean(deeplData.enabled)),
      'deepl.apiKey': String(deeplData.apiKey || ''),
      'deepl.formalityPreference': String(deeplData.formalityPreference || 'default'),
      'deepl.preserveFormatting': String(Boolean(deeplData.preserveFormatting)),
    };

    submit(submitData, { method: 'POST' });
  };

  const handleTestConnection = () => {
    submit({ action: 'test' }, { method: 'POST' });
  };

  return (
    <Page
      backAction={{ content: "Setup", url: "/app/setup" }}
      title="DeepL Translation Setup"
      subtitle="Configure your DeepL integration for high-quality AI-powered translations"
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingSm">
                  Connection Status
                </Text>
                <InlineStack gap="200" align="space-between">
                  <Text as="p" variant="bodyMd">
                    {isConfigured ? "DeepL is configured" : "DeepL is not configured"}
                  </Text>
                  {isConfigured && (
                    <Button
                      variant="secondary"
                      loading={isSubmitting && navigation.formData?.get("action") === "test"}
                      disabled={isSubmitting}
                      onClick={handleTestConnection}
                    >
                      Test Connection
                    </Button>
                  )}
                </InlineStack>

                {isConfigured && usageInfo && (
                  <Banner tone="info">
                    <Text as="p">
                      Usage: {usageInfo.character.count.toLocaleString()} / {usageInfo.character.limit ? usageInfo.character.limit.toLocaleString() : 'unlimited'} characters
                    </Text>
                  </Banner>
                )}
              </BlockStack>
            </Card>

            <Divider />

            <ShopSettingsCard
              title="Main Settings"
              customFields={mainSettingsFields}
              initialSettings={initialSettings}
              isLoading={isSubmitting && navigation.formData?.get("action") === "save"}
              mandatorySettings={["deepl.apiKey"]}
              onSave={handleSave}
            />

            <ShopSettingsCard
              title="Advanced Settings"
              customFields={advancedSettingsFields}
              initialSettings={initialSettings}
              isLoading={isSubmitting && navigation.formData?.get("action") === "save"}
              onSave={handleSave}
            />

            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingSm">
                  Getting Your DeepL API Key
                </Text>
                <Text as="p" variant="bodyMd">
                  To get your DeepL API key:
                </Text>
                <ol>
                  <li>Sign up for a DeepL account at <strong>deepl.com</strong></li>
                  <li>Choose between DeepL API Free (500,000 characters/month) or DeepL API Pro</li>
                  <li>Go to your DeepL account settings</li>
                  <li>Navigate to the "API" section</li>
                  <li>Copy your authentication key</li>
                  <li>The key format is either UUID (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx:fx) or similar</li>
                </ol>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingSm">
                  DeepL Translation Features
                </Text>
                <Text as="p" variant="bodyMd">
                  DeepL offers high-quality AI-powered translations with the following features:
                </Text>
                <ul>
                  <li><strong>High Quality:</strong> DeepL is known for producing more natural translations</li>
                  <li><strong>Multiple Languages:</strong> Supports 30+ languages including European, Asian, and more</li>
                  <li><strong>Formality Control:</strong> Choose between formal and informal translations</li>
                  <li><strong>HTML Support:</strong> Preserves formatting in HTML content</li>
                  <li><strong>Fast Processing:</strong> Quick translation responses</li>
                  <li><strong>Usage Tracking:</strong> Monitor your API usage and limits</li>
                </ul>
                <Text as="p" variant="bodyMd" tone="subdued">
                  Note: DeepL API Free provides 500,000 characters per month. For higher volumes, consider upgrading to DeepL API Pro.
                </Text>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
