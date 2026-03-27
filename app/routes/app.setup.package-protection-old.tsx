import type { LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useSubmit, useNavigation } from "@remix-run/react";
import { Card, Layout, Page, BlockStack, InlineStack, Button, Text, Divider, RadioButton, TextField, Badge, DescriptionList, Link, } from '@shopify/polaris';
import { useState } from 'react';
import { authenticate } from "../shopify.server";
import { getShopSettings } from "../utils.server";
import { settingsActions } from "../utils/shop-setings.server";
import { GID, type ShopSettings } from "../types/Utils";
import { useActionToast } from "../hooks/useActionToast";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { GET_SHOP_METAFIELD, SET_SHOP_METAFIELD, CREATE_METAFIELD_DEFINITION, DELETE_METAFIELD_DEFINITION, GET_METAFIELD_DEFINITION_BY_KEY, CREATE_METAOBJECT_DEFINITION, CREATE_METAOBJECT, UPDATE_METAOBJECT, GET_METAOBJECT_DEFINITION_BY_TYPE, GET_METAOBJECTS_BY_TYPE, SEARCH_PRODUCTS, PRODUCT_SET, GET_SHOP, PRODUCT_PUBLISH, GET_PUBLICATIONS } from "../graphql/admin";
import { GraphQL } from "../utils.server";
import { ProductStatus, ProductVariantInventoryPolicy, MetafieldOwnerType, MetafieldAdminAccessInput, MetaobjectStorefrontAccess, MetaobjectDefinitionCreateInput, MetaobjectStatus, FileContentType, ProductSetInput, ProductVariantSetInput } from "../types/codegen/admin/admin.types";
import type { SearchProductsQuery, ProductSetMutation, ProductPublishMutation, GetPublicationsQuery, GetShopMetafieldQuery, SetShopMetafieldMutation, CreateMetafieldDefinitionMutation, DeleteMetafieldDefinitionMutation, GetMetafieldDefinitionByKeyQuery, GetShopQuery, CreateMetaobjectDefinitionMutation, CreateMetaobjectMutation, UpdateMetaobjectMutation, GetMetaobjectDefinitionByTypeQuery, GetMetaobjectsByTypeQuery, CreateMetaobjectDefinitionMutationVariables, CreateMetaobjectMutationVariables, ProductSetMutationVariables } from "../types/codegen/admin/admin.generated";
import { renderShopifyId } from "../utils";

interface SetupStatus {
  isConfigured: boolean;
  implementationType: 'plus' | 'standard' | null;
  productExists: boolean;
  productId: string | null;
  variantId: string | null;
  protectionPercentage: number;
  marketsConfig: Array<{
    iso: string;
    maxOrderValue: number;
  }>;
  metafieldExists: boolean;
  metafieldValue: string | null;
  jsonMetafieldExists: boolean;
  jsonMetafieldValue: string | null;
  metaobjectDefinitionExists: boolean;
  metaobjectExists: boolean;
  metaobjectId: string | null;
  metaobjectData: any;
  standardConfig?: {
    minPrice: number;
    maxPrice: number;
    variantCount: number;
  };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const settings = await getShopSettings(session.shop);

  try {
    // Check if package protection is configured
    const packageProtection = settings?.packageProtection;
    const isConfigured = Boolean(packageProtection?.enabled && packageProtection?.productId);

    // Verify if the product still exists in Shopify (if we have a productId)
    let productExists = false;

    if (packageProtection?.productId) {
      // If we have a product ID, verify it still exists regardless of enabled state
      try {
        const searchResponse = await GraphQL.execute<SearchProductsQuery>(admin, SEARCH_PRODUCTS, {
          variables: {
            query: `id:${renderShopifyId(packageProtection.productId, GID.PRODUCT).id}`,
            first: 1
          }
        });

        if (searchResponse?.products?.edges?.length > 0) {
          productExists = true;
        }
      } catch (error) {
        console.warn("Failed to verify existing product:", error);
      }
    }

    // Check for the package protection metafields and metaobject
    let metafieldExists = false;
    let metafieldValue: string | null = null;
    let jsonMetafieldExists = false;
    let jsonMetafieldValue: string | null = null;
    let metaobjectDefinitionExists = false;
    let metaobjectExists = false;
    let metaobjectId: string | null = null;
    let metaobjectData: any = null;
    let marketsConfig = packageProtection?.marketsConfig || [];

    try {
      // Check if metaobject definition exists
      const metaobjectDefinitionResponse = await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(admin, GET_METAOBJECT_DEFINITION_BY_TYPE, {
        variables: {
          type: METAOBJECT_TYPE
        }
      });

      metaobjectDefinitionExists = !!metaobjectDefinitionResponse?.metaobjectDefinitionByType;

      // Check for the package protection metafield (metaobject reference)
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

      // Check for the package protection JSON metafield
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
      implementationType: packageProtection?.implementationType || null,
      productExists,
      productId: packageProtection?.productId || null,
      variantId: packageProtection?.variantId || null,
      protectionPercentage: packageProtection?.protectionPercentage || 0,
      marketsConfig,
      metafieldExists,
      metafieldValue,
      jsonMetafieldExists,
      jsonMetafieldValue,
      metaobjectDefinitionExists,
      metaobjectExists,
      metaobjectId,
      metaobjectData,
      standardConfig: packageProtection?.standardConfig ? {
        minPrice: packageProtection.standardConfig.minPrice || 0,
        maxPrice: packageProtection.standardConfig.maxPrice || 0,
        variantCount: packageProtection.standardConfig.variantCount || 0,
      } : undefined,
    };

    return {
      setupStatus,
      settings,
      shopName: session.shop.split('.').at(0),
      error: null
    };
  } catch (error) {
    console.error("Failed to load package protection setup:", error);
    return {
      setupStatus: {
        isConfigured: false,
        implementationType: null,
        productExists: false,
        productId: null,
        variantId: null,
        protectionPercentage: 0,
        marketsConfig: [],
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

// Helper functions for metafield operations
const METAFIELD_NAMESPACE = "$app:tmr_app";
const METAFIELD_KEY = "package_protection_config";
const METAFIELD_KEY_JSON = "package_protection_config_json";
const METAOBJECT_TYPE = "package_protection_config";

/**
 * Helper function to get the current shop's ID
 */
async function getShopId(admin: any): Promise<string> {
  const shopResponse = await GraphQL.execute<GetShopQuery>(admin, GET_SHOP);
  return shopResponse.shop.id;
}

/**
 * Helper function to get the online store publication ID
 */
async function getOnlineStorePublicationId(admin: any): Promise<string | null> {
  try {
    const publicationsResponse = await GraphQL.execute<GetPublicationsQuery>(admin, GET_PUBLICATIONS, {
      variables: { first: 20 }
    });

    // Look for the online store publication by name
    const onlineStorePublication = publicationsResponse?.publications?.edges?.find(edge => {
      const publication = edge.node;

      // Look for "Online Store" in the publication name
      if (publication.name?.toLowerCase() === 'online store') {
        return true;
      }

      // Some stores might have different naming conventions for the online store
      if (publication.name?.toLowerCase().includes('online store') ||
        publication.name?.toLowerCase().includes('web store') ||
        publication.name?.toLowerCase().includes('website')) {
        return true;
      }

      return false;
    });

    if (onlineStorePublication) {
      return onlineStorePublication.node.id;
    }

    // If no specific online store found, return null
    return null;
  } catch (error) {
    console.error('Error getting online store publication ID:', error);
    return null;
  }
}

/**
 * Ensures the metaobject definition exists for package protection configuration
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
      name: "Package Protection Configuration",
      description: "Configuration data for package protection setup including product references, implementation type, and settings",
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
          description: "Whether package protection is enabled",
          required: true,
          type: "boolean"
        },
        {
          key: "implementation_type",
          name: "Implementation Type",
          description: "Type of implementation: plus or standard",
          required: true,
          type: "single_line_text_field",
          validations: [
            {
              name: "choices",
              value: JSON.stringify(["plus", "standard"])
            }
          ]
        },
        {
          key: "protection_product",
          name: "Protection Product",
          description: "Reference to the protection product",
          required: false,
          type: "product_reference"
        },
        {
          key: "protection_variant",
          name: "Protection Variant",
          description: "Reference to the default protection variant (for Plus)",
          required: false,
          type: "variant_reference"
        },
        {
          key: "protection_percentage",
          name: "Protection Percentage",
          description: "Percentage used for protection calculations",
          required: true,
          type: "number_decimal",
          validations: [
            {
              name: "min",
              value: "0"
            },
            {
              name: "max",
              value: "100"
            }
          ]
        },
        {
          key: "standard_min_price",
          name: "Standard Min Price",
          description: "Minimum price for standard implementation",
          required: false,
          type: "money"
        },
        {
          key: "standard_max_price",
          name: "Standard Max Price",
          description: "Maximum price for standard implementation",
          required: false,
          type: "money"
        },
        {
          key: "standard_variant_count",
          name: "Standard Variant Count",
          description: "Number of variants for standard implementation",
          required: false,
          type: "number_integer"
        },
        {
          key: "markets_config",
          name: "Markets Config",
          description: "JSON configuration for markets with ISO codes and max order values per market",
          required: false,
          type: "json"
        }
      ]
    };

    const createResponse = await GraphQL.execute<CreateMetaobjectDefinitionMutation, CreateMetaobjectDefinitionMutationVariables>(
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
 * Ensures the metafield definitions exist for package protection configuration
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
              name: "Package Protection Configuration",
              description: "Reference to package protection configuration metaobject",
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
      // Create the JSON metafield definition
      const createJsonResponse = await GraphQL.execute<CreateMetafieldDefinitionMutation>(
        admin,
        CREATE_METAFIELD_DEFINITION,
        {
          variables: {
            definition: {
              namespace: METAFIELD_NAMESPACE,
              key: METAFIELD_KEY_JSON,
              name: "Package Protection Configuration (JSON)",
              description: "JSON backup of package protection configuration for compatibility",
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

    return {
      success: true,
      definitionId: metaobjectResult.definitionId
    };

  } catch (error) {
    console.error("Error ensuring metafield definitions:", error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

/**
 * Updates the shop metafields with package protection configuration using both metaobjects and JSON
 */
async function updateShippingProtectionMetafield(admin: any, session: any, config: ShopSettings['packageProtection']) {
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
        value: `Package Protection Config - ${new Date().toLocaleString()}`
      },
      {
        key: "enabled",
        value: (config.enabled ?? false).toString()
      },
      {
        key: "implementation_type",
        value: config.implementationType || "plus"
      },
      {
        key: "protection_percentage",
        value: (config.protectionPercentage ?? 0).toString()
      }
    ];

    // Add markets configuration (always include, even if empty array)
    metaobjectFields.push({
      key: "markets_config",
      value: JSON.stringify(config.marketsConfig || [])
    });

    // Add product reference if available and verify it exists
    if (config.productId) {
      try {
        const productVerification = await GraphQL.execute<SearchProductsQuery>(admin, SEARCH_PRODUCTS, {
          variables: {
            query: `id:${renderShopifyId(config.productId, GID.PRODUCT).id}`,
            first: 1
          }
        });

        if (productVerification?.products?.edges?.length > 0) {
          metaobjectFields.push({
            key: "protection_product",
            value: config.productId
          });

          // Add variant reference if available and verify it exists (for Plus implementation)
          if (config.variantId) {
            const product = productVerification.products.edges[0].node;
            const variantExists = product.variants?.edges?.some(edge => edge.node.id === config.variantId);

            if (variantExists) {
              metaobjectFields.push({
                key: "protection_variant",
                value: config.variantId
              });
            } else {
              console.warn(`Variant ${config.variantId} no longer exists, skipping variant reference`);
            }
          }
        } else {
          console.warn(`Product ${config.productId} no longer exists, skipping product and variant references`);
        }
      } catch (error) {
        console.warn("Failed to verify product/variant existence:", error);
        // Continue without adding product/variant references
      }
    }

    // Add standard configuration fields if available
    if (config.standardConfig) {
      // Get shop currency for money field formatting - Shopify money fields require JSON format
      const shopResponse = await GraphQL.execute<GetShopQuery>(admin, GET_SHOP);
      const shopCurrency = shopResponse?.shop?.currencyCode || 'USD';

      metaobjectFields.push(
        {
          key: "standard_min_price",
          value: JSON.stringify({
            amount: (config.standardConfig.minPrice ?? 0).toString(),
            currency_code: shopCurrency
          })
        },
        {
          key: "standard_max_price",
          value: JSON.stringify({
            amount: (config.standardConfig.maxPrice ?? 0).toString(),
            currency_code: shopCurrency
          })
        },
        {
          key: "standard_variant_count",
          value: (config.standardConfig.variantCount ?? 0).toString()
        }
      );
    }

    let metaobjectId: string;
    let metaobject: any;

    if (existingMetaobjectId) {
      // Update existing metaobject
      const metaobjectResponse = await GraphQL.execute<UpdateMetaobjectMutation>(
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

      const userErrors = metaobjectResponse?.metaobjectUpdate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return { success: false, error: userErrors.map(e => e.message).join(', ') };
      }

      metaobject = metaobjectResponse?.metaobjectUpdate?.metaobject;
      if (!metaobject?.id) {
        return { success: false, error: "Failed to update metaobject" };
      }
      metaobjectId = metaobject.id;
    } else {
      // Create new metaobject
      const metaobjectResponse = await GraphQL.execute<CreateMetaobjectMutation, CreateMetaobjectMutationVariables>(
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

      const userErrors = metaobjectResponse?.metaobjectCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return { success: false, error: userErrors.map(e => e.message).join(', ') };
      }

      metaobject = metaobjectResponse?.metaobjectCreate?.metaobject;
      if (!metaobject?.id) {
        return { success: false, error: "Failed to create metaobject" };
      }
      metaobjectId = metaobject.id;
    }

    // Get the dynamic shop ID
    const shopId = await getShopId(admin);

    // Prepare JSON configuration for the JSON metafield
    const jsonConfig = {
      enabled: config.enabled ?? false,
      implementationType: config.implementationType || "plus",
      productId: config.productId || null,
      variantId: config.variantId || null,
      protectionPercentage: config.protectionPercentage ?? 0,
      marketsConfig: config.marketsConfig || [],
      standardConfig: config.standardConfig || null,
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
    console.error("Error updating package protection metafields:", error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

function parseMarketsConfig(marketsConfigString: string): Array<{ iso: string; maxOrderValue: number }> {
  try {
    return JSON.parse(marketsConfigString);
  } catch {
    return [];
  }
}

const actionHandlers: ActionProcessor = {
  /**
   * Creates a package protection product for Shopify Plus merchants
   */
  create_plus_product: async ({ admin, session, input }) => {
    try {
      const { protectionPercentage, marketsConfig } = input;

      // Validate input
      const percentage = parseFloat(protectionPercentage);

      if (isNaN(percentage) || percentage < 0 || percentage > 100) {
        return createErrorResponse("Protection percentage must be between 0 and 100");
      }

      // Parse the markets configuration
      let marketsConfigArray: Array<{ iso: string; maxOrderValue: number }> = [];
      try {
        marketsConfigArray = marketsConfig ? parseMarketsConfig(marketsConfig) : [];

        // Validate each market configuration
        for (const market of marketsConfigArray) {
          if (!market.iso || typeof market.iso !== 'string' || market.iso.length !== 2) {
            return createErrorResponse("Each market must have a valid 2-character ISO code");
          }
          if (typeof market.maxOrderValue !== 'number' || market.maxOrderValue < 0) {
            return createErrorResponse("Each market must have a valid max order value (0 or greater)");
          }
        }
      } catch (error) {
        return createErrorResponse("Invalid markets configuration format");
      }

      // Create the product with a single variant using the same approach as standard
      const variants: ProductVariantSetInput[] = [
        {
          price: "0.00",
          taxable: false,
          inventoryPolicy: ProductVariantInventoryPolicy.Continue,
          inventoryItem: {
            requiresShipping: false,
            tracked: false
          },
          optionValues: [
            {
              optionName: "Protection Level",
              name: "Default Title"
            }
          ],
        }
      ];

      const productSetInput: ProductSetInput = {
        title: "Package Protection",
        productType: "Insurance",
        vendor: "TMR Protection",
        tags: ["package-protection", "package-protection-plus"],
        status: ProductStatus.Active,
        productOptions: [
          {
            name: "Protection Level",
            values: [
              {
                name: "Default Title"
              }
            ]
          }
        ],
        variants,
        files: [
          {
            originalSource: `${process.env.SHOPIFY_APP_URL}/package-protection-logo.png`,
            alt: "Package Protection Logo",
            contentType: FileContentType.Image,
            filename: "package-protection-logo.png"
          }
        ],
        metafields: [
          {
            namespace: "seo",
            key: "hidden",
            type: "number_integer",
            value: "1"
          }
        ]
      };

      const response = await GraphQL.execute<ProductSetMutation, ProductSetMutationVariables>(admin, PRODUCT_SET, {
        variables: { input: productSetInput }
      });

      const userErrors = response?.productSet?.userErrors;
      if (userErrors && userErrors.length > 0) {
        const errorMessages = userErrors.map((error: any) => error.message).join(', ');
        return createErrorResponse(`Failed to create product: ${errorMessages}`);
      }

      const createdProduct = response?.productSet?.product;
      if (!createdProduct?.id) {
        return createErrorResponse("Product was not created successfully");
      }

      // Publish the product to the online store - this is critical for the operation
      // First get the online store publication ID
      const onlineStorePublicationId = await getOnlineStorePublicationId(admin);
      if (!onlineStorePublicationId) {
        return createErrorResponse("Product created but could not find online store publication ID for publishing");
      }

      const publishResponse = await GraphQL.execute<ProductPublishMutation>(
        admin,
        PRODUCT_PUBLISH,
        {
          variables: {
            id: createdProduct.id,
            input: [{ publicationId: onlineStorePublicationId }]
          }
        }
      );

      const publishErrors = publishResponse?.publishablePublish?.userErrors;
      if (publishErrors && publishErrors.length > 0) {
        const errorMessages = publishErrors.map((e: any) => e.message).join(', ');
        return createErrorResponse(`Product created but failed to publish to online store: ${errorMessages}`);
      }

      // If no errors occurred, the publishing was successful

      // Get the default variant ID for Plus products
      const defaultVariantId = createdProduct.variants?.edges?.[0]?.node?.id || null;

      // Save the configuration
      const packageProtectionSettings: ShopSettings['packageProtection'] = {
        enabled: true,
        implementationType: 'plus',
        productId: createdProduct.id,
        variantId: defaultVariantId,
        protectionPercentage: percentage,
        marketsConfig: marketsConfigArray,
      };

      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: 'packageProtection',
          sectionData: packageProtectionSettings
        }
      });

      if (result.success) {
        // Update the metafield with the configuration - this is crucial for the setup
        const metafieldResult = await updateShippingProtectionMetafield(admin, session, packageProtectionSettings);

        if (!metafieldResult.success) {
          console.error("Failed to update metafield:", metafieldResult.error);
          return createErrorResponse(`Product created but failed to configure metaobject storage: ${metafieldResult.error}`);
        }

        return createSuccessResponse(
          {
            product: createdProduct,
            settings: result.data,
            metaobject: metafieldResult.metaobject,
            operation: metafieldResult.operation
          },
          `Package Protection product created and published to online store successfully for Shopify Plus! Metaobject ${metafieldResult.operation}.`
        );
      } else {
        return createErrorResponse(result.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Create plus product error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Creates a package protection product for standard merchants
   */
  create_standard_product: async ({ admin, session, input }) => {
    try {
      const { minPrice, maxPrice, variantCount, protectionPercentage, marketsConfig } = input;

      // Validate inputs
      const min = parseFloat(minPrice);
      const max = parseFloat(maxPrice);
      const count = parseInt(variantCount);
      const percentage = parseFloat(protectionPercentage);

      if (isNaN(min) || isNaN(max) || isNaN(count) || isNaN(percentage)) {
        return createErrorResponse("Please provide valid numeric values for all fields");
      }

      if (min >= max) {
        return createErrorResponse("Maximum price must be greater than minimum price");
      }

      if (count < 2 || count > 100) {
        return createErrorResponse("Variant count must be between 2 and 100");
      }

      if (percentage < 0 || percentage > 100) {
        return createErrorResponse("Protection percentage must be between 0 and 100");
      }

      // Parse the markets configuration
      let marketsConfigArray: Array<{ iso: string; maxOrderValue: number }> = [];
      try {
        marketsConfigArray = marketsConfig ? parseMarketsConfig(marketsConfig) : [];

        // Validate each market configuration
        for (const market of marketsConfigArray) {
          if (!market.iso || typeof market.iso !== 'string' || market.iso.length !== 2) {
            return createErrorResponse("Each market must have a valid 2-character ISO code");
          }
          if (typeof market.maxOrderValue !== 'number' || market.maxOrderValue < 0) {
            return createErrorResponse("Each market must have a valid max order value (0 or greater)");
          }
        }
      } catch (error) {
        return createErrorResponse("Invalid markets configuration format");
      }

      // Calculate variant prices
      const priceStep = (max - min) / (count - 1);
      const variants = [];

      for (let i = 0; i < count; i++) {
        const price = (min + (priceStep * i)).toFixed(2);
        variants.push({
          price,
          taxable: false,
          inventoryPolicy: ProductVariantInventoryPolicy.Continue,
          inventoryItem: {
            requiresShipping: false,
            tracked: false
          },
          optionValues: [
            {
              optionName: "Protection Level",
              name: `Level ${i + 1}`
            }
          ],
        });
      }

      // Create the product with all variants using productSet
      const productSetInput = {
        title: "Package Protection",
        productType: "Insurance",
        vendor: "TMR Protection",
        tags: ["package-protection", "package-protection-standard"],
        status: ProductStatus.Active,
        productOptions: [
          {
            name: "Protection Level",
            values: Array.from({ length: count }, (_, i) => ({
              name: `Level ${i + 1}`
            }))
          }
        ],
        variants,
        files: [
          {
            originalSource: `${process.env.SHOPIFY_APP_URL}/package-protection-logo.png`,
            alt: "Package Protection Logo",
            contentType: FileContentType.Image,
            filename: "package-protection-logo.png"
          }
        ],
        metafields: [
          {
            namespace: "seo",
            key: "hidden",
            type: "number_integer",
            value: "1"
          }
        ]
      };

      const response = await GraphQL.execute<ProductSetMutation, ProductSetMutationVariables>(admin, PRODUCT_SET, {
        variables: { input: productSetInput }
      });

      const userErrors = response?.productSet?.userErrors;
      if (userErrors && userErrors.length > 0) {
        const errorMessages = userErrors.map((error: any) => error.message).join(', ');
        return createErrorResponse(`Failed to create product: ${errorMessages}`);
      }

      const createdProduct = response?.productSet?.product;
      if (!createdProduct?.id) {
        return createErrorResponse("Product was not created successfully");
      }

      // Publish the product to the online store - this is critical for the operation
      // First get the online store publication ID
      const onlineStorePublicationId = await getOnlineStorePublicationId(admin);
      if (!onlineStorePublicationId) {
        return createErrorResponse("Product created but could not find online store publication ID for publishing");
      }

      const publishResponse = await GraphQL.execute<ProductPublishMutation>(
        admin,
        PRODUCT_PUBLISH,
        {
          variables: {
            id: createdProduct.id,
            input: [{ publicationId: onlineStorePublicationId }]
          }
        }
      );

      const publishErrors = publishResponse?.publishablePublish?.userErrors;
      if (publishErrors && publishErrors.length > 0) {
        const errorMessages = publishErrors.map((e: any) => e.message).join(', ');
        return createErrorResponse(`Product created but failed to publish to online store: ${errorMessages}`);
      }

      // Save the configuration
      const packageProtectionSettings: ShopSettings['packageProtection'] = {
        enabled: true,
        implementationType: 'standard',
        productId: createdProduct.id,
        protectionPercentage: percentage,
        marketsConfig: marketsConfigArray,
        standardConfig: {
          minPrice: min,
          maxPrice: max,
          variantCount: count,
        },
      };

      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: 'packageProtection',
          sectionData: packageProtectionSettings
        }
      });

      if (result.success) {
        // Update the metafield with the configuration - this is crucial for the setup
        const metafieldResult = await updateShippingProtectionMetafield(admin, session, packageProtectionSettings);

        if (!metafieldResult.success) {
          console.error("Failed to update metafield:", metafieldResult.error);
          return createErrorResponse(`Product created but failed to configure metaobject storage: ${metafieldResult.error}`);
        }

        return createSuccessResponse(
          {
            product: createdProduct,
            settings: result.data,
            metaobject: metafieldResult.metaobject,
            operation: metafieldResult.operation
          },
          `Package Protection product created and published to online store successfully with ${count} variants! Metaobject ${metafieldResult.operation}.`
        );
      } else {
        return createErrorResponse(result.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Create standard product error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Updates package protection settings
   */
  update_settings: async ({ admin, session, input }) => {
    try {
      const { protectionPercentage, marketsConfig } = input;
      const percentage = parseFloat(protectionPercentage);

      if (isNaN(percentage) || percentage < 0 || percentage > 100) {
        return createErrorResponse("Protection percentage must be between 0 and 100");
      }

      // Parse the markets configuration
      let marketsConfigArray: Array<{ iso: string; maxOrderValue: number }> = [];
      try {
        marketsConfigArray = marketsConfig ? parseMarketsConfig(marketsConfig) : [];

        // Validate each market configuration
        for (const market of marketsConfigArray) {
          if (!market.iso || typeof market.iso !== 'string' || market.iso.length !== 2) {
            return createErrorResponse("Each market must have a valid 2-character ISO code");
          }
          if (typeof market.maxOrderValue !== 'number' || market.maxOrderValue < 0) {
            return createErrorResponse("Each market must have a valid max order value (0 or greater)");
          }
        }
      } catch (error) {
        return createErrorResponse("Invalid markets configuration format");
      }

      const settings = await getShopSettings(session.shop);
      const currentShippingProtection = settings?.packageProtection || {};

      const updatedSettings: ShopSettings['packageProtection'] = {
        ...currentShippingProtection,
        protectionPercentage: percentage,
        marketsConfig: marketsConfigArray,
      };

      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: 'packageProtection',
          sectionData: updatedSettings
        }
      });

      if (result.success) {
        // Update the metafield with the configuration - this is crucial for the setup
        const metafieldResult = await updateShippingProtectionMetafield(admin, session, updatedSettings);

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
          `Package protection settings updated successfully! Metaobject ${metafieldResult.operation}.`
        );
      } else {
        return createErrorResponse(result.message || "Failed to update settings");
      }
    } catch (error) {
      console.error("Update settings error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },



  /**
   * Resets package protection configuration
   */
  reset_configuration: async ({ admin, session }) => {
    try {
      const resetSettings: ShopSettings['packageProtection'] = {
        enabled: false,
        implementationType: undefined,
        productId: null,
        protectionPercentage: 0,
        marketsConfig: [],
        standardConfig: undefined,
      };

      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: 'packageProtection',
          sectionData: resetSettings
        }
      });

      if (result.success) {
        // Update the metafield to reflect the reset state - this is crucial for consistency
        const metafieldResult = await updateShippingProtectionMetafield(admin, session, resetSettings);

        if (!metafieldResult.success) {
          console.error("Failed to update metafield during reset:", metafieldResult.error);
          return createErrorResponse(`Configuration reset but failed to sync metaobject storage: ${metafieldResult.error}`);
        }

        return createSuccessResponse(
          {
            settings: result.data,
            metaobject: metafieldResult.metaobject,
            operation: metafieldResult.operation
          },
          `Package protection configuration reset successfully! Metaobject ${metafieldResult.operation}.`
        );
      } else {
        return createErrorResponse(result.message || "Failed to reset configuration");
      }
    } catch (error) {
      console.error("Reset configuration error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Removes the package protection metafield
   */
  remove_metafield: async ({ admin, session }) => {
    try {
      // Disable the configuration and sync to metaobject storage
      const resetSettings: ShopSettings['packageProtection'] = {
        enabled: false,
        implementationType: undefined,
        productId: null,
        protectionPercentage: 0,
        marketsConfig: [],
        standardConfig: undefined,
      };

      // Update the metafield to reflect the disabled state - this is crucial
      const metafieldResult = await updateShippingProtectionMetafield(admin, session, resetSettings);

      if (!metafieldResult.success) {
        console.error("Failed to update metafield:", metafieldResult.error);
        return createErrorResponse(`Failed to update metaobject storage: ${metafieldResult.error}`);
      }

      return createSuccessResponse(
        {
          metaobject: metafieldResult.metaobject,
          operation: metafieldResult.operation
        },
        `Package protection metaobject ${metafieldResult.operation} to disabled state!`
      );
    } catch (error) {
      console.error("Remove metafield error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "package-protection-setup"
});

export default function ShippingProtectionSetupPage() {
  const { setupStatus, settings, shopName, error } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();

  // Local state for form inputs
  const [selectedImplementation, setSelectedImplementation] = useState<'plus' | 'standard' | null>(
    setupStatus.implementationType
  );
  const [minPrice, setMinPrice] = useState('5.00');
  const [maxPrice, setMaxPrice] = useState('25.00');
  const [variantCount, setVariantCount] = useState('5');
  const [protectionPercentage, setProtectionPercentage] = useState(
    setupStatus.protectionPercentage.toString()
  );
  const [marketsConfig, setMarketsConfig] = useState<Array<{ iso: string; maxOrderValue: number }>>(
    setupStatus.marketsConfig?.filter(market => market !== null) as Array<{ iso: string; maxOrderValue: number }> || []
  );
  const [isEditing, setIsEditing] = useState(false);

  // Temporary state for adding new market entries
  const [newMarketIso, setNewMarketIso] = useState('');
  const [newMarketMaxOrderValue, setNewMarketMaxOrderValue] = useState('0');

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

  const handleCreatePlusProduct = () => {
    submit({
      action: 'create_plus_product',
      protectionPercentage,
      marketsConfig: JSON.stringify(marketsConfig),
    }, { method: 'POST' });
  };

  const handleCreateStandardProduct = () => {
    submit({
      action: 'create_standard_product',
      minPrice,
      maxPrice,
      variantCount,
      protectionPercentage,
      marketsConfig: JSON.stringify(marketsConfig),
    }, { method: 'POST' });
  };

  const handleUpdateSettings = () => {
    submit({
      action: 'update_settings',
      protectionPercentage,
      marketsConfig: JSON.stringify(marketsConfig),
    }, { method: 'POST' });
  };

  const handleResetConfiguration = () => {
    if (confirm('Are you sure you want to reset the package protection configuration? This will not delete the existing product.')) {
      submit({ action: 'reset_configuration' }, { method: 'POST' });
    }
  };

  // Markets config management functions
  const handleAddMarket = () => {
    const iso = newMarketIso.trim().toUpperCase();
    const maxOrderValue = parseFloat(newMarketMaxOrderValue);

    if (!iso || iso.length !== 2) {
      alert('Please enter a valid 2-character ISO code (e.g., US, CA, GB)');
      return;
    }

    if (isNaN(maxOrderValue) || maxOrderValue < 0) {
      alert('Please enter a valid max order value (0 or greater)');
      return;
    }

    // Check if market already exists
    if (marketsConfig.some(market => market.iso === iso)) {
      alert('This market already exists in the configuration');
      return;
    }

    setMarketsConfig([...marketsConfig, { iso, maxOrderValue }]);
    setNewMarketIso('');
    setNewMarketMaxOrderValue('0');
  };

  const handleRemoveMarket = (isoToRemove: string) => {
    setMarketsConfig(marketsConfig.filter(market => market.iso !== isoToRemove));
  };

  const handleEditMarket = (iso: string, newMaxOrderValue: number) => {
    setMarketsConfig(marketsConfig.map(market =>
      market.iso === iso ? { ...market, maxOrderValue: newMaxOrderValue } : market
    ));
  };

  /**
   * Handle variant count input with validation to limit to 100
   */
  const handleVariantCountChange = (value: string) => {
    const numValue = parseInt(value);

    // Allow empty string for user experience
    if (value === '') {
      setVariantCount('');
      return;
    }

    // Validate and limit to 100
    if (!isNaN(numValue) && numValue >= 0 && numValue <= 100) {
      setVariantCount(value);
    }
    // If user tries to type more than 100, cap it at 100
    else if (!isNaN(numValue) && numValue > 100) {
      setVariantCount('100');
    }
  };

  const getStatusBadge = () => {
    if (setupStatus.isConfigured && setupStatus.productExists) {
      return <Badge tone="success">Configured</Badge>;
    } else if (setupStatus.isConfigured && !setupStatus.productExists) {
      return <Badge tone="attention">Configuration exists but product missing</Badge>;
    } else {
      return <Badge tone="critical">Not configured</Badge>;
    }
  };

  const calculateVariantPrices = () => {
    const min = parseFloat(minPrice) || 0;
    const max = parseFloat(maxPrice) || 0;
    const count = parseInt(variantCount) || 0;

    if (min >= max || count < 2) return [];

    const priceStep = (max - min) / (count - 1);
    const prices = [];

    for (let i = 0; i < count; i++) {
      prices.push((min + (priceStep * i)).toFixed(2));
    }

    return prices;
  };

  return (
    <Page
      backAction={{ content: "Setup", url: "/app/setup" }}
      title="Package Protection Setup"
      subtitle="Configure package protection for your store"
      secondaryActions={setupStatus.isConfigured ? [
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
                        term: "Implementation Type",
                        description: setupStatus.implementationType === 'plus' ? 'Shopify Plus' : 'Standard'
                      },
                      {
                        term: "Product ID",
                        description: setupStatus.productId ? (
                          <Link
                            url={getProductUrl(setupStatus.productId)}
                            target="_blank"
                          >
                            {setupStatus.productId}
                          </Link>
                        ) : 'Not set'
                      },
                      ...(setupStatus.implementationType === 'plus' && setupStatus.variantId ? [
                        {
                          term: "Default Variant ID",
                          description: (
                            <Link
                              url={getVariantUrl(setupStatus.productId!, setupStatus.variantId)}
                              target="_blank"
                            >
                              {setupStatus.variantId}
                            </Link>
                          )
                        }
                      ] : []),
                      {
                        term: "Protection Percentage",
                        description: `${isEditing ? protectionPercentage : setupStatus.protectionPercentage}%`
                      },
                      {
                        term: "Markets Configuration",
                        description: setupStatus.marketsConfig.length > 0
                          ? setupStatus.marketsConfig.filter(market => market !== null).map(market =>
                            `${market!.iso}: ${market!.maxOrderValue > 0 ? market!.maxOrderValue : 'No limit'}`
                          ).join(', ')
                          : 'All markets (no restrictions)'
                      },
                      ...(setupStatus.implementationType === 'standard' && setupStatus.standardConfig ? [
                        {
                          term: "Price Range",
                          description: `$${setupStatus.standardConfig.minPrice} - $${setupStatus.standardConfig.maxPrice}`
                        },
                        {
                          term: "Variant Count",
                          description: setupStatus.standardConfig.variantCount.toString()
                        }
                      ] : []),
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
                    Package protection configuration has been successfully stored in shop metafields using both metaobjects and JSON format. This provides flexibility for different integrations and ensures backward compatibility.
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

            {/* Setup Selection */}
            {!setupStatus.isConfigured && (
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingSm">
                    Choose Implementation Type
                  </Text>

                  <BlockStack gap="300">
                    <RadioButton
                      label="Shopify Plus"
                      helpText="For Shopify Plus merchants - Creates a single digital product with $0 price"
                      checked={selectedImplementation === 'plus'}
                      id="implementation-plus"
                      name="implementation"
                      onChange={() => setSelectedImplementation('plus')}
                    />

                    <RadioButton
                      label="Standard Plan"
                      helpText="For other Shopify plans - Creates a product with multiple price variants"
                      checked={selectedImplementation === 'standard'}
                      id="implementation-standard"
                      name="implementation"
                      onChange={() => setSelectedImplementation('standard')}
                    />
                  </BlockStack>
                </BlockStack>
              </Card>
            )}

            {/* Shopify Plus Setup */}
            {selectedImplementation === 'plus' && !setupStatus.isConfigured && (
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingSm">
                    Shopify Plus Setup
                  </Text>

                  <Text as="p" variant="bodyMd">
                    This will create a digital product called "Package Protection" with:
                  </Text>

                  <ul>
                    <li>Title: Package Protection</li>
                    <li>Price: $0.00</li>
                    <li>Type: Digital product (not shippable)</li>
                    <li>Tags: package-protection, package-protection-plus</li>
                  </ul>

                  <TextField
                    label="Protection Percentage"
                    type="number"
                    value={protectionPercentage}
                    onChange={setProtectionPercentage}
                    suffix="%"
                    helpText="Percentage used for protection calculations (0-100)"
                    min={0}
                    max={100}
                    autoComplete="off"
                  />

                  {/* Markets Configuration */}
                  <BlockStack gap="300">
                    <Text as="h4" variant="headingXs">Markets Configuration</Text>
                    <Text as="p" variant="bodyMd" tone="subdued">
                      Configure which markets can use package protection and set max order values per market. Leave empty to allow all markets with no restrictions.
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
                              label="Max Order Value"
                              type="number"
                              value={newMarketMaxOrderValue}
                              onChange={setNewMarketMaxOrderValue}
                              min={0}
                              step={0.01}
                              helpText="0 = no limit (in market currency)"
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
                                  <strong>{market.iso}</strong>: {market.maxOrderValue > 0 ? market.maxOrderValue : 'No limit'}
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

                  <InlineStack gap="200">
                    <Button
                      variant="primary"
                      loading={isSubmitting && navigation.formData?.get("action") === "create_plus_product"}
                      disabled={isSubmitting || !protectionPercentage}
                      onClick={handleCreatePlusProduct}
                    >
                      Create Package Protection Product
                    </Button>
                  </InlineStack>
                </BlockStack>
              </Card>
            )}

            {/* Standard Plan Setup */}
            {selectedImplementation === 'standard' && !setupStatus.isConfigured && (
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingSm">
                    Standard Plan Setup
                  </Text>

                  <Text as="p" variant="bodyMd">
                    Configure the price range and variants for your package protection product:
                  </Text>

                  <Text as="p" variant="bodyMd" tone="subdued">
                    This will create a product with tags "package-protection" and "package-protection-standard" for proper identification.
                  </Text>

                  <InlineStack gap="400">
                    <div style={{ flex: 1 }}>
                      <TextField
                        label="Minimum Price"
                        type="number"
                        value={minPrice}
                        onChange={setMinPrice}
                        prefix="$"
                        step={0.01}
                        autoComplete="off"
                      />
                    </div>

                    <div style={{ flex: 1 }}>
                      <TextField
                        label="Maximum Price"
                        type="number"
                        value={maxPrice}
                        onChange={setMaxPrice}
                        prefix="$"
                        step={0.01}
                        autoComplete="off"
                      />
                    </div>
                  </InlineStack>

                  <TextField
                    label="Number of Variants"
                    type="number"
                    value={variantCount}
                    onChange={handleVariantCountChange}
                    helpText="Number of price variants to create (2-100)"
                    min={2}
                    max={100}
                    autoComplete="off"
                  />

                  <TextField
                    label="Protection Percentage"
                    type="number"
                    value={protectionPercentage}
                    onChange={setProtectionPercentage}
                    suffix="%"
                    helpText="Percentage used for protection calculations (0-100)"
                    min={0}
                    max={100}
                    autoComplete="off"
                  />

                  {/* Markets Configuration */}
                  <BlockStack gap="300">
                    <Text as="h4" variant="headingXs">Markets Configuration</Text>
                    <Text as="p" variant="bodyMd" tone="subdued">
                      Configure which markets can use package protection and set max order values per market. Leave empty to allow all markets with no restrictions.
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
                              label="Max Order Value"
                              type="number"
                              value={newMarketMaxOrderValue}
                              onChange={setNewMarketMaxOrderValue}
                              min={0}
                              step={0.01}
                              helpText="0 = no limit (in market currency)"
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
                                  <strong>{market.iso}</strong>: {market.maxOrderValue > 0 ? market.maxOrderValue : 'No limit'}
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

                  {/* Price Preview */}
                  {calculateVariantPrices().length > 0 && (
                    <Card background="bg-surface-secondary">
                      <BlockStack gap="300">
                        <Text as="h3" variant="headingXs">
                          Variant Price Preview
                        </Text>
                        <BlockStack gap="100">
                          {calculateVariantPrices().map((price, index) => (
                            <Text key={index} as="p" variant="bodyMd">
                              • Level {index + 1}: ${price}
                            </Text>
                          ))}
                        </BlockStack>
                      </BlockStack>
                    </Card>
                  )}

                  <InlineStack gap="200">
                    <Button
                      variant="primary"
                      loading={isSubmitting && navigation.formData?.get("action") === "create_standard_product"}
                      disabled={isSubmitting || !minPrice || !maxPrice || !variantCount || !protectionPercentage}
                      onClick={handleCreateStandardProduct}
                    >
                      Create Package Protection Product
                    </Button>
                  </InlineStack>
                </BlockStack>
              </Card>
            )}

            {/* Settings Update */}
            {setupStatus.isConfigured && (
              <Card>
                <BlockStack gap="400">
                  <InlineStack gap="200" align="space-between">
                    <Text as="h2" variant="headingSm">
                      Update Settings
                    </Text>
                    {!isEditing && (
                      <Button
                        variant="secondary"
                        onClick={() => setIsEditing(true)}
                      >
                        Edit
                      </Button>
                    )}
                  </InlineStack>

                  <TextField
                    label="Protection Percentage"
                    type="number"
                    value={protectionPercentage}
                    onChange={setProtectionPercentage}
                    suffix="%"
                    helpText="Percentage used for protection calculations (0-100)"
                    min={0}
                    max={100}
                    autoComplete="off"
                    disabled={!isEditing}
                  />

                  {/* Markets Configuration */}
                  <BlockStack gap="300">
                    <Text as="h4" variant="headingXs">Markets Configuration</Text>
                    <Text as="p" variant="bodyMd" tone="subdued">
                      Configure which markets can use package protection and set max order values per market. Leave empty to allow all markets with no restrictions.
                    </Text>

                    {isEditing && (
                      <>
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
                                  label="Max Order Value"
                                  type="number"
                                  value={newMarketMaxOrderValue}
                                  onChange={setNewMarketMaxOrderValue}
                                  min={0}
                                  step={0.01}
                                  helpText="0 = no limit (in market currency)"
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
                      </>
                    )}

                    {/* Current markets list */}
                    {marketsConfig.length > 0 && (
                      <Card>
                        <BlockStack gap="300">
                          <Text as="h5" variant="headingXs">Configured Markets</Text>
                          <BlockStack gap="200">
                            {marketsConfig.map((market, index) => (
                              <InlineStack key={market.iso} gap="200" align="space-between">
                                <Text as="p" variant="bodyMd">
                                  <strong>{market.iso}</strong>: {market.maxOrderValue > 0 ? market.maxOrderValue : 'No limit'}
                                </Text>
                                {isEditing && (
                                  <Button
                                    size="micro"
                                    variant="plain"
                                    tone="critical"
                                    onClick={() => handleRemoveMarket(market.iso)}
                                  >
                                    Remove
                                  </Button>
                                )}
                              </InlineStack>
                            ))}
                          </BlockStack>
                        </BlockStack>
                      </Card>
                    )}

                    {!isEditing && marketsConfig.length === 0 && (
                      <Text as="p" variant="bodyMd" tone="subdued">
                        No market restrictions configured - all markets allowed with no limits.
                      </Text>
                    )}
                  </BlockStack>

                  {isEditing && (
                    <InlineStack gap="200">
                      <Button
                        variant="primary"
                        loading={isSubmitting && navigation.formData?.get("action") === "update_settings"}
                        disabled={isSubmitting}
                        onClick={() => {
                          handleUpdateSettings();
                          setIsEditing(false);
                        }}
                      >
                        Update Settings
                      </Button>

                      <Button
                        variant="secondary"
                        disabled={isSubmitting}
                        onClick={() => {
                          setProtectionPercentage(setupStatus.protectionPercentage.toString());
                          setMarketsConfig(setupStatus.marketsConfig?.filter(market => market !== null) as Array<{ iso: string; maxOrderValue: number }> || []);
                          setIsEditing(false);
                        }}
                      >
                        Cancel
                      </Button>
                    </InlineStack>
                  )}
                </BlockStack>
              </Card>
            )}

            {/* Information Card */}
            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingSm">
                  About Package Protection
                </Text>
                <Text as="p" variant="bodyMd">
                  Package protection allows customers to add insurance to their orders to protect against loss or damage during package. The setup process is now fully automated - simply choose your implementation type and the system will handle product creation, metafield configuration, and publishing.
                </Text>

                <Text as="h4" variant="headingXs">
                  Implementation Types:
                </Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodyMd">
                    <strong>Shopify Plus:</strong> Creates a single digital product with $0 price. The protection amount is calculated dynamically based on your configured percentage.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>Standard Plan:</strong> Creates a product with multiple price variants based on your specified range. Each variant represents a different protection level.
                  </Text>
                </BlockStack>

                <Text as="h4" variant="headingXs">
                  What's Automated:
                </Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodySm">
                    • Product creation with appropriate tags and settings
                  </Text>
                  <Text as="p" variant="bodySm">
                    • Publishing to your online store
                  </Text>
                  <Text as="p" variant="bodySm">
                    • Metafield and metaobject configuration for integration
                  </Text>
                  <Text as="p" variant="bodySm">
                    • Shop settings synchronization
                  </Text>
                </BlockStack>

                <Text as="h4" variant="headingXs">
                  Manual Configuration:
                </Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodySm">
                    • Protection percentage (the only setting you need to manage)
                  </Text>
                  <Text as="p" variant="bodySm">
                    • Price range and variant count (Standard plan only)
                  </Text>
                </BlockStack>

                {/* Next Steps Section */}
                {(setupStatus.isConfigured || selectedImplementation) && (
                  <BlockStack gap="300">
                    <Text as="h4" variant="headingXs">
                      Next Steps for {setupStatus.implementationType === 'plus' || selectedImplementation === 'plus' ? 'Shopify Plus' : 'Standard'} Implementation:
                    </Text>

                    {(setupStatus.implementationType === 'plus' || selectedImplementation === 'plus') ? (
                      <BlockStack gap="200">
                        <Text as="p" variant="bodyMd">
                          <strong>1. Product Configuration:</strong> Customize the product in Shopify Admin - add descriptions, images, or additional tags. Remove from target collections to avoid unwanted impact on package prices or discounts.
                        </Text>
                        <Text as="p" variant="bodyMd">
                          <strong>2. Checkout UI Extension:</strong> Add the UI extension to the checkout at the desired placement. The variant ID and protection percentage are automatically pre-configured using metaobjects.
                        </Text>
                        <Text as="p" variant="bodyMd">
                          <strong>3. Cart Transform Function:</strong> Enable the cart transform function from the Functions tab in the app. All configuration is automatically synchronized through metaobjects.
                        </Text>
                        <Text as="p" variant="bodyMd">
                          <strong>4. Theme App Embed:</strong> Enable the theme app embed to add package protection functionality to your theme. Configuration is automatically linked through shop metafields.
                        </Text>
                        <Text as="p" variant="bodyMd" tone="success">
                          <strong>Automated Configuration:</strong> All extensions automatically read the variant ID and protection percentage from shop metaobjects - no manual linking required!
                        </Text>
                      </BlockStack>
                    ) : (
                      <BlockStack gap="200">
                        <Text as="p" variant="bodyMd">
                          <strong>1. Product Review:</strong> Review and customize the created product in Shopify Admin - add descriptions, images, or additional tags. Remove from target collections to avoid unwanted impact on package prices or discounts.
                        </Text>
                        <Text as="p" variant="bodyMd">
                          <strong>2. Theme App Embed:</strong> Enable the theme app embed to add package protection functionality to your theme. Test that package protection is being added to the cart automatically and updates correctly when new products are added.
                        </Text>
                        <Text as="p" variant="bodyMd" tone="subdued">
                          <strong>Note:</strong> Standard implementation uses predefined variant prices, so make sure the price range and variants created meet your protection coverage needs.
                        </Text>
                      </BlockStack>
                    )}
                  </BlockStack>
                )}

                <Text as="p" variant="bodyMd" tone="subdued">
                  The protection percentage setting is used by other parts of the system to calculate recommended protection amounts. The included markets setting allows you to restrict protection to specific countries (leave empty for all markets). The max order value setting limits the maximum order value that can be covered in each market's local currency.
                </Text>

                <Text as="p" variant="bodyMd" tone="subdued">
                  Configuration data is stored using dual metafield approach: structured metaobjects with proper product and variant references (namespace: "$app:tmr_app", key: "package_protection_config"), and JSON backup for compatibility (key: "package_protection_config_json"). This provides type-safe access for integrations while maintaining flexibility and future extensibility.
                </Text>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}