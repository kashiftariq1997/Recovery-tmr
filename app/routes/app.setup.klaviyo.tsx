import type { LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useSubmit, useNavigation } from "@remix-run/react";
import { Card, Layout, Page, BlockStack, InlineStack, Button, Text, Divider } from '@shopify/polaris';
import { authenticate } from "../shopify.server";
import { getShopSettings } from "../utils.server";
import { settingsActions } from "../utils/shop-setings.server";
import type { ShopSettings } from "../types/Utils";
import klaviyoService from "../services/klaviyo.server";
import { ShopSettingsCard, type CustomField } from "../components/ShopSettingsCard";
import { useActionToast } from "../hooks/useActionToast";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await getShopSettings(session.shop);

  return {
    settings,
    isConfigured: Boolean(settings?.klaviyo?.apiKey),
  };
};

const actionHandlers: ActionProcessor = {
  save: async ({ admin, session, input }) => {
    try {
      const {
        "klaviyo.enabled": enabled,
        "klaviyo.apiKey": apiKey,
        "klaviyo.emailListId": emailListId,
        "klaviyo.smsListId": smsListId,
        "klaviyo.trackEvents.orderPlaced": trackOrderPlaced,
        "klaviyo.trackEvents.orderFulfilled": trackOrderFulfilled,
        "klaviyo.trackEvents.orderCancelled": trackOrderCancelled,
        "klaviyo.trackEvents.orderRefunded": trackOrderRefunded,
        "klaviyo.trackEvents.productViewed": trackProductViewed,
        "klaviyo.trackEvents.productAddedToCart": trackProductAddedToCart,
      } = input as Record<string, string>;

      const isEnabled = enabled === "true";

      const trackEvents = {
        orderPlaced: trackOrderPlaced === "true",
        orderFulfilled: trackOrderFulfilled === "true",
        orderCancelled: trackOrderCancelled === "true",
        orderRefunded: trackOrderRefunded === "true",
        productViewed: trackProductViewed === "true",
        productAddedToCart: trackProductAddedToCart === "true",
      };

      // Validate API key if enabled
      if (isEnabled && apiKey) {
        try {
          klaviyoService.initialize(apiKey);
          if (!klaviyoService.isInitialized()) {
            throw new Error("Failed to initialize Klaviyo service");
          }
        } catch (error) {
          return createErrorResponse("Invalid Klaviyo API key. Please check your API key and try again.");
        }
      }

      const klaviyoSettings: ShopSettings['klaviyo'] = {
        apiKey: isEnabled ? apiKey : null,
        enabled: isEnabled,
        emailListId: isEnabled && emailListId ? emailListId : null,
        smsListId: isEnabled && smsListId ? smsListId : null,
        trackEvents,
      };

      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: 'klaviyo',
          sectionData: klaviyoSettings
        }
      });

      if (result.success) {
        return createSuccessResponse(result.data, "Klaviyo settings saved successfully!");
      } else {
        return createErrorResponse(result.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Error saving Klaviyo settings:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An error occurred while saving settings");
    }
  },

  test: async ({ session }) => {
    try {
      const settings = await getShopSettings(session.shop);
      const apiKey = settings?.klaviyo?.apiKey;

      if (!apiKey) {
        return createErrorResponse("Please save your API key first before testing the connection.");
      }

      klaviyoService.initialize(apiKey);
      if (klaviyoService.isInitialized()) {
        return createSuccessResponse(null, "Klaviyo connection test successful!");
      } else {
        throw new Error("Failed to initialize Klaviyo service");
      }
    } catch (error) {
      console.error("Error testing Klaviyo connection:", error);
      return createErrorResponse("Klaviyo connection test failed. Please check your API key.");
    }
  }
};

export const action = createAction(actionHandlers, {
  source: "klaviyo-setup"
});

export default function KlaviyoSetupPage() {
  const { settings, isConfigured } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  // Use action toast for success/error messages
  useActionToast(actionData);

  const klaviyoSettings = settings?.klaviyo || {};

  // Create initial settings state that matches ShopSettings structure
  const initialSettings: ShopSettings = {
    ...settings,
    klaviyo: {
      enabled: klaviyoSettings.enabled || false,
      apiKey: klaviyoSettings.apiKey || "",
      emailListId: klaviyoSettings.emailListId || "",
      smsListId: klaviyoSettings.smsListId || "",
      trackEvents: {
        orderPlaced: klaviyoSettings.trackEvents?.orderPlaced || false,
        orderFulfilled: klaviyoSettings.trackEvents?.orderFulfilled || false,
        orderCancelled: klaviyoSettings.trackEvents?.orderCancelled || false,
        orderRefunded: klaviyoSettings.trackEvents?.orderRefunded || false,
        productViewed: klaviyoSettings.trackEvents?.productViewed || false,
        productAddedToCart: klaviyoSettings.trackEvents?.productAddedToCart || false,
      }
    }
  };

  // Main settings fields (API key and enabled)
  const mainSettingsFields: CustomField[] = [
    {
      key: "klaviyo.enabled",
      label: "Enable Klaviyo Integration",
      type: "checkbox" as const,
      helpText: "Enable or disable the Klaviyo integration for your store",
    },
    {
      key: "klaviyo.apiKey",
      label: "Klaviyo Private API Key",
      type: "password" as const,
      helpText: "Your Klaviyo private API key (starts with 'pk_')",
      placeholder: "pk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
      requiredIndicator: true,
    },
    {
      key: "klaviyo.emailListId",
      label: "Email Newsletter List ID",
      type: "text" as const,
      helpText: "The Klaviyo list ID for email newsletter subscriptions (optional)",
      placeholder: "XXXXXX",
    },
    {
      key: "klaviyo.smsListId",
      label: "SMS Newsletter List ID",
      type: "text" as const,
      helpText: "The Klaviyo list ID for SMS newsletter subscriptions (optional)",
      placeholder: "XXXXXX",
    },
  ];

  // Tracking settings fields
  const trackingSettingsFields: CustomField[] = [
    {
      key: "klaviyo.trackEvents.orderPlaced",
      label: "Track Order Placed Events",
      type: "checkbox" as const,
      helpText: "Send events to Klaviyo when orders are placed",
    },
    {
      key: "klaviyo.trackEvents.orderFulfilled",
      label: "Track Order Fulfilled Events",
      type: "checkbox" as const,
      helpText: "Send events to Klaviyo when orders are fulfilled",
    },
    {
      key: "klaviyo.trackEvents.orderCancelled",
      label: "Track Order Cancelled Events",
      type: "checkbox" as const,
      helpText: "Send events to Klaviyo when orders are cancelled",
    },
    {
      key: "klaviyo.trackEvents.orderRefunded",
      label: "Track Order Refunded Events",
      type: "checkbox" as const,
      helpText: "Send events to Klaviyo when orders are refunded",
    },
    {
      key: "klaviyo.trackEvents.productViewed",
      label: "Track Product Viewed Events",
      type: "checkbox" as const,
      helpText: "Send events to Klaviyo when products are viewed",
    },
    {
      key: "klaviyo.trackEvents.productAddedToCart",
      label: "Track Product Added to Cart Events",
      type: "checkbox" as const,
      helpText: "Send events to Klaviyo when products are added to cart",
    },
  ];

  const handleSave = async (formSettings: ShopSettings) => {
    // Extract and submit Klaviyo settings with proper field names
    const klaviyoData = formSettings.klaviyo || {};

    const submitData = {
      action: 'save',
      'klaviyo.enabled': String(Boolean(klaviyoData.enabled)),
      'klaviyo.apiKey': String(klaviyoData.apiKey || ''),
      'klaviyo.emailListId': String(klaviyoData.emailListId || ''),
      'klaviyo.smsListId': String(klaviyoData.smsListId || ''),
      'klaviyo.trackEvents.orderPlaced': String(Boolean(klaviyoData.trackEvents?.orderPlaced)),
      'klaviyo.trackEvents.orderFulfilled': String(Boolean(klaviyoData.trackEvents?.orderFulfilled)),
      'klaviyo.trackEvents.orderCancelled': String(Boolean(klaviyoData.trackEvents?.orderCancelled)),
      'klaviyo.trackEvents.orderRefunded': String(Boolean(klaviyoData.trackEvents?.orderRefunded)),
      'klaviyo.trackEvents.productViewed': String(Boolean(klaviyoData.trackEvents?.productViewed)),
      'klaviyo.trackEvents.productAddedToCart': String(Boolean(klaviyoData.trackEvents?.productAddedToCart)),
    };

    submit(submitData, { method: 'POST' });
  };

  const handleTestConnection = () => {
    submit({ action: 'test' }, { method: 'POST' });
  };

  return (
    <Page
      backAction={{ content: "Setup", url: "/app/setup" }}
      title="Klaviyo Integration Setup"
      subtitle="Configure your Klaviyo integration to track customer events and send targeted emails"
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
                    {isConfigured ? "Klaviyo is configured" : "Klaviyo is not configured"}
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
              </BlockStack>
            </Card>

            <Divider />

            <ShopSettingsCard
              title="Main Settings"
              customFields={mainSettingsFields}
              initialSettings={initialSettings}
              isLoading={isSubmitting && navigation.formData?.get("action") === "save"}
              mandatorySettings={["klaviyo.apiKey"]}
              onSave={handleSave}
            />

            <ShopSettingsCard
              title="Event Tracking Settings"
              customFields={trackingSettingsFields}
              initialSettings={initialSettings}
              isLoading={isSubmitting && navigation.formData?.get("action") === "save"}
              onSave={handleSave}
            />

            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingSm">
                  Getting Your Klaviyo API Key
                </Text>
                <Text as="p" variant="bodyMd">
                  To get your Klaviyo private API key:
                </Text>
                <ol>
                  <li>Log in to your Klaviyo account</li>
                  <li>Go to Account → Settings → API Keys</li>
                  <li>Create a new private API key or copy an existing one</li>
                  <li>The key should start with "pk_" followed by a long string</li>
                  <li>Make sure the key has the necessary permissions for your integration needs</li>
                </ol>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingSm">
                  Getting Your Klaviyo List IDs
                </Text>
                <Text as="p" variant="bodyMd">
                  To get your Klaviyo list IDs for newsletter subscriptions:
                </Text>
                <ol>
                  <li>Log in to your Klaviyo account</li>
                  <li>Go to Lists & Segments → Lists</li>
                  <li>Click on the list you want to use for email newsletters</li>
                  <li>The list ID is shown in the URL (e.g., lists/XXXXXX)</li>
                  <li>Copy the 6-character alphanumeric ID</li>
                  <li>Repeat for your SMS newsletter list if you have one</li>
                </ol>
                <Text as="p" variant="bodyMd" tone="subdued">
                  Note: You'll need separate lists for email and SMS subscriptions. Make sure the lists are set up to collect the appropriate contact information.
                </Text>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
