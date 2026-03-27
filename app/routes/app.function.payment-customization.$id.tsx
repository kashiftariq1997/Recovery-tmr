import type { LoaderFunctionArgs } from "@remix-run/node";
import {
  useActionData,
  useLoaderData,
  useNavigation,
  useSubmit,
} from "@remix-run/react";
import {
  Badge,
  Banner,
  BlockStack,
  Button,
  Card,
  Checkbox,
  InlineStack,
  Layout,
  Page,
  Select,
  Text,
  TextField,
} from "@shopify/polaris";
import { useEffect, useState } from "react";
import {
  CREATE_PAYMENT_CUSTOMIZATION,
  DELETE_PAYMENT_CUSTOMIZATION,
  GET_PAYMENT_CUSTOMIZATIONS,
  GET_SHOPIFY_FUNCTION,
  UPDATE_PAYMENT_CUSTOMIZATION,
} from "../graphql/admin";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { authenticate } from "../shopify.server";
import { GraphQL } from "../utils.server";
import type { ActionProcessor } from "../utils/remix-extension.server";
import {
  createAction,
  createErrorResponse,
  createSuccessResponse,
} from "../utils/remix-extension.server";

/**
 * Loads Shopify Function and its associated Payment Customizations
 * @param {LoaderFunctionArgs} args - The loader function arguments
 */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  if (!params.id) {
    return {
      shopifyFunction: null,
      paymentCustomizations: null,
      error: "Function ID is required",
    };
  }

  try {
    const shopifyFunctionResponse = await GraphQL.execute(
      admin,
      GET_SHOPIFY_FUNCTION,
      {
        variables: {
          id: String(params.id),
        },
      },
    );

    const paymentCustomizationsResponse = await GraphQL.execute(
      admin,
      GET_PAYMENT_CUSTOMIZATIONS,
      {
        variables: {
          query: `function_id:"${params.id}"`,
          first: 1,
        },
      },
    );

    return {
      shopifyFunction: shopifyFunctionResponse?.shopifyFunction,
      paymentCustomizations:
        paymentCustomizationsResponse?.paymentCustomizations,
    };
  } catch (error) {
    console.error("Failed to load function data:", error);
    return {
      shopifyFunction: null,
      paymentCustomizations: null,
      error: error instanceof Error ? error.message : "Unknown error occurred",
    };
  }
};

/**
 * Define action handlers for payment customization operations
 */
const handlers: ActionProcessor = {
  create_payment_customization: async ({ admin, input }) => {
    const appName = `TMR App ${process.env.NODE_ENV != "production" ? "(Development)" : "(Production)"}`;

    try {
      let draftCustomer;
      if (input.draftCustomer) {
        try {
          draftCustomer =
            typeof input.draftCustomer === "string"
              ? JSON.parse(input.draftCustomer)
              : input.draftCustomer;
        } catch (e) {
          draftCustomer = undefined;
        }
      }

      const paymentCustomizationMetafieldConfig = {
        status: input.status || "live",
        preset: input.preset || "hide-paypal-us",
        draftCustomer: draftCustomer,
        rules:
          input.preset === "hide-paypal-us"
            ? [
                {
                  tests: [
                    {
                      path: "localization.country.isoCode",
                      regex: "^us$",
                    },
                  ],
                  regex: "paypal",
                },
              ]
            : undefined,
      };

      const paymentCustomizationCreateResponse = await GraphQL.execute(
        admin,
        CREATE_PAYMENT_CUSTOMIZATION,
        {
          variables: {
            paymentCustomization: {
              title: `${appName} - Payment Customization`,
              functionId: String(input.id),
              enabled: false,
              metafields: [
                {
                  namespace: "tmr_app",
                  key: "function-configuration",
                  type: "json",
                  value: JSON.stringify(paymentCustomizationMetafieldConfig),
                },
              ],
            },
          },
        },
      );

      // Check for user errors
      if (
        paymentCustomizationCreateResponse?.paymentCustomizationCreate
          ?.userErrors?.length &&
        paymentCustomizationCreateResponse.paymentCustomizationCreate.userErrors
          .length > 0
      ) {
        return createErrorResponse(
          `Failed to create payment customization: ${JSON.stringify(paymentCustomizationCreateResponse.paymentCustomizationCreate.userErrors)}`,
        );
      }

      return createSuccessResponse(
        paymentCustomizationCreateResponse?.paymentCustomizationCreate
          ?.paymentCustomization,
        "Payment customization created successfully",
      );
    } catch (error) {
      console.error("Create payment customization error:", error);
      return createErrorResponse(
        error instanceof Error ? error.message : "An unexpected error occurred",
      );
    }
  },

  delete_payment_customization: async ({ admin, input }) => {
    try {
      const paymentCustomizationDeleteResponse = await GraphQL.execute(
        admin,
        DELETE_PAYMENT_CUSTOMIZATION,
        {
          variables: {
            id: String(input.id),
          },
        },
      );

      // Check for user errors
      if (
        paymentCustomizationDeleteResponse?.paymentCustomizationDelete
          ?.userErrors?.length &&
        paymentCustomizationDeleteResponse?.paymentCustomizationDelete
          ?.userErrors?.length > 0
      ) {
        return createErrorResponse(
          `Failed to delete payment customization: ${JSON.stringify(paymentCustomizationDeleteResponse.paymentCustomizationDelete.userErrors)}`,
        );
      }

      return createSuccessResponse(
        paymentCustomizationDeleteResponse?.paymentCustomizationDelete
          ?.deletedId,
        "Payment customization deleted successfully",
      );
    } catch (error) {
      console.error("Delete payment customization error:", error);
      return createErrorResponse(
        error instanceof Error ? error.message : "An unexpected error occurred",
      );
    }
  },

  update_payment_customization: async ({ admin, input }) => {
    try {
      let draftCustomer;
      if (input.draftCustomer) {
        try {
          draftCustomer =
            typeof input.draftCustomer === "string"
              ? JSON.parse(input.draftCustomer)
              : input.draftCustomer;
        } catch (e) {
          draftCustomer = undefined;
        }
      }

      const enabledValue =
        typeof input.enabled === "string"
          ? input.enabled.toLowerCase() === "true"
          : input.enabled === true;

      const paymentCustomizationMetafieldConfig = {
        status: input.status || "live",
        preset: input.preset || "hide-paypal-us",
        draftCustomer: draftCustomer,
        rules:
          input.preset === "hide-paypal-us"
            ? [
                {
                  tests: [
                    {
                      path: "localization.country.isoCode",
                      regex: "^us$",
                    },
                  ],
                  regex: "paypal",
                },
              ]
            : undefined,
      };

      const paymentCustomizationUpdateResponse = await GraphQL.execute(
        admin,
        UPDATE_PAYMENT_CUSTOMIZATION,
        {
          variables: {
            id: String(input.id),
            paymentCustomization: {
              enabled: enabledValue,
              metafields: [
                {
                  namespace: "tmr_app",
                  key: "function-configuration",
                  type: "json",
                  value: JSON.stringify(paymentCustomizationMetafieldConfig),
                },
              ],
            },
          },
        },
      );

      // Check for user errors
      if (
        paymentCustomizationUpdateResponse?.paymentCustomizationUpdate
          ?.userErrors?.length &&
        paymentCustomizationUpdateResponse?.paymentCustomizationUpdate
          ?.userErrors?.length > 0
      ) {
        return createErrorResponse(
          `Failed to update payment customization: ${JSON.stringify(paymentCustomizationUpdateResponse.paymentCustomizationUpdate.userErrors)}`,
        );
      }

      const isConfigurationUpdate =
        input.isConfigurationUpdate === "true" ||
        input.isConfigurationUpdate === true;
      const successMessage = isConfigurationUpdate
        ? "Configuration saved successfully"
        : enabledValue
          ? "Payment customization activated successfully"
          : "Payment customization deactivated successfully";

      return createSuccessResponse(
        paymentCustomizationUpdateResponse?.paymentCustomizationUpdate
          ?.paymentCustomization,
        successMessage,
      );
    } catch (error) {
      console.error("Update payment customization error:", error);
      return createErrorResponse(
        error instanceof Error ? error.message : "An unexpected error occurred",
      );
    }
  },
};

/**
 * Export the action function using the createAction utility
 */
export const action = createAction(handlers, {
  source: "payment-customization",
});

/**
 * PaymentCustomizationDetail - Main component for managing payment customizations
 * @returns {JSX.Element} The PaymentCustomizationDetail component
 */
export default function PaymentCustomizationDetail() {
  const nav = useNavigation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();

  // Extract data from loader
  const { shopifyFunction, paymentCustomizations } = loaderData;
  const error = "error" in loaderData ? loaderData.error : undefined;

  // Define loading states
  const isLoading = nav.state === "loading";
  const isSubmitting = nav.state === "submitting";

  // Determine data states
  const isDataLoaded = !!shopifyFunction;
  const hasCustomization =
    isDataLoaded &&
    !!paymentCustomizations?.edges &&
    paymentCustomizations.edges.length > 0;

  const targetPaymentCustomization = hasCustomization
    ? paymentCustomizations.edges[0].node
    : null;

  // Parse configuration from metafield
  const metafieldValue =
    targetPaymentCustomization?.metafield?.value ||
    targetPaymentCustomization?.metafield?.jsonValue;
  let parsedConfig: {
    status?: "draft" | "live";
    preset?:
      | "hide-paypal-us"
      | "disable-credit-card"
      | "disable-shop-pay-keep-installments";
    draftCustomer?: { firstName: string; lastName: string };
  } = {};

  if (metafieldValue) {
    try {
      parsedConfig =
        typeof metafieldValue === "string"
          ? JSON.parse(metafieldValue)
          : metafieldValue;
    } catch (e) {
      console.error("Failed to parse configuration:", e);
    }
  }

  // State management for configuration
  const [status, setStatus] = useState<"draft" | "live">(
    parsedConfig.status || "live",
  );
  const [preset, setPreset] = useState<
    | "hide-paypal-us"
    | "disable-credit-card"
    | "disable-shop-pay-keep-installments"
  >(parsedConfig.preset || "hide-paypal-us");
  const [draftFirstName, setDraftFirstName] = useState(
    parsedConfig.draftCustomer?.firstName || "Brahim",
  );
  const [draftLastName, setDraftLastName] = useState(
    parsedConfig.draftCustomer?.lastName || "Testing",
  );

  // Update state when configuration changes
  useEffect(() => {
    if (metafieldValue) {
      try {
        const config =
          typeof metafieldValue === "string"
            ? JSON.parse(metafieldValue)
            : metafieldValue;
        setStatus(config.status || "live");
        setPreset(config.preset || "hide-paypal-us");
        setDraftFirstName(config.draftCustomer?.firstName || "Brahim");
        setDraftLastName(config.draftCustomer?.lastName || "Testing");
      } catch (e) {
        // Keep default values
      }
    }
  }, [metafieldValue]);

  // Safe access to IDs and state
  const functionId = shopifyFunction?.id || "";
  const customizationId = targetPaymentCustomization?.id || "";
  const isCustomizationEnabled = targetPaymentCustomization?.enabled || false;

  /**
   * Component text content
   */
  const coms = {
    pageTitle: shopifyFunction?.title || "Function Details",
    pageSubtitle: shopifyFunction?.description || "No description available",
    backAction: "Functions",
    loadingState: "Loading function details...",
    badge: (id: string) => `Function Id: ${id}`,
    buttons: {
      create: "Create",
      activate: "Activate",
      deactivate: "Deactivate",
      delete: "Delete",
    },
    bannerMessages: {
      noData: {
        title: "Function Data Not Available",
        content:
          "Unable to load function data. Please try refreshing the page.",
      },
      noCustomization: {
        title: "No Payment Customization Found",
        content:
          "This function does not have a payment customization associated with it.",
      },
      disabled: {
        title: "Payment Customization Disabled",
        content: "This payment customization is currently disabled.",
      },
      active: {
        title: "Payment Customization Active",
        content: "This payment customization is currently active.",
      },
    },
    errors: {
      generic: "An error occurred. Please try again.",
      loading: "Failed to load function data. Please refresh the page.",
    },
  };

  /**
   * Creates an action handler with validation and submission
   * @param {string} actionType - The type of action to perform
   * @returns {Function} The action handler function
   */
  const handleAction = (actionType: string) => () => {
    const formData = new FormData();

    switch (actionType) {
      case "create_payment_customization":
        if (!isDataLoaded || !functionId) {
          console.warn("Cannot create: missing function ID");
          return;
        }

        formData.append("action", actionType);
        formData.append("id", functionId);
        formData.append("status", status);
        formData.append("preset", preset);
        if (status === "draft") {
          formData.append(
            "draftCustomer",
            JSON.stringify({
              firstName: draftFirstName,
              lastName: draftLastName,
            }),
          );
        }
        submit(formData, { replace: true, method: "POST" });
        break;

      case "delete_payment_customization":
        if (!hasCustomization || !customizationId) {
          console.warn("Cannot delete: missing customization ID");
          return;
        }

        formData.append("action", actionType);
        formData.append("id", customizationId);
        submit(formData, { replace: true, method: "POST" });
        break;

      case "update_payment_customization":
        if (!hasCustomization || !customizationId) {
          console.warn("Cannot update: missing customization ID");
          return;
        }

        formData.append("action", actionType);
        formData.append("id", customizationId);
        formData.append("enabled", String(!isCustomizationEnabled));
        formData.append("status", status);
        formData.append("preset", preset);
        if (status === "draft") {
          formData.append(
            "draftCustomer",
            JSON.stringify({
              firstName: draftFirstName,
              lastName: draftLastName,
            }),
          );
        }
        submit(formData, { replace: true, method: "POST" });
        break;

      case "update_configuration":
        if (!hasCustomization || !customizationId) {
          console.warn("Cannot update configuration: missing customization ID");
          return;
        }

        formData.append("action", "update_payment_customization");
        formData.append("id", customizationId);
        formData.append("enabled", String(isCustomizationEnabled));
        formData.append("status", status);
        formData.append("preset", preset);
        formData.append("isConfigurationUpdate", "true");
        if (status === "draft") {
          formData.append(
            "draftCustomer",
            JSON.stringify({
              firstName: draftFirstName,
              lastName: draftLastName,
            }),
          );
        }
        submit(formData, { replace: true, method: "POST" });
        break;

      default:
        console.warn(`Unknown action type: ${actionType}`);
    }
  };

  /**
   * Gets appropriate banner info based on function and customization status
   * @returns {Object} Banner info object with title, content, and tone
   */
  const getBannerInfo = () => {
    if (!isDataLoaded) {
      return {
        tone: "critical",
        title: coms.bannerMessages.noData.title,
        content: coms.bannerMessages.noData.content,
      };
    }

    if (!hasCustomization) {
      return {
        tone: "critical",
        title: coms.bannerMessages.noCustomization.title,
        content: coms.bannerMessages.noCustomization.content,
      };
    } else if (!isCustomizationEnabled) {
      return {
        tone: "warning",
        title: coms.bannerMessages.disabled.title,
        content: coms.bannerMessages.disabled.content,
      };
    } else {
      return {
        tone: "success",
        title: coms.bannerMessages.active.title,
        content: coms.bannerMessages.active.content,
      };
    }
  };

  // Setup toast notifications
  useActionToast(actionData);
  useLoaderToast({ error }, "error", {
    errorMessage: error || coms.errors.loading,
  });

  // App Bridge loading with proper timing and cleanup
  useAppBridgeLoading(isLoading);

  // No need for separate loading states, they're handled in the main component

  const bannerInfo = getBannerInfo();

  return (
    <Page
      backAction={{ content: coms.backAction, url: "/app/function" }}
      title={coms.pageTitle}
      subtitle={coms.pageSubtitle}
      titleMetadata={functionId && <Badge>{coms.badge(functionId)}</Badge>}
      primaryAction={{
        content: coms.buttons.create,
        disabled: isSubmitting || hasCustomization || !functionId,
        loading: isSubmitting,
        onAction: handleAction("create_payment_customization"),
      }}
      secondaryActions={[
        {
          content: coms.buttons.activate,
          disabled:
            isLoading ||
            !hasCustomization ||
            isCustomizationEnabled ||
            !customizationId,
          onAction: handleAction("update_payment_customization"),
        },
        {
          content: coms.buttons.deactivate,
          destructive: true,
          disabled:
            isLoading ||
            !hasCustomization ||
            !isCustomizationEnabled ||
            !customizationId,
          onAction: handleAction("update_payment_customization"),
        },
        {
          content: coms.buttons.delete,
          destructive: true,
          disabled: isLoading || !hasCustomization || !customizationId,
          onAction: handleAction("delete_payment_customization"),
        },
      ]}
    >
      <Layout.Section>
        <BlockStack gap="1000">
          <Banner
            title={bannerInfo.title}
            tone={
              bannerInfo.tone as "critical" | "warning" | "success" | "info"
            }
          >
            <p>{bannerInfo.content}</p>
          </Banner>

          <Card>
            <BlockStack gap="400">
              <Text variant="headingMd" as="h2">
                Customization Details
              </Text>

              {hasCustomization ? (
                <BlockStack gap="300">
                  <InlineStack
                    gap="300"
                    align="space-between"
                    blockAlign="center"
                  >
                    <Text variant="bodyMd" as="span">
                      Status:
                    </Text>
                    <Badge
                      tone={isCustomizationEnabled ? "success" : "warning"}
                    >
                      {isCustomizationEnabled ? "Active" : "Inactive"}
                    </Badge>
                  </InlineStack>

                  <InlineStack
                    gap="300"
                    align="space-between"
                    blockAlign="center"
                  >
                    <Text variant="bodyMd" as="span">
                      ID:
                    </Text>
                    <Text variant="bodyMd" as="span">
                      {customizationId}
                    </Text>
                  </InlineStack>

                  <InlineStack
                    gap="300"
                    align="space-between"
                    blockAlign="center"
                  >
                    <Text variant="bodyMd" as="span">
                      Title:
                    </Text>
                    <Text variant="bodyMd" as="span">
                      {targetPaymentCustomization?.title}
                    </Text>
                  </InlineStack>

                  <InlineStack
                    gap="300"
                    align="space-between"
                    blockAlign="center"
                  >
                    <Text variant="bodyMd" as="span">
                      Created At:
                    </Text>
                    <Text variant="bodyMd" as="span">
                      {new Date().toLocaleString()}
                    </Text>
                  </InlineStack>

                  <InlineStack
                    gap="300"
                    align="space-between"
                    blockAlign="center"
                  >
                    <Text variant="bodyMd" as="span">
                      Configuration:
                    </Text>
                    <Text variant="bodyMd" as="span">
                      Payment Filter Rules
                    </Text>
                  </InlineStack>
                </BlockStack>
              ) : (
                <Text as="p">No customization data available</Text>
              )}
            </BlockStack>
          </Card>

          {(hasCustomization || isDataLoaded) && (
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">
                  Configuration Settings
                </Text>

                <BlockStack gap="400">
                  <Checkbox
                    label="Draft Mode"
                    checked={status === "draft"}
                    onChange={(checked: boolean) =>
                      setStatus(checked ? "draft" : "live")
                    }
                    helpText={
                      status === "draft"
                        ? "In draft mode, customization only applies to the specified customer"
                        : "In live mode, customization applies to all customers"
                    }
                    disabled={!hasCustomization && !isDataLoaded}
                  />

                  {status === "draft" && (
                    <BlockStack gap="300">
                      <TextField
                        label="Draft Customer First Name"
                        value={draftFirstName}
                        onChange={setDraftFirstName}
                        autoComplete="given-name"
                        disabled={!hasCustomization && !isDataLoaded}
                      />
                      <TextField
                        label="Draft Customer Last Name"
                        value={draftLastName}
                        onChange={setDraftLastName}
                        autoComplete="family-name"
                        disabled={!hasCustomization && !isDataLoaded}
                      />
                    </BlockStack>
                  )}

                  <Select
                    label="Payment Method Preset"
                    options={[
                      { label: "Hide PayPal (US)", value: "hide-paypal-us" },
                      {
                        label: "Disable Credit Card",
                        value: "disable-credit-card",
                      },
                      {
                        label: "Disable Shop Pay (Keep Installments)",
                        value: "disable-shop-pay-keep-installments",
                      },
                    ]}
                    value={preset}
                    onChange={(value) => setPreset(value as typeof preset)}
                    disabled={!hasCustomization && !isDataLoaded}
                  />

                  {hasCustomization && (
                    <InlineStack gap="300">
                      <Button
                        onClick={handleAction("update_configuration")}
                        disabled={isSubmitting}
                        loading={isSubmitting}
                      >
                        Save Configuration
                      </Button>
                    </InlineStack>
                  )}
                </BlockStack>
              </BlockStack>
            </Card>
          )}

          {/* Optional developer section for response data */}
          {actionData && (
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">
                  Action Response
                </Text>
                <pre style={{ overflowX: "auto", padding: "10px" }}>
                  {JSON.stringify(actionData, null, 2)}
                </pre>
              </BlockStack>
            </Card>
          )}
        </BlockStack>
      </Layout.Section>
    </Page>
  );
}
