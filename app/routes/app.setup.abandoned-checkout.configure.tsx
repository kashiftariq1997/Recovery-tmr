import type { LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useSubmit, useNavigation } from "@remix-run/react";
import { Card, Layout, Page, BlockStack, InlineStack, Button, Text, Divider, TextField, Badge, DescriptionList } from '@shopify/polaris';
import { useState } from 'react';
import { authenticate } from "../shopify.server";
import { getShopSettings, GraphQL } from "../utils.server";
import { settingsActions } from "../utils/shop-setings.server";
import { useActionToast } from "../hooks/useActionToast";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { GET_SHOP_METAFIELD, SET_SHOP_METAFIELD, CREATE_METAFIELD_DEFINITION, DELETE_METAFIELD_DEFINITION, GET_METAFIELD_DEFINITION_BY_KEY, CREATE_METAOBJECT_DEFINITION, CREATE_METAOBJECT, UPDATE_METAOBJECT, GET_METAOBJECT_DEFINITION_BY_TYPE, GET_METAOBJECTS_BY_TYPE, GET_SHOP } from "../graphql/admin";
import { MetafieldOwnerType, MetafieldAdminAccessInput, MetaobjectStorefrontAccess, MetaobjectDefinitionCreateInput, MetaobjectStatus } from "../types/codegen/admin/admin.types";
import type { GetShopMetafieldQuery, SetShopMetafieldMutation, CreateMetafieldDefinitionMutation, DeleteMetafieldDefinitionMutation, GetMetafieldDefinitionByKeyQuery, GetShopQuery, CreateMetaobjectDefinitionMutation, CreateMetaobjectMutation, UpdateMetaobjectMutation, GetMetaobjectDefinitionByTypeQuery, GetMetaobjectsByTypeQuery } from "../types/codegen/admin/admin.generated";
import { ShopSettings } from "../types/Utils";

// Constants for abandoned checkout metaobjects and metafields
const METAOBJECT_TYPE = "abandoned_checkout_config";
const METAFIELD_NAMESPACE = "$app:tmr_app";
const METAFIELD_KEY = "abandoned_checkout_config";
const METAFIELD_KEY_JSON = "abandoned_checkout_config_json";

interface AbandonedCheckoutConfig {
  enabled?: boolean;
  variantIds?: string[];
  discountCode?: string;
  regexTest?: string;
  excludedProducts?: string;
  marketsConfig?: Array<{
    iso: string;
    min_cart_value: number;
  }>;
}

interface SetupStatus {
  isConfigured: boolean;
  config: AbandonedCheckoutConfig | null;
  metafieldExists: boolean;
  metafieldValue: string | null;
  jsonMetafieldExists: boolean;
  jsonMetafieldValue: string | null;
  metaobjectDefinitionExists: boolean;
  metaobjectExists: boolean;
  metaobjectId: string | null;
  metaobjectData: any;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const settings = await getShopSettings(session.shop);

  try {
    // Check if abandoned checkout is configured
    const abandonedCheckoutConfig = settings?.abandonedCheckout;
    const isConfigured = Boolean(abandonedCheckoutConfig?.enabled);

    // Check for the abandoned checkout metafields and metaobject
    let metafieldExists = false;
    let metafieldValue: string | null = null;
    let jsonMetafieldExists = false;
    let jsonMetafieldValue: string | null = null;
    let metaobjectDefinitionExists = false;
    let metaobjectExists = false;
    let metaobjectId: string | null = null;
    let metaobjectData: any = null;

    try {
      // Check if metaobject definition exists
      const metaobjectDefinitionResponse = await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(admin, GET_METAOBJECT_DEFINITION_BY_TYPE, {
        variables: {
          type: METAOBJECT_TYPE
        }
      });

      metaobjectDefinitionExists = !!metaobjectDefinitionResponse?.metaobjectDefinitionByType;

      // Check for the abandoned checkout metafield (metaobject reference)
      const metafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: METAFIELD_KEY
        }
      });

      if (metafieldResponse?.shop?.metafield) {
        metafieldExists = true;
        metafieldValue = metafieldResponse.shop.metafield.value;

        // If the metafield references a metaobject, extract the ID and fetch metaobject data
        if (metafieldResponse.shop.metafield.type === 'metaobject_reference' && metafieldValue) {
          metaobjectId = metafieldValue;
          metaobjectExists = true;

          // Find the metaobject in the list to get its data
          const metaobjectsResponse = await GraphQL.execute<GetMetaobjectsByTypeQuery>(
            admin,
            GET_METAOBJECTS_BY_TYPE,
            {
              variables: {
                type: METAOBJECT_TYPE,
                first: 10
              }
            }
          );

          const foundMetaobject = metaobjectsResponse?.metaobjects?.edges?.find(
            edge => edge.node.id === metaobjectId
          );

          if (foundMetaobject) {
            metaobjectData = foundMetaobject.node;
          }
        }
      }

      // Check for the abandoned checkout JSON metafield
      const jsonMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: METAFIELD_KEY_JSON
        }
      });

      if (jsonMetafieldResponse?.shop?.metafield) {
        jsonMetafieldExists = true;
        jsonMetafieldValue = jsonMetafieldResponse.shop.metafield.value;
      }
    } catch (error) {
      console.warn("Failed to verify metafields/metaobject:", error);
    }

    const setupStatus: SetupStatus = {
      isConfigured,
      config: abandonedCheckoutConfig || null,
      metafieldExists,
      metafieldValue,
      jsonMetafieldExists,
      jsonMetafieldValue,
      metaobjectDefinitionExists,
      metaobjectExists,
      metaobjectId,
      metaobjectData,
    };

    return {
      setupStatus,
      settings,
      shopName: session.shop.split('.').at(0),
      error: null
    };
  } catch (error) {
    console.error("Failed to load abandoned checkout setup:", error);
    return {
      setupStatus: {
        isConfigured: false,
        config: null,
        metafieldExists: false,
        metafieldValue: null,
        jsonMetafieldExists: false,
        jsonMetafieldValue: null,
        metaobjectDefinitionExists: false,
        metaobjectExists: false,
        metaobjectId: null,
        metaobjectData: null,
      },
      settings,
      shopName: session.shop.split('.').at(0),
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

/**
 * Gets the shop ID for metafield operations
 */
async function getShopId(admin: any): Promise<string> {
  try {
    const shopResponse = await GraphQL.execute<GetShopQuery>(admin, GET_SHOP);
    return shopResponse?.shop?.id || '';
  } catch (error) {
    console.error("Failed to get shop ID:", error);
    throw new Error("Failed to get shop ID");
  }
}

/**
 * Ensures the metaobject definition exists for abandoned checkout configuration
 */
async function ensureMetaobjectDefinition(admin: any) {
  try {
    // Check if the metaobject definition already exists
    const definitionsResponse = await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(
      admin,
      GET_METAOBJECT_DEFINITION_BY_TYPE,
      {
        variables: {
          type: METAOBJECT_TYPE
        }
      }
    );

    if (definitionsResponse?.metaobjectDefinitionByType) {
      return { success: true, definitionId: definitionsResponse.metaobjectDefinitionByType.id };
    }

    // Create the metaobject definition if it doesn't exist
    const metaobjectDefinitionInput: MetaobjectDefinitionCreateInput = {
      type: METAOBJECT_TYPE,
      name: "Abandoned Checkout Configuration",
      description: "Configuration data for abandoned checkout offers including variant IDs, discount codes, and market settings",
      access: {
        storefront: MetaobjectStorefrontAccess.PublicRead
      },
      capabilities: {
        publishable: {
          enabled: true,
        },
        translatable: {
          enabled: false
        }
      },
      fieldDefinitions: [
        {
          key: "title",
          name: "Title",
          description: "Configuration title for admin reference",
          required: false,
          type: "single_line_text_field",
        },
        {
          key: "enabled",
          name: "Enabled",
          description: "Whether abandoned checkout offers are enabled",
          required: true,
          type: "boolean"
        },
        {
          key: "variant_ids",
          name: "Variant IDs",
          description: "JSON array of product variant IDs to offer",
          required: false,
          type: "multi_line_text_field"
        },
        {
          key: "discount_code",
          name: "Discount Code",
          description: "Discount code to apply when a product is selected",
          required: false,
          type: "single_line_text_field"
        },
        {
          key: "regex_test",
          name: "Product Match Regex",
          description: "Regex pattern to test cart items (optional)",
          required: false,
          type: "single_line_text_field"
        },
        {
          key: "excluded_products",
          name: "Excluded Products Regex",
          description: "Regex pattern to exclude products (optional)",
          required: false,
          type: "single_line_text_field"
        },
        {
          key: "markets_config",
          name: "Markets Configuration",
          description: "JSON configuration for market restrictions and minimum cart values",
          required: false,
          type: "multi_line_text_field"
        }
      ]
    };

    const createResponse = await GraphQL.execute<CreateMetaobjectDefinitionMutation>(
      admin,
      CREATE_METAOBJECT_DEFINITION,
      {
        variables: {
          definition: metaobjectDefinitionInput
        }
      }
    );

    const userErrors = createResponse?.metaobjectDefinitionCreate?.userErrors;
    if (userErrors && userErrors.length > 0) {
      return { success: false, error: userErrors.map(e => e.message).join(', ') };
    }

    return {
      success: true,
      definitionId: createResponse?.metaobjectDefinitionCreate?.metaobjectDefinition?.id
    };
  } catch (error) {
    console.error("Error ensuring metaobject definition:", error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

/**
 * Ensures the metafield definitions exist for abandoned checkout configuration
 */
async function ensureMetafieldDefinition(admin: any) {
  try {
    // First ensure the metaobject definition exists
    const metaobjectResult = await ensureMetaobjectDefinition(admin);
    if (!metaobjectResult.success) {
      return { success: false, error: metaobjectResult.error };
    }

    // Check if the metaobject reference metafield definition already exists
    const definitionResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(
      admin,
      GET_METAFIELD_DEFINITION_BY_KEY,
      {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: METAFIELD_KEY,
          ownerType: MetafieldOwnerType.Shop
        }
      }
    );

    const existingDefinition = definitionResponse?.metafieldDefinitions?.edges?.[0]?.node;

    if (existingDefinition) {
      // Check if the existing definition is the correct type
      if (existingDefinition.type?.name !== 'metaobject_reference') {
        // Delete the old definition (it's probably a JSON type from before migration)
        const deleteResponse = await GraphQL.execute<DeleteMetafieldDefinitionMutation>(
          admin,
          DELETE_METAFIELD_DEFINITION,
          {
            variables: {
              id: existingDefinition.id,
              deleteAllAssociatedMetafields: true
            }
          }
        );

        const deleteErrors = deleteResponse?.metafieldDefinitionDelete?.userErrors;
        if (deleteErrors && deleteErrors.length > 0) {
          return { success: false, error: `Failed to delete old metafield definition: ${deleteErrors.map((e: any) => e.message).join(', ')}` };
        }
      }
    }

    // Create the metaobject reference metafield definition if it doesn't exist or was deleted
    if (!existingDefinition || existingDefinition.type?.name !== 'metaobject_reference') {
      const createResponse = await GraphQL.execute<CreateMetafieldDefinitionMutation>(
        admin,
        CREATE_METAFIELD_DEFINITION,
        {
          variables: {
            definition: {
              namespace: METAFIELD_NAMESPACE,
              key: METAFIELD_KEY,
              name: "Abandoned Checkout Configuration",
              description: "Reference to abandoned checkout configuration metaobject",
              ownerType: MetafieldOwnerType.Shop,
              type: "metaobject_reference",
              validations: [
                {
                  name: "metaobject_definition_id",
                  value: metaobjectResult.definitionId
                }
              ],
              access: {
                admin: MetafieldAdminAccessInput.MerchantReadWrite
              }
            }
          }
        }
      );

      const userErrors = createResponse?.metafieldDefinitionCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return { success: false, error: userErrors.map(e => e.message).join(', ') };
      }
    }

    // Check if the JSON metafield definition already exists
    const jsonDefinitionResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(
      admin,
      GET_METAFIELD_DEFINITION_BY_KEY,
      {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: METAFIELD_KEY_JSON,
          ownerType: MetafieldOwnerType.Shop
        }
      }
    );

    const existingJsonDefinition = jsonDefinitionResponse?.metafieldDefinitions?.edges?.[0]?.node;

    if (!existingJsonDefinition || existingJsonDefinition.type?.name !== 'json') {
      const createJsonResponse = await GraphQL.execute<CreateMetafieldDefinitionMutation>(
        admin,
        CREATE_METAFIELD_DEFINITION,
        {
          variables: {
            definition: {
              namespace: METAFIELD_NAMESPACE,
              key: METAFIELD_KEY_JSON,
              name: "Abandoned Checkout Configuration (JSON)",
              description: "JSON backup of abandoned checkout configuration data",
              ownerType: MetafieldOwnerType.Shop,
              type: "json",
              access: {
                admin: MetafieldAdminAccessInput.MerchantReadWrite
              }
            }
          }
        }
      );

      const jsonUserErrors = createJsonResponse?.metafieldDefinitionCreate?.userErrors;
      if (jsonUserErrors && jsonUserErrors.length > 0) {
        return { success: false, error: jsonUserErrors.map(e => e.message).join(', ') };
      }
    }

    return { success: true };
  } catch (error) {
    console.error("Error ensuring metafield definition:", error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

/**
 * Updates the shop metafields with abandoned checkout configuration using both metaobjects and JSON
 */
async function updateAbandonedCheckoutMetafield(admin: any, session: any, config: ShopSettings['abandonedCheckout']) {
  try {
    // Guard against undefined config
    if (!config) {
      return { success: false, error: "Configuration is required" };
    }

    // Ensure the metafield definitions exist
    const definitionResult = await ensureMetafieldDefinition(admin);
    if (!definitionResult.success) {
      return { success: false, error: definitionResult.error };
    }

    // Check if a metaobject already exists for this configuration
    let existingMetaobjectId: string | null = null;

    // Try to find existing metaobject by checking current shop metafield
    try {
      const currentMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: METAFIELD_KEY
        }
      });

      if (currentMetafieldResponse?.shop?.metafield?.value) {
        existingMetaobjectId = currentMetafieldResponse.shop.metafield.value;

        // Verify the metaobject still exists
        const metaobjectsResponse = await GraphQL.execute<GetMetaobjectsByTypeQuery>(
          admin,
          GET_METAOBJECTS_BY_TYPE,
          {
            variables: {
              type: METAOBJECT_TYPE,
              first: 10
            }
          }
        );

        const foundMetaobject = metaobjectsResponse?.metaobjects?.edges?.find(
          edge => edge.node.id === existingMetaobjectId
        );

        if (!foundMetaobject) {
          console.warn(`Referenced metaobject ${existingMetaobjectId} no longer exists, will create new one`);
          existingMetaobjectId = null;
        }
      }
    } catch (error) {
      console.warn("Failed to check existing metaobject:", error);
      existingMetaobjectId = null;
    }

    // Prepare metaobject fields
    const metaobjectFields = [
      {
        key: "title",
        value: `Abandoned Checkout Config - ${new Date().toLocaleString()}`
      },
      {
        key: "enabled",
        value: (config.enabled ?? false).toString()
      },
      {
        key: "variant_ids",
        value: JSON.stringify(config.variantIds || [])
      },
      {
        key: "discount_code",
        value: config.discountCode || ""
      },
      {
        key: "regex_test",
        value: config.regexTest || ""
      },
      {
        key: "excluded_products",
        value: config.excludedProducts || ""
      },
      {
        key: "markets_config",
        value: JSON.stringify(config.marketsConfig || [])
      }
    ];

    let metaobject;
    let metaobjectId: string;

    if (existingMetaobjectId) {
      // Update existing metaobject
      const updateResponse = await GraphQL.execute<UpdateMetaobjectMutation>(
        admin,
        UPDATE_METAOBJECT,
        {
          variables: {
            id: existingMetaobjectId,
            metaobject: {
              fields: metaobjectFields
            }
          }
        }
      );

      const updateErrors = updateResponse?.metaobjectUpdate?.userErrors;
      if (updateErrors && updateErrors.length > 0) {
        return { success: false, error: updateErrors.map(e => e.message).join(', ') };
      }

      metaobject = updateResponse?.metaobjectUpdate?.metaobject;
      metaobjectId = existingMetaobjectId;
    } else {
      // Create new metaobject
      const createResponse = await GraphQL.execute<CreateMetaobjectMutation>(
        admin,
        CREATE_METAOBJECT,
        {
          variables: {
            metaobject: {
              type: METAOBJECT_TYPE,
              fields: metaobjectFields,
              capabilities: {
                publishable: {
                  status: MetaobjectStatus.Active
                }
              }
            }
          }
        }
      );

      const createErrors = createResponse?.metaobjectCreate?.userErrors;
      if (createErrors && createErrors.length > 0) {
        return { success: false, error: createErrors.map(e => e.message).join(', ') };
      }

      metaobject = createResponse?.metaobjectCreate?.metaobject;
      metaobjectId = metaobject?.id || '';
    }

    if (!metaobject || !metaobjectId) {
      return { success: false, error: "Failed to create or update metaobject" };
    }

    // Get the dynamic shop ID
    const shopId = await getShopId(admin);

    // Prepare JSON configuration for the JSON metafield
    const jsonConfig = {
      enabled: config.enabled ?? false,
      variantIds: config.variantIds || [],
      discountCode: config.discountCode || "",
      regexTest: config.regexTest || "",
      excludedProducts: config.excludedProducts || "",
      marketsConfig: config.marketsConfig || [],
      metaobjectHandle: metaobject.handle,
      lastUpdated: new Date().toISOString(),
      metaobjectId: metaobjectId
    };

    // Set both metafields
    const setResponse = await GraphQL.execute<SetShopMetafieldMutation>(admin, SET_SHOP_METAFIELD, {
      variables: {
        metafields: [
          {
            namespace: METAFIELD_NAMESPACE,
            key: METAFIELD_KEY,
            type: "metaobject_reference",
            value: metaobjectId,
            ownerId: shopId
          },
          {
            namespace: METAFIELD_NAMESPACE,
            key: METAFIELD_KEY_JSON,
            type: "json",
            value: JSON.stringify(jsonConfig),
            ownerId: shopId
          }
        ]
      }
    });

    const metafieldUserErrors = setResponse?.metafieldsSet?.userErrors;
    if (metafieldUserErrors && metafieldUserErrors.length > 0) {
      return { success: false, error: metafieldUserErrors.map(e => e.message).join(', ') };
    }

    return {
      success: true,
      metafield: setResponse?.metafieldsSet?.metafields?.[0],
      jsonMetafield: setResponse?.metafieldsSet?.metafields?.[1],
      metaobject: metaobject,
      jsonConfig: jsonConfig,
      operation: existingMetaobjectId ? 'updated' : 'created'
    };

  } catch (error) {
    console.error("Error updating abandoned checkout metafields:", error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

const actionHandlers: ActionProcessor = {
  save_configuration: async ({ admin, session, input }) => {
    try {
      const {
        enabled,
        variantIds,
        discountCode,
        regexTest,
        excludedProducts,
        marketsConfig
      } = input;

      // No validation needed for discount code - it's optional

      // Parse variant IDs array
      let parsedVariantIds: string[] = [];
      try {
        parsedVariantIds = JSON.parse(variantIds || '[]').filter((id: string) => id && id.trim());
      } catch (error) {
        return createErrorResponse("Invalid variant IDs format");
      }

      if (parsedVariantIds.length === 0) {
        return createErrorResponse("At least one product variant is required");
      }

      // Parse markets configuration
      let marketsConfigArray: Array<{ iso: string; min_cart_value: number }> = [];
      try {
        marketsConfigArray = marketsConfig ? JSON.parse(marketsConfig) : [];

        // Validate each market configuration
        for (const market of marketsConfigArray) {
          if (!market.iso || typeof market.iso !== 'string' || market.iso.length !== 2) {
            return createErrorResponse("Each market must have a valid 2-character ISO code");
          }
          if (typeof market.min_cart_value !== 'number' || market.min_cart_value < 0) {
            return createErrorResponse("Each market must have a valid minimum cart value (0 or greater)");
          }
        }
      } catch (error) {
        return createErrorResponse("Invalid markets configuration format");
      }

      const config: AbandonedCheckoutConfig = {
        enabled: enabled === 'true',
        variantIds: parsedVariantIds,
        discountCode: discountCode?.trim() || undefined,
        regexTest: regexTest?.trim() || undefined,
        excludedProducts: excludedProducts?.trim() || undefined,
        marketsConfig: marketsConfigArray
      };

      // Save to shop settings (database)
      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: 'abandonedCheckout',
          sectionData: config
        }
      });

      if (result.success) {
        // Update the metafield with the configuration - this is crucial for the setup
        const metafieldResult = await updateAbandonedCheckoutMetafield(admin, session, config);

        if (!metafieldResult.success) {
          console.error("Failed to update metafield:", metafieldResult.error);
          return createErrorResponse(`Settings updated but failed to sync metaobject storage: ${metafieldResult.error}`);
        }

        return createSuccessResponse(
          {
            settings: result.data,
            metaobject: metafieldResult.metaobject,
            operation: metafieldResult.operation
          },
          `Abandoned checkout configuration saved successfully! Metaobject ${metafieldResult.operation}.`
        );
      } else {
        return createErrorResponse(result.message || "Failed to save configuration");
      }
    } catch (error) {
      console.error("Save configuration error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  reset_configuration: async ({ admin, session }) => {
    try {
      const resetConfig: AbandonedCheckoutConfig = {
        enabled: false,
        variantIds: [],
        discountCode: "",
        marketsConfig: []
      };

      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: 'abandonedCheckout',
          sectionData: resetConfig
        }
      });

      if (result.success) {
        // Update the metafield with the reset configuration
        const metafieldResult = await updateAbandonedCheckoutMetafield(admin, session, resetConfig);

        if (!metafieldResult.success) {
          console.error("Failed to update metafield during reset:", metafieldResult.error);
          return createErrorResponse(`Settings reset but failed to sync metaobject storage: ${metafieldResult.error}`);
        }

        return createSuccessResponse(
          {
            settings: result.data,
            metaobject: metafieldResult.metaobject,
            operation: metafieldResult.operation
          },
          `Abandoned checkout configuration reset successfully! Metaobject ${metafieldResult.operation}.`
        );
      } else {
        return createErrorResponse(result.message || "Failed to reset configuration");
      }
    } catch (error) {
      console.error("Reset configuration error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "abandoned-checkout-configure"
});

export default function AbandonedCheckoutConfigurePage() {
  const { setupStatus, settings, shopName, error } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();

  // Edit mode state
  const [isEditMode, setIsEditMode] = useState(!setupStatus.isConfigured);

  // Local state for form inputs
  const [enabled, setEnabled] = useState(setupStatus.config?.enabled?.toString() || 'false');
  const [variantIds, setVariantIds] = useState<string[]>(setupStatus.config?.variantIds || []);
  const [discountCode, setDiscountCode] = useState(setupStatus.config?.discountCode || '');
  const [regexTest, setRegexTest] = useState(setupStatus.config?.regexTest || '');
  const [excludedProducts, setExcludedProducts] = useState(setupStatus.config?.excludedProducts || '');
  const [marketsConfig, setMarketsConfig] = useState<Array<{ iso: string; min_cart_value: number }>>(
    setupStatus.config?.marketsConfig?.filter(market => market !== null) as Array<{ iso: string; min_cart_value: number }> || []
  );

  // Original values for cancel functionality
  const [originalValues] = useState({
    enabled: setupStatus.config?.enabled?.toString() || 'false',
    variantIds: setupStatus.config?.variantIds || [],
    discountCode: setupStatus.config?.discountCode || '',
    regexTest: setupStatus.config?.regexTest || '',
    excludedProducts: setupStatus.config?.excludedProducts || '',
    marketsConfig: setupStatus.config?.marketsConfig?.filter(market => market !== null) as Array<{ iso: string; min_cart_value: number }> || []
  });

  // Temporary state for adding new variants and markets
  const [newVariantId, setNewVariantId] = useState('');
  const [newMarketIso, setNewMarketIso] = useState('');
  const [newMarketMinCartValue, setNewMarketMinCartValue] = useState('0');

  const isSubmitting = navigation.state === "submitting";

  // Use hooks for toast notifications
  useActionToast(actionData);
  useLoaderToast(
    { error },
    "error",
    {
      errorMessage: error || "Failed to load setup data. Please refresh the page."
    }
  );

  const handleSaveConfiguration = () => {
    submit({
      action: 'save_configuration',
      enabled,
      variantIds: JSON.stringify(variantIds),
      discountCode,
      regexTest,
      excludedProducts,
      marketsConfig: JSON.stringify(marketsConfig)
    }, { method: 'POST' });
    setIsEditMode(false);
  };

  const handleResetConfiguration = () => {
    if (confirm('Are you sure you want to reset the abandoned checkout configuration?')) {
      submit({ action: 'reset_configuration' }, { method: 'POST' });
    }
  };

  const handleEditConfiguration = () => {
    setIsEditMode(true);
  };

  const handleCancelEdit = () => {
    // Revert all values to original
    setEnabled(originalValues.enabled);
    setVariantIds([...originalValues.variantIds]);
    setDiscountCode(originalValues.discountCode);
    setRegexTest(originalValues.regexTest);
    setExcludedProducts(originalValues.excludedProducts);
    setMarketsConfig([...originalValues.marketsConfig]);

    // Reset temporary form values
    setNewVariantId('');
    setNewMarketIso('');
    setNewMarketMinCartValue('0');

    setIsEditMode(false);
  };

  const handleAddVariant = () => {
    const variantId = newVariantId.trim();
    if (!variantId) {
      alert('Please enter a variant ID');
      return;
    }

    if (variantIds.includes(variantId)) {
      alert('This variant is already in the list');
      return;
    }

    if (variantIds.length >= 6) {
      alert('Maximum 6 variants allowed');
      return;
    }

    setVariantIds([...variantIds, variantId]);
    setNewVariantId('');
  };

  const handleRemoveVariant = (variantIdToRemove: string) => {
    setVariantIds(variantIds.filter(id => id !== variantIdToRemove));
  };

  // Markets config management functions
  const handleAddMarket = () => {
    const iso = newMarketIso.trim().toUpperCase();
    const minCartValue = parseFloat(newMarketMinCartValue);

    if (!iso || iso.length !== 2) {
      alert('Please enter a valid 2-character ISO code (e.g., US, CA, GB)');
      return;
    }

    if (isNaN(minCartValue) || minCartValue < 0) {
      alert('Please enter a valid minimum cart value (0 or greater)');
      return;
    }

    // Check if market already exists
    if (marketsConfig.some(market => market.iso === iso)) {
      alert('This market already exists in the configuration');
      return;
    }

    setMarketsConfig([...marketsConfig, { iso, min_cart_value: minCartValue }]);
    setNewMarketIso('');
    setNewMarketMinCartValue('0');
  };

  const handleRemoveMarket = (isoToRemove: string) => {
    setMarketsConfig(marketsConfig.filter(market => market.iso !== isoToRemove));
  };

  const getStatusBadge = () => {
    if (setupStatus.isConfigured) {
      return <Badge tone="success">Configured</Badge>;
    } else {
      return <Badge tone="critical">Not configured</Badge>;
    }
  };

  return (
    <Page
      backAction={{ content: "Abandoned Checkout", url: "/app/setup/abandoned-checkout" }}
      title="Configure Abandoned Checkout Offers"
      subtitle="Set up product offers and discounts for returning customers"
      secondaryActions={setupStatus.isConfigured ? [
        ...(!isEditMode ? [{
          content: "Edit Configuration",
          onAction: handleEditConfiguration,
          disabled: isSubmitting,
        }] : []),
        {
          content: "Reset Configuration",
          destructive: true,
          onAction: handleResetConfiguration,
          loading: isSubmitting && navigation.formData?.get("action") === "reset_configuration",
          disabled: isSubmitting,
        }
      ] : undefined}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            {/* Status Card */}
            <Card>
              <BlockStack gap="400">
                <InlineStack gap="200" align="space-between">
                  <Text as="h2" variant="headingSm">
                    Configuration Status
                  </Text>
                  {getStatusBadge()}
                </InlineStack>

                {setupStatus.isConfigured && (
                  <DescriptionList
                    items={[
                      {
                        term: "Enabled",
                        description: setupStatus.config?.enabled ? 'Yes' : 'No'
                      },
                      {
                        term: "Discount Code",
                        description: setupStatus.config?.discountCode || 'None (no discount applied)'
                      },
                      {
                        term: "Product Variants",
                        description: `${setupStatus.config?.variantIds?.length || 0} variants configured`
                      },
                      {
                        term: "Markets Configuration",
                        description: setupStatus.config?.marketsConfig && setupStatus.config.marketsConfig.length > 0
                          ? setupStatus.config.marketsConfig.filter(market => market !== null).map(market =>
                            `${market!.iso}: $${market!.min_cart_value > 0 ? market!.min_cart_value : 'No minimum'}`
                          ).join(', ')
                          : 'All markets (no restrictions)'
                      },
                      {
                        term: "Shop Metafields",
                        description: (
                          <BlockStack gap="100">
                            <Text as="span" tone={setupStatus.metafieldExists ? "success" : "critical"}>
                              {setupStatus.metafieldExists ? "✓" : "✗"} Metaobject Reference: {setupStatus.metafieldExists ? "Configured" : "Not synced"}
                            </Text>
                            <Text as="span" tone={setupStatus.jsonMetafieldExists ? "success" : "critical"}>
                              {setupStatus.jsonMetafieldExists ? "✓" : "✗"} JSON Backup: {setupStatus.jsonMetafieldExists ? "Configured" : "Not synced"}
                            </Text>
                          </BlockStack>
                        )
                      },
                      ...(setupStatus.metaobjectExists ? [
                        {
                          term: "Metaobject Definition",
                          description: setupStatus.metaobjectDefinitionExists ? (
                            <Text as="span" tone="success">✓ Available</Text>
                          ) : (
                            <Text as="span" tone="critical">Missing</Text>
                          )
                        },
                        {
                          term: "Metaobject ID",
                          description: setupStatus.metaobjectId || 'Not set'
                        }
                      ] : [])
                    ]}
                  />
                )}
              </BlockStack>
            </Card>

            {/* Metafields Status Banner */}
            {(setupStatus.metafieldExists || setupStatus.jsonMetafieldExists) && (
              <Card background="bg-surface-success">
                <BlockStack gap="300">
                  <InlineStack gap="200" align="space-between">
                    <Text as="h3" variant="headingSm" tone="success">
                      ✓ Shop Metafields Configured
                    </Text>
                    <Badge tone="success">Synced</Badge>
                  </InlineStack>
                  <Text as="p" variant="bodyMd">
                    Abandoned checkout configuration has been successfully stored in shop metafields using both metaobjects and JSON format. This provides flexibility for different integrations and ensures backward compatibility.
                  </Text>
                  <BlockStack gap="200">
                    {setupStatus.metafieldExists && (
                      <Text as="p" variant="bodySm" tone="subdued">
                        Metaobject Reference ID: {setupStatus.metaobjectId}
                      </Text>
                    )}
                    {setupStatus.jsonMetafieldExists && setupStatus.jsonMetafieldValue && (
                      <Text as="p" variant="bodySm" tone="subdued">
                        JSON Configuration: {setupStatus.jsonMetafieldValue.length} characters
                      </Text>
                    )}
                  </BlockStack>
                </BlockStack>
              </Card>
            )}

            <Divider />

            {/* Configuration Form */}
            {isEditMode && (
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingSm">
                    Configuration
                  </Text>

                  {/* Basic Settings */}
                  <BlockStack gap="300">
                    <Text as="h3" variant="headingXs">Basic Settings</Text>

                    <InlineStack gap="200">
                      <input
                        type="checkbox"
                        id="enabled"
                        checked={enabled === 'true'}
                        onChange={(e) => setEnabled(e.target.checked ? 'true' : 'false')}
                      />
                      <label htmlFor="enabled">
                        <Text as="span" variant="bodyMd">Enable abandoned checkout offers</Text>
                      </label>
                    </InlineStack>

                    <TextField
                      label="Discount Code (Optional)"
                      value={discountCode}
                      onChange={setDiscountCode}
                      helpText="Optional discount code that will be applied when a product is selected. Leave empty if no discount should be applied."
                      autoComplete="off"
                      placeholder="e.g., COMEBACK10"
                    />

                    <Text as="p" variant="bodyMd" tone="subdued">
                      The progress bar threshold is automatically determined by the minimum cart value configured for each market. When no markets are configured, no threshold is required.
                    </Text>
                  </BlockStack>

                  {/* Product Variants */}
                  <BlockStack gap="300">
                    <Text as="h3" variant="headingXs">Product Variants</Text>
                    <Text as="p" variant="bodyMd" tone="subdued">
                      Add product variants to offer as free items. Maximum 6 variants allowed.
                    </Text>

                    {/* Add new variant form */}
                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Text as="h5" variant="headingXs">Add Product Variant</Text>
                        <InlineStack gap="200">
                          <div style={{ flex: 1 }}>
                            <TextField
                              label="Variant ID"
                              value={newVariantId}
                              onChange={setNewVariantId}
                              placeholder="gid://shopify/ProductVariant/123456789"
                              autoComplete="off"
                            />
                          </div>
                        </InlineStack>
                        <InlineStack gap="200" align="end">
                          <Button
                            onClick={handleAddVariant}
                            disabled={!newVariantId.trim() || variantIds.length >= 6}
                          >
                            Add Variant
                          </Button>
                        </InlineStack>
                      </BlockStack>
                    </Card>

                    {/* Current variants list */}
                    {variantIds.length > 0 && (
                      <Card>
                        <BlockStack gap="300">
                          <Text as="h5" variant="headingXs">Configured Variants ({variantIds.length}/6)</Text>
                          <BlockStack gap="200">
                            {variantIds.map((variantId, index) => (
                              <InlineStack key={variantId} gap="200" align="space-between">
                                <Text as="p" variant="bodyMd">
                                  {index + 1}. {variantId}
                                </Text>
                                <Button
                                  size="micro"
                                  variant="plain"
                                  tone="critical"
                                  onClick={() => handleRemoveVariant(variantId)}
                                >
                                  Remove
                                </Button>
                              </InlineStack>
                            ))}
                          </BlockStack>
                        </BlockStack>
                      </Card>
                    )}
                  </BlockStack>

                  {/* Markets Configuration */}
                  <BlockStack gap="300">
                    <Text as="h3" variant="headingXs">Markets Configuration</Text>
                    <Text as="p" variant="bodyMd" tone="subdued">
                      Configure which markets can use abandoned checkout offers and set minimum cart values per market. Leave empty to allow all markets with no restrictions.
                    </Text>

                    {/* Add new market form */}
                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Text as="h5" variant="headingXs">Add Market</Text>
                        <InlineStack gap="200">
                          <div style={{ flex: 1 }}>
                            <TextField
                              label="Country ISO Code"
                              value={newMarketIso}
                              onChange={setNewMarketIso}
                              placeholder="e.g., US, CA, GB"
                              maxLength={2}
                              autoComplete="off"
                            />
                          </div>
                          <div style={{ flex: 1 }}>
                            <TextField
                              label="Min Cart Value"
                              type="number"
                              value={newMarketMinCartValue}
                              onChange={setNewMarketMinCartValue}
                              min={0}
                              step={0.01}
                              helpText="0 = no minimum (in market currency)"
                              autoComplete="off"
                            />
                          </div>
                        </InlineStack>
                        <InlineStack gap="200" align="end">
                          <Button
                            onClick={handleAddMarket}
                            disabled={!newMarketIso.trim()}
                          >
                            Add Market
                          </Button>
                        </InlineStack>
                      </BlockStack>
                    </Card>

                    {/* Current markets list */}
                    {marketsConfig.length > 0 && (
                      <Card>
                        <BlockStack gap="300">
                          <Text as="h5" variant="headingXs">Configured Markets</Text>
                          <BlockStack gap="200">
                            {marketsConfig.map((market, index) => (
                              <InlineStack key={market.iso} gap="200" align="space-between">
                                <Text as="p" variant="bodyMd">
                                  <strong>{market.iso}</strong>: ${market.min_cart_value > 0 ? market.min_cart_value : 'No minimum'}
                                </Text>
                                <Button
                                  size="micro"
                                  variant="plain"
                                  tone="critical"
                                  onClick={() => handleRemoveMarket(market.iso)}
                                >
                                  Remove
                                </Button>
                              </InlineStack>
                            ))}
                          </BlockStack>
                        </BlockStack>
                      </Card>
                    )}
                  </BlockStack>

                  {/* Advanced Settings */}
                  <BlockStack gap="300">
                    <Text as="h3" variant="headingXs">Advanced Settings</Text>

                    <TextField
                      label="Product Match Regex"
                      value={regexTest}
                      onChange={setRegexTest}
                      helpText="Regex pattern to test cart items (optional). Offer only shows if cart contains matching products."
                      autoComplete="off"
                    />

                    <TextField
                      label="Excluded Products Regex"
                      value={excludedProducts}
                      onChange={setExcludedProducts}
                      helpText="Regex pattern to exclude products from the offer (optional)"
                      autoComplete="off"
                    />
                  </BlockStack>

                  <InlineStack gap="200">
                    <Button
                      variant="primary"
                      loading={isSubmitting && navigation.formData?.get("action") === "save_configuration"}
                      disabled={isSubmitting || variantIds.length === 0}
                      onClick={handleSaveConfiguration}
                    >
                      Save Configuration
                    </Button>
                    <Button
                      onClick={handleCancelEdit}
                      disabled={isSubmitting}
                    >
                      Cancel
                    </Button>
                  </InlineStack>
                </BlockStack>
              </Card>
            )}

            {/* Information Card */}
            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingSm">
                  About Abandoned Checkout Offers
                </Text>
                <Text as="p" variant="bodyMd">
                  This feature allows you to offer free products to customers who have abandoned their checkout and return to complete their purchase. The offer is available by default to all markets unless market restrictions are configured.
                </Text>

                <Text as="h4" variant="headingXs">
                  How it works:
                </Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodyMd">
                    <strong>1. Detection:</strong> The checkout UI extension detects when a customer has the ABANDONED_CHECKOUT_QUALIFIED attribute set to true.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>2. Market Check:</strong> If markets are configured, the system checks if the customer's location is allowed and if their cart total is within market limits.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>3. Product Selection:</strong> The customer can choose one free product from the configured variants.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>4. Discount Application:</strong> When a product is selected, the discount function automatically applies the specified discount code (if configured).
                  </Text>
                </BlockStack>

                <Text as="h4" variant="headingXs">
                  Market Configuration:
                </Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodyMd">
                    <strong>No Markets Configured:</strong> Offer is available to all customers worldwide with no restrictions.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>Markets Configured:</strong> Offer is only available to customers in specified markets, with minimum cart value requirements per market.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>Min Cart Value:</strong> Set to 0 for no minimum, or specify a minimum cart value required in the market's local currency.
                  </Text>
                </BlockStack>

                <Text as="h4" variant="headingXs">
                  Configuration Storage:
                </Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodyMd">
                    <strong>Database Storage:</strong> Configuration is saved to the shop settings in the database for internal app operations.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>Metaobject Storage:</strong> Structured data stored in Shopify metaobjects with typed fields for variant IDs, discount codes, and market settings.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>JSON Backup:</strong> Complete configuration backup in JSON metafield for compatibility and external integrations.
                  </Text>
                </BlockStack>

                <Text as="p" variant="bodyMd" tone="subdued">
                  Configuration data is automatically stored using dual metafield approach: structured metaobjects with proper field validation (namespace: "$app:tmr_app", key: "abandoned_checkout_config"), and JSON backup for compatibility (key: "abandoned_checkout_config_json"). This provides type-safe access for checkout extensions while maintaining flexibility and future extensibility.
                </Text>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
} 