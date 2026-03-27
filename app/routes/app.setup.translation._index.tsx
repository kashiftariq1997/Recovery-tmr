import type { LoaderFunctionArgs } from "@remix-run/node";
import React from "react";
import { useActionData, useLoaderData, useSubmit, useNavigation } from "@remix-run/react";
import { Card, Layout, Page, BlockStack, InlineStack, Button, Text, Divider, Banner, Badge, Box } from '@shopify/polaris';
import { authenticate } from "../shopify.server";
import { getShopSettings } from "../utils.server";
import { settingsActions } from "../utils/shop-setings.server";
import type { ShopSettings } from "../types/Utils";
import { TranslationProviderType, type TranslationProviderConfig } from "../types/Translation";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { ShopSettingsCard } from "../components/ShopSettingsCard";
import type { CustomField } from "../components/ShopSettingsCard";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { useCallback, useState, useEffect } from "react";
import { AzureTier } from "../types/AzureTier";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await getShopSettings(session.shop);

  // Import server-side manager in loader
  const { default: translationProviderManager } = await import("../services/translation-providers.server");

  const providerTypes = translationProviderManager.getAvailableProviderTypes();
  const availableProviders = providerTypes.map(type => ({
    type,
    info: translationProviderManager.getProviderInfo(type),
    capabilities: translationProviderManager.getProviderCapabilities(type),
  }));
  const currentProvider = settings?.translation?.provider;
  const isConfigured = !!(settings?.translation?.enabled && currentProvider && settings?.translation?.config);

  let usageInfo: { character: { count: number; limit: number | null } } | null = null;
  if (isConfigured && currentProvider) {
    try {
      const provider = translationProviderManager.getProvider(currentProvider as TranslationProviderType);
      if (provider && provider.getUsage) {
        usageInfo = await provider.getUsage();
      }
    } catch (error) {
      console.error("Error fetching usage info:", error);
    }
  }

  return {
    settings,
    availableProviders,
    currentProvider,
    isConfigured,
    usageInfo,
  };
};

const actionHandlers: ActionProcessor = {
  save: async ({ admin, session, input }) => {
    try {
      const {
        "translation.enabled": enabled,
        "translation.provider": provider,
        "translation.config.apiKey": apiKey,
        "translation.config.subscriptionKey": subscriptionKey,
        "translation.config.subscriptionKeySecondary": subscriptionKeySecondary,
        "translation.config.region": region,
        "translation.config.endpoint": endpoint,
        "translation.config.tier": tier,
        "translation.config.formalityPreference": formalityPreference,
        "translation.config.preserveFormatting": preserveFormatting,
        "translation.operations.maxRetries": maxRetries,
        "translation.operations.retryDelay": retryDelay,
      } = input as Record<string, string>;

      const isEnabled = enabled === "true";
      const selectedProvider = provider as TranslationProviderType;

      if (!selectedProvider || !Object.values(TranslationProviderType).includes(selectedProvider)) {
        return createErrorResponse("Please select a valid translation provider.");
      }

      // Validate provider configuration
      if (isEnabled) {
        const config: TranslationProviderConfig['config'] = {};

        if (selectedProvider === TranslationProviderType.DEEPL) {
          if (!apiKey) {
            return createErrorResponse("DeepL API key is required.");
          }
          config.apiKey = apiKey;
          config.formalityPreference = (formalityPreference as 'default' | 'more' | 'less') || 'default';
          config.preserveFormatting = preserveFormatting === "true";
        } else if (selectedProvider === TranslationProviderType.AZURE) {
          if (!subscriptionKey) {
            return createErrorResponse("Azure primary subscription key is required.");
          }
          config.subscriptionKey = subscriptionKey;
          config.subscriptionKeySecondary = subscriptionKeySecondary; // Optional secondary key
          config.region = region || 'global';
          config.endpoint = endpoint || 'https://api.cognitive.microsofttranslator.com';
          config.tier = (tier as AzureTier) || AzureTier.S1;
        }

        // Test the provider configuration
        try {
          const { default: translationProviderManager } = await import("../services/translation-providers.server");

          const success = await translationProviderManager.initializeProvider(selectedProvider, config);
          if (!success) {
            throw new Error("Failed to initialize provider");
          }

          const testResult = await translationProviderManager.testProvider(selectedProvider);
          if (!testResult.success) {
            throw new Error(testResult.message);
          }
        } catch (error) {
          return createErrorResponse(`Provider configuration test failed: ${error instanceof Error ? error.message : String(error)}`);
        }

        // Parse operations configuration with defaults
        const operations = {
          maxRetries: parseInt(maxRetries) || 3,
          retryDelay: parseInt(retryDelay) || 1000,
        };

        // Validate operations configuration
        if (operations.maxRetries < 0 || operations.maxRetries > 10) {
          return createErrorResponse("Max retries must be between 0 and 10.");
        }
        if (operations.retryDelay < 100 || operations.retryDelay > 10000) {
          return createErrorResponse("Retry delay must be between 100 and 10000 milliseconds.");
        }

        const translationSettings = {
          enabled: isEnabled,
          provider: selectedProvider,
          config,
          operations,
        };

        return await settingsActions.updateSettingsSection({
          admin,
          session,
          input: {
            sectionKey: 'translation',
            sectionData: translationSettings
          }
        });
      } else {
        // If disabled, just save the enabled state
        const translationSettings = {
          enabled: false,
          provider: selectedProvider,
        };

        return await settingsActions.updateSettingsSection({
          admin,
          session,
          input: {
            sectionKey: 'translation',
            sectionData: translationSettings
          }
        });
      }
    } catch (error) {
      console.error("Error saving translation settings:", error);
      return createErrorResponse(error instanceof Error ? error.message : "Failed to save translation settings");
    }
  },

  test: async ({ session }) => {
    try {
      const settings = await getShopSettings(session.shop);

      if (!settings?.translation?.enabled || !settings.translation.provider || !settings.translation.config) {
        return createErrorResponse("Please save your translation configuration first before testing the connection.");
      }

      const { default: translationProviderManager } = await import("../services/translation-providers.server");

      // Initialize the provider with the saved configuration before testing
      const success = await translationProviderManager.initializeProvider(
        settings.translation.provider as TranslationProviderType,
        settings.translation.config
      );

      if (!success) {
        return createErrorResponse("Failed to initialize translation provider with saved configuration.");
      }

      const testResult = await translationProviderManager.testProvider(settings.translation.provider as TranslationProviderType);

      if (testResult.success) {
        return createSuccessResponse({}, testResult.message);
      } else {
        return createErrorResponse(testResult.message);
      }
    } catch (error) {
      console.error("Error testing translation connection:", error);
      return createErrorResponse(error instanceof Error ? error.message : "Connection test failed");
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "translation-setup",
});

export default function TranslationSetup() {
  const { settings, availableProviders, currentProvider, isConfigured, usageInfo } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const isLoading = navigation.state === "loading";

  useActionToast(actionData);
  useAppBridgeLoading(isLoading);

  // Create initial settings state that matches ShopSettings structure
  const translationSettings = settings?.translation || {};
  const createInitialSettings = useCallback((): ShopSettings => {
    // Determine the default config based on the provider
    const provider = translationSettings.provider || TranslationProviderType.DEEPL;
    const defaultConfig = provider === TranslationProviderType.DEEPL
      ? {
          apiKey: translationSettings.config?.apiKey || "",
          formalityPreference: translationSettings.config?.formalityPreference || "default",
          preserveFormatting: translationSettings.config?.preserveFormatting !== false,
        }
      : {
          subscriptionKey: translationSettings.config?.subscriptionKey || "",
          subscriptionKeySecondary: translationSettings.config?.subscriptionKeySecondary || "",
          region: translationSettings.config?.region || "global",
          endpoint: translationSettings.config?.endpoint || "https://api.cognitive.microsofttranslator.com",
          tier: translationSettings.config?.tier || AzureTier.S1,
        };

    return {
      ...settings,
      translation: {
        enabled: translationSettings.enabled || false,
        provider: provider,
        config: translationSettings.config || defaultConfig,
        operations: {
          maxRetries: translationSettings.operations?.maxRetries || 3,
          retryDelay: translationSettings.operations?.retryDelay || 1000,
        }
      }
    };
  }, [settings, translationSettings]);

  // Use shared state for all settings cards
  const [currentSettings, setCurrentSettings] = useState<ShopSettings>(createInitialSettings);

  // Update current settings when loader data changes
  useEffect(() => {
    setCurrentSettings(createInitialSettings());
  }, [createInitialSettings]);

  // Handle settings changes from any card
  const handleSettingsChange = useCallback((newSettings: ShopSettings) => {
    // Check if provider changed
    if (currentSettings.translation?.provider !== newSettings.translation?.provider) {
      // Provider changed, reset config to defaults for the new provider
      const newProvider = newSettings.translation?.provider || TranslationProviderType.DEEPL;
      const defaultConfig = newProvider === TranslationProviderType.DEEPL
        ? {
            apiKey: "",
            formalityPreference: "default" as const,
            preserveFormatting: true,
          }
        : {
            subscriptionKey: "",
            subscriptionKeySecondary: "",
            region: "global",
            endpoint: "https://api.cognitive.microsofttranslator.com",
            tier: AzureTier.S1,
          };

      // Update settings with new provider and reset config
      const updatedSettings = {
        ...newSettings,
        translation: {
          ...newSettings.translation,
          config: defaultConfig,
        }
      } as ShopSettings;

      setCurrentSettings(updatedSettings);
    } else {
      // Normal update without provider change
      setCurrentSettings(newSettings);
    }
  }, [currentSettings]);

  const providerOptions = availableProviders.map(({ type, info }) => ({
    label: info.name,
    value: type,
  }));

  const selectedProvider = currentSettings.translation?.provider || TranslationProviderType.DEEPL;
  const selectedProviderInfo = availableProviders.find(p => p.type === selectedProvider);
  const enabled = currentSettings.translation?.enabled || false;

  // Main settings fields
  const mainSettingsFields: CustomField[] = [
    {
      key: "translation.enabled",
      label: "Enable Translation Service",
      type: "checkbox" as const,
      helpText: "Enable or disable the translation integration for your store",
    },
    {
      key: "translation.provider",
      label: "Translation Provider",
      type: "select" as const,
      options: providerOptions,
      helpText: "Choose your preferred translation service provider",
    },
  ];

  // Provider-specific configuration fields
  const getProviderConfigFields = (): CustomField[] => {
    if (selectedProvider === TranslationProviderType.DEEPL) {
      return [
        {
          key: "translation.config.apiKey",
          label: "DeepL API Key",
          type: "password" as const,
          helpText: "Your DeepL API key (starts with UUID format or 'xxx-xxx-xxx:fx')",
          requiredIndicator: true,
        },
        {
          key: "translation.config.formalityPreference",
          label: "Formality Preference",
          type: "select" as const,
          options: [
            { label: "Default", value: "default" },
            { label: "More Formal", value: "more" },
            { label: "Less Formal", value: "less" },
          ],
          helpText: "Set the formality level for translations",
        },
        {
          key: "translation.config.preserveFormatting",
          label: "Preserve Formatting",
          type: "checkbox" as const,
          helpText: "Maintain original text formatting in translations",
        },
      ];
    } else if (selectedProvider === TranslationProviderType.AZURE) {
      return [
        {
          key: "translation.config.subscriptionKey",
          label: "Primary Subscription Key",
          type: "password" as const,
          helpText: "Your Azure Translator primary subscription key",
          requiredIndicator: true,
        },
        {
          key: "translation.config.subscriptionKeySecondary",
          label: "Secondary Subscription Key",
          type: "password" as const,
          helpText: "Optional secondary key for failover",
        },
        {
          key: "translation.config.region",
          label: "Region",
          type: "text" as const,
          helpText: "Azure region (e.g., 'eastus', 'westeurope', or 'global')",
        },
        {
          key: "translation.config.endpoint",
          label: "Custom Endpoint",
          type: "text" as const,
          helpText: "Custom Azure Translator endpoint URL (optional)",
        },
        {
          key: "translation.config.tier",
          label: "Service Tier",
          type: "select" as const,
          options: [
            { label: "F0 (Free)", value: "F0" },
            { label: "S1 (Standard)", value: "S1" },
            { label: "S2 (Standard)", value: "S2" },
            { label: "S3 (Standard)", value: "S3" },
            { label: "S4 (Standard)", value: "S4" },
            { label: "C2 (Container)", value: "C2" },
            { label: "C3 (Container)", value: "C3" },
            { label: "C4 (Container)", value: "C4" },
          ],
          helpText: "Azure Translator service tier",
        },
      ];
    }
    return [];
  };

  // Operations configuration fields
  const operationsConfigFields: CustomField[] = [
    {
      key: "translation.operations.maxRetries",
      label: "Max Retries",
      type: "text" as const,
      helpText: "Maximum number of retry attempts (default: 3)",
    },
    {
      key: "translation.operations.retryDelay",
      label: "Retry Delay (ms)",
      type: "text" as const,
      helpText: "Delay between retry attempts in milliseconds (default: 1000)",
    },
  ];

  const handleSave = useCallback(async (newSettings: ShopSettings) => {
    // Update shared state first
    setCurrentSettings(newSettings);

    const formData = new FormData();
    formData.append('action', 'save');

    // Extract translation settings from the new settings
    const translation = newSettings.translation;
    if (translation) {
      formData.append('translation.enabled', translation.enabled?.toString() || 'false');
      formData.append('translation.provider', translation.provider || TranslationProviderType.DEEPL);

      // Add config fields
      if (translation.config) {
        Object.entries(translation.config).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            formData.append(`translation.config.${key}`, value.toString());
          }
        });
      }

      // Add operations fields
      if (translation.operations) {
        Object.entries(translation.operations).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            formData.append(`translation.operations.${key}`, value.toString());
          }
        });
      }
    }

    submit(formData, { method: 'POST' });
  }, [submit]);

  const handleTestConnection = useCallback(() => {
    const formData = new FormData();
    formData.append('action', 'test');
    submit(formData, { method: 'POST' });
  }, [submit]);

  // Determine mandatory settings based on selected provider
  const getMandatorySettings = (): string[] => {
    if (!enabled) return [];

    if (selectedProvider === TranslationProviderType.DEEPL) {
      return ["translation.config.apiKey"];
    } else if (selectedProvider === TranslationProviderType.AZURE) {
      return ["translation.config.subscriptionKey"];
    }
    return [];
  };

  return (
    <Page
      backAction={{ url: "/app/setup" }}
      title="Translation API Setup"
      subtitle="Configure AI translation services for multilingual content"
      secondaryActions={[]}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            {/* Provider Information */}
            {selectedProviderInfo && (
              <Card>
                <BlockStack gap="300">
                  <Text as="h2" variant="headingMd">
                    {selectedProviderInfo.info.name}
                  </Text>
                  <Text as="p" variant="bodyMd">
                    {selectedProviderInfo.info.description}
                  </Text>

                  <InlineStack gap="200" wrap>
                    {selectedProviderInfo.capabilities.supportsBatch && (
                      <Badge tone="info">Batch Translation</Badge>
                    )}
                    {selectedProviderInfo.capabilities.supportsUsageStats && (
                      <Badge tone="info">Usage Statistics</Badge>
                    )}
                    {selectedProviderInfo.capabilities.supportsFormality && (
                      <Badge tone="info">Formality Control</Badge>
                    )}
                    {selectedProviderInfo.capabilities.supportsHtml && (
                      <Badge tone="info">HTML Support</Badge>
                    )}
                    {selectedProviderInfo.capabilities.supportsLanguageDetection && (
                      <Badge tone="success">Language Detection</Badge>
                    )}
                    {selectedProviderInfo.capabilities.supportsDictionaryLookup && (
                      <Badge tone="success">Dictionary Lookup</Badge>
                    )}
                    {selectedProviderInfo.capabilities.supportsTransliteration && (
                      <Badge tone="success">Transliteration</Badge>
                    )}
                    {selectedProviderInfo.capabilities.supportsDetailedLanguageInfo && (
                      <Badge tone="success">Advanced Language Info</Badge>
                    )}
                  </InlineStack>
                </BlockStack>
              </Card>
            )}

            <Divider />

            {/* Main Settings */}
            <ShopSettingsCard
              key="main-settings"
              title="Main Settings"
              customFields={mainSettingsFields}
              initialSettings={currentSettings}
              isLoading={isSubmitting && navigation.formData?.get("action") === "save"}
              mandatorySettings={getMandatorySettings()}
              onSave={handleSave}
              onChange={handleSettingsChange}
              showSuccess={true}
            />

            {/* Provider Configuration */}
            {enabled && (
              <ShopSettingsCard
                key={`provider-config-${selectedProvider}`}
                title={`${selectedProviderInfo?.info.name || selectedProvider} Configuration`}
                customFields={getProviderConfigFields()}
                initialSettings={currentSettings}
                isLoading={isSubmitting && navigation.formData?.get("action") === "save"}
                mandatorySettings={getMandatorySettings()}
                onSave={handleSave}
                onChange={handleSettingsChange}
                showSuccess={true}
              />
            )}

            {/* Operations Configuration */}
            {enabled && (
              <ShopSettingsCard
                key={`operations-config-${selectedProvider}`}
                title="Operations Configuration"
                customFields={operationsConfigFields}
                initialSettings={currentSettings}
                isLoading={isSubmitting && navigation.formData?.get("action") === "save"}
                onSave={handleSave}
                onChange={handleSettingsChange}
                showSuccess={true}
              />
            )}

            {/* Test Connection */}
            {isConfigured && (
              <Card>
                <BlockStack gap="300">
                  <Text as="h3" variant="headingMd">Test Connection</Text>
                  <Text as="p" variant="bodyMd">
                    Test your translation service configuration to ensure it's working correctly.
                  </Text>
                  <InlineStack>
                    <Button
                      onClick={handleTestConnection}
                      loading={isSubmitting && navigation.formData?.get("action") === "test"}
                      disabled={isSubmitting}
                    >
                      Test Connection
                    </Button>
                  </InlineStack>
                </BlockStack>
              </Card>
            )}
          </BlockStack>
        </Layout.Section>

        <Layout.Section variant="oneThird">
          <BlockStack gap="400">
            {/* Usage Information */}
            {usageInfo && (
              <Card>
                <BlockStack gap="300">
                  <Text as="h3" variant="headingMd">Usage Information</Text>
                  <Text as="p" variant="bodyMd">
                    Current usage for your translation service
                  </Text>
                  <Box>
                    <Text as="p" variant="bodyMd">
                      <strong>Characters:</strong> {usageInfo.character?.count?.toLocaleString() || 'N/A'} / {usageInfo.character?.limit ? usageInfo.character.limit.toLocaleString() : 'unlimited'}
                    </Text>
                  </Box>
                </BlockStack>
              </Card>
            )}

            {/* Help Information */}
            <Card>
              <BlockStack gap="300">
                <Text as="h3" variant="headingMd">Getting Started</Text>
                <Text as="p" variant="bodyMd">
                  To configure your translation service:
                </Text>
                <BlockStack gap="100">
                  <Text as="p" variant="bodyMd">
                    1. Enable the translation service
                  </Text>
                  <Text as="p" variant="bodyMd">
                    2. Choose your preferred provider
                  </Text>
                  <Text as="p" variant="bodyMd">
                    3. Enter your API credentials
                  </Text>
                  <Text as="p" variant="bodyMd">
                    4. Configure provider-specific settings
                  </Text>
                  <Text as="p" variant="bodyMd">
                    5. Adjust operations configuration if needed
                  </Text>
                  <Text as="p" variant="bodyMd">
                    6. Save and test your configuration
                  </Text>
                </BlockStack>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
