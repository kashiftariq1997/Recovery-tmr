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
  Box,
  Button,
  Card,
  Collapsible,
  DescriptionList,
  Divider,
  Grid,
  Icon,
  InlineStack,
  Layout,
  Link,
  Page,
  RadioButton,
  Tabs,
  Text,
  TextField,
} from "@shopify/polaris";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  DeleteIcon,
  InfoIcon,
  PackageIcon,
  PlayIcon,
  SettingsIcon,
  XCircleIcon,
} from "@shopify/polaris-icons";
import type { Session } from "@shopify/shopify-app-remix/server";
import type { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import { useState } from "react";
import {
  CREATE_METAFIELD_DEFINITION,
  CREATE_METAOBJECT,
  CREATE_METAOBJECT_DEFINITION,
  DELETE_METAFIELD_DEFINITION,
  GET_METAFIELD_DEFINITION_BY_KEY,
  GET_METAOBJECT_DEFINITION_BY_TYPE,
  GET_METAOBJECTS_BY_TYPE,
  GET_PUBLICATIONS,
  GET_SHOP,
  GET_SHOP_METAFIELD,
  PRODUCT_PUBLISH,
  PRODUCT_SET,
  SEARCH_PRODUCTS,
  SET_SHOP_METAFIELD,
  UPDATE_METAOBJECT,
} from "../graphql/admin";
import { useActionToast } from "../hooks/useActionToast";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { authenticate } from "../shopify.server";
import type {
  CreateMetafieldDefinitionMutation,
  CreateMetaobjectDefinitionMutation,
  CreateMetaobjectDefinitionMutationVariables,
  CreateMetaobjectMutation,
  CreateMetaobjectMutationVariables,
  DeleteMetafieldDefinitionMutation,
  GetMetafieldDefinitionByKeyQuery,
  GetMetaobjectDefinitionByTypeQuery,
  GetMetaobjectsByTypeQuery,
  GetPublicationsQuery,
  GetShopMetafieldQuery,
  GetShopQuery,
  ProductPublishMutation,
  ProductSetMutation,
  ProductSetMutationVariables,
  SearchProductsQuery,
  SetShopMetafieldMutation,
  UpdateMetaobjectMutation,
} from "../types/codegen/admin/admin.generated";
import type {
  MetaobjectDefinitionCreateInput,
  ProductVariantSetInput,
} from "../types/codegen/admin/admin.types";
import {
  FileContentType,
  MetafieldAdminAccessInput,
  MetafieldOwnerType,
  MetaobjectStatus,
  MetaobjectStorefrontAccess,
  ProductStatus,
  ProductVariantInventoryPolicy,
} from "../types/codegen/admin/admin.types";
import { GID, type ShopSettings } from "../types/Utils";
import { renderShopifyId } from "../utils";
import { getShopSettings, GraphQL } from "../utils.server";
import type { ActionProcessor } from "../utils/remix-extension.server";
import {
  createAction,
  createErrorResponse,
  createSuccessResponse,
} from "../utils/remix-extension.server";
import { settingsActions } from "../utils/shop-setings.server";

const METAFIELD_NAMESPACE = "$app:tmr_app";
const METAFIELD_KEY = "package_protection_config";
const METAFIELD_KEY_JSON = "package_protection_config_json";
const METAOBJECT_TYPE = "package_protection_config";

interface SetupStatus {
  isConfigured: boolean;
  implementationType: "plus" | "standard" | null;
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
  metaobjectData: unknown;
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
    const packageProtection = settings?.packageProtection;
    const isConfigured = Boolean(
      packageProtection?.enabled && packageProtection?.productId,
    );

    const setupStatus: SetupStatus = {
      isConfigured,
      implementationType: packageProtection?.implementationType || null,
      productExists: false,
      productId: packageProtection?.productId || null,
      variantId: packageProtection?.variantId || null,
      protectionPercentage: packageProtection?.protectionPercentage || 0,
      marketsConfig: packageProtection?.marketsConfig || [],
      metafieldExists: false,
      metafieldValue: null,
      jsonMetafieldExists: false,
      jsonMetafieldValue: null,
      metaobjectDefinitionExists: false,
      metaobjectExists: false,
      metaobjectId: null,
      metaobjectData: null,
      standardConfig: packageProtection?.standardConfig
        ? {
            minPrice: packageProtection.standardConfig.minPrice || 0,
            maxPrice: packageProtection.standardConfig.maxPrice || 0,
            variantCount: packageProtection.standardConfig.variantCount || 0,
          }
        : undefined,
    };

    let productExists = false;

    if (packageProtection?.productId) {
      try {
        const searchResponse = await GraphQL.execute<SearchProductsQuery>(
          admin,
          SEARCH_PRODUCTS,
          {
            variables: {
              query: `id:${renderShopifyId(packageProtection.productId, GID.PRODUCT).id}`,
              first: 1,
            },
          },
        );

        if (searchResponse?.products?.edges?.length > 0) {
          productExists = true;
        }
      } catch (error) {}
    }

    setupStatus.productExists = productExists;

    try {
      const metafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(
        admin,
        GET_SHOP_METAFIELD,
        {
          variables: {
            namespace: METAFIELD_NAMESPACE,
            key: METAFIELD_KEY,
          },
        },
      );

      if (metafieldResponse?.shop?.metafield) {
        setupStatus.metafieldExists = true;
        setupStatus.metafieldValue = metafieldResponse.shop.metafield.value;

        if (
          metafieldResponse.shop.metafield.type === "metaobject_reference" &&
          metafieldResponse.shop.metafield.value
        ) {
          setupStatus.metaobjectId = metafieldResponse.shop.metafield.value;
          setupStatus.metaobjectExists = true;

          const metaobjectsResponse =
            await GraphQL.execute<GetMetaobjectsByTypeQuery>(
              admin,
              GET_METAOBJECTS_BY_TYPE,
              {
                variables: {
                  type: METAOBJECT_TYPE,
                  first: 10,
                },
              },
            );

          const foundMetaobject = metaobjectsResponse?.metaobjects?.edges?.find(
            (edge) => edge.node.id === setupStatus.metaobjectId,
          );

          if (foundMetaobject) {
            setupStatus.metaobjectData = foundMetaobject.node;
          }
        }
      }

      const jsonMetafieldResponse =
        await GraphQL.execute<GetShopMetafieldQuery>(
          admin,
          GET_SHOP_METAFIELD,
          {
            variables: {
              namespace: METAFIELD_NAMESPACE,
              key: METAFIELD_KEY_JSON,
            },
          },
        );

      if (jsonMetafieldResponse?.shop?.metafield) {
        setupStatus.jsonMetafieldExists = true;
        setupStatus.jsonMetafieldValue =
          jsonMetafieldResponse.shop.metafield.value;
      }

      const metaobjectDefResponse =
        await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(
          admin,
          GET_METAOBJECT_DEFINITION_BY_TYPE,
          {
            variables: { type: METAOBJECT_TYPE },
          },
        );

      setupStatus.metaobjectDefinitionExists =
        !!metaobjectDefResponse?.metaobjectDefinitionByType;
    } catch (error) {}

    return {
      setupStatus,
      settings,
      shopName: session.shop.split(".").at(0),
      error: null,
    };
  } catch (error) {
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
      shopName: session.shop.split(".").at(0),
      error: error instanceof Error ? error.message : "Unknown error occurred",
    };
  }
};

async function getShopId(admin: AdminApiContextWithoutRest): Promise<string> {
  const shopResponse = await GraphQL.execute<GetShopQuery>(admin, GET_SHOP);
  return shopResponse.shop.id;
}

async function getOnlineStorePublicationId(
  admin: AdminApiContextWithoutRest,
): Promise<string | null> {
  try {
    const publicationsResponse = await GraphQL.execute<GetPublicationsQuery>(
      admin,
      GET_PUBLICATIONS,
      {
        variables: { first: 20 },
      },
    );

    const onlineStorePublication =
      publicationsResponse?.publications?.edges?.find((edge) => {
        const publication = edge.node;
        if (publication.name?.toLowerCase() === "online store") {
          return true;
        }
        if (
          publication.name?.toLowerCase().includes("online store") ||
          publication.name?.toLowerCase().includes("web store") ||
          publication.name?.toLowerCase().includes("website")
        ) {
          return true;
        }
        return false;
      });

    if (onlineStorePublication) {
      return onlineStorePublication.node.id;
    }

    return null;
  } catch (error) {
    return null;
  }
}

async function ensureMetaobjectDefinition(admin: AdminApiContextWithoutRest) {
  try {
    const definitionsResponse =
      await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(
        admin,
        GET_METAOBJECT_DEFINITION_BY_TYPE,
        {
          variables: {
            type: METAOBJECT_TYPE,
          },
        },
      );

    if (definitionsResponse?.metaobjectDefinitionByType) {
      return {
        success: true,
        definitionId: definitionsResponse.metaobjectDefinitionByType.id,
      };
    }

    const metaobjectDefinitionInput: MetaobjectDefinitionCreateInput = {
      type: METAOBJECT_TYPE,
      name: "Package Protection Configuration",
      description:
        "Configuration data for package protection setup including product references, implementation type, and settings",
      access: {
        storefront: MetaobjectStorefrontAccess.PublicRead,
      },
      capabilities: {
        publishable: {
          enabled: true,
        },
        translatable: {
          enabled: false,
        },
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
          type: "boolean",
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
              value: JSON.stringify(["plus", "standard"]),
            },
          ],
        },
        {
          key: "protection_product",
          name: "Protection Product",
          description: "Reference to the protection product",
          required: false,
          type: "product_reference",
        },
        {
          key: "protection_variant",
          name: "Protection Variant",
          description: "Reference to the default protection variant (for Plus)",
          required: false,
          type: "variant_reference",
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
              value: "0",
            },
            {
              name: "max",
              value: "100",
            },
          ],
        },
        {
          key: "standard_min_price",
          name: "Standard Min Price",
          description: "Minimum price for standard implementation",
          required: false,
          type: "money",
        },
        {
          key: "standard_max_price",
          name: "Standard Max Price",
          description: "Maximum price for standard implementation",
          required: false,
          type: "money",
        },
        {
          key: "standard_variant_count",
          name: "Standard Variant Count",
          description: "Number of variants for standard implementation",
          required: false,
          type: "number_integer",
        },
        {
          key: "markets_config",
          name: "Markets Config",
          description:
            "JSON configuration for markets with ISO codes and max order values per market",
          required: false,
          type: "json",
        },
      ],
    };

    const createResponse = await GraphQL.execute<
      CreateMetaobjectDefinitionMutation,
      CreateMetaobjectDefinitionMutationVariables
    >(admin, CREATE_METAOBJECT_DEFINITION, {
      variables: {
        definition: metaobjectDefinitionInput,
      },
    });

    const userErrors = createResponse?.metaobjectDefinitionCreate?.userErrors;
    if (userErrors && userErrors.length > 0) {
      return {
        success: false,
        error: userErrors.map((e) => e.message).join(", "),
      };
    }

    const definitionId =
      createResponse?.metaobjectDefinitionCreate?.metaobjectDefinition?.id;
    if (!definitionId) {
      return {
        success: false,
        error: "Failed to create metaobject definition - no ID returned",
      };
    }

    return {
      success: true,
      definitionId,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

async function ensureMetafieldDefinition(admin: AdminApiContextWithoutRest) {
  try {
    const metaobjectResult = await ensureMetaobjectDefinition(admin);
    if (!metaobjectResult.success) {
      return { success: false, error: metaobjectResult.error };
    }

    if (!metaobjectResult.definitionId) {
      return { success: false, error: "Metaobject definition ID is missing" };
    }

    const definitionResponse =
      await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(
        admin,
        GET_METAFIELD_DEFINITION_BY_KEY,
        {
          variables: {
            namespace: METAFIELD_NAMESPACE,
            key: METAFIELD_KEY,
            ownerType: MetafieldOwnerType.Shop,
          },
        },
      );

    const existingDefinition =
      definitionResponse?.metafieldDefinitions?.edges?.[0]?.node;

    if (existingDefinition) {
      if (existingDefinition.type?.name !== "metaobject_reference") {
        const deleteResponse =
          await GraphQL.execute<DeleteMetafieldDefinitionMutation>(
            admin,
            DELETE_METAFIELD_DEFINITION,
            {
              variables: {
                id: existingDefinition.id,
                deleteAllAssociatedMetafields: true,
              },
            },
          );

        const deleteErrors =
          deleteResponse?.metafieldDefinitionDelete?.userErrors;
        if (deleteErrors && deleteErrors.length > 0) {
          return {
            success: false,
            error: `Failed to delete old metafield definition: ${deleteErrors.map((e: any) => e.message).join(", ")}`,
          };
        }
      }
    }

    if (
      !existingDefinition ||
      existingDefinition.type?.name !== "metaobject_reference"
    ) {
      const createResponse =
        await GraphQL.execute<CreateMetafieldDefinitionMutation>(
          admin,
          CREATE_METAFIELD_DEFINITION,
          {
            variables: {
              definition: {
                namespace: METAFIELD_NAMESPACE,
                key: METAFIELD_KEY,
                name: "Package Protection Configuration",
                description:
                  "Reference to package protection configuration metaobject",
                ownerType: MetafieldOwnerType.Shop,
                type: "metaobject_reference",
                validations: [
                  {
                    name: "metaobject_definition_id",
                    value: JSON.stringify([metaobjectResult.definitionId]),
                  },
                ],
                access: {
                  admin: MetafieldAdminAccessInput.MerchantReadWrite,
                },
              },
            },
          },
        );

      const userErrors = createResponse?.metafieldDefinitionCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return {
          success: false,
          error: userErrors.map((e) => e.message).join(", "),
        };
      }
    }

    const jsonDefinitionResponse =
      await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(
        admin,
        GET_METAFIELD_DEFINITION_BY_KEY,
        {
          variables: {
            namespace: METAFIELD_NAMESPACE,
            key: METAFIELD_KEY_JSON,
            ownerType: MetafieldOwnerType.Shop,
          },
        },
      );

    const existingJsonDefinition =
      jsonDefinitionResponse?.metafieldDefinitions?.edges?.[0]?.node;

    if (
      !existingJsonDefinition ||
      existingJsonDefinition.type?.name !== "json"
    ) {
      const createJsonResponse =
        await GraphQL.execute<CreateMetafieldDefinitionMutation>(
          admin,
          CREATE_METAFIELD_DEFINITION,
          {
            variables: {
              definition: {
                namespace: METAFIELD_NAMESPACE,
                key: METAFIELD_KEY_JSON,
                name: "Package Protection Configuration (JSON)",
                description:
                  "JSON backup of package protection configuration for compatibility",
                ownerType: MetafieldOwnerType.Shop,
                type: "json",
                access: {
                  admin: MetafieldAdminAccessInput.MerchantReadWrite,
                },
              },
            },
          },
        );

      const jsonUserErrors =
        createJsonResponse?.metafieldDefinitionCreate?.userErrors;
      if (jsonUserErrors && jsonUserErrors.length > 0) {
        return {
          success: false,
          error: jsonUserErrors.map((e) => e.message).join(", "),
        };
      }
    }

    return {
      success: true,
      definitionId: metaobjectResult.definitionId,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

async function updateShippingProtectionMetafield(
  admin: AdminApiContextWithoutRest,
  session: Session,
  config: ShopSettings["packageProtection"],
) {
  try {
    if (!config) {
      return { success: false, error: "Configuration is required" };
    }

    const definitionResult = await ensureMetafieldDefinition(admin);
    if (!definitionResult.success) {
      return { success: false, error: definitionResult.error };
    }

    let existingMetaobjectId: string | null = null;

    try {
      const currentMetafieldResponse =
        await GraphQL.execute<GetShopMetafieldQuery>(
          admin,
          GET_SHOP_METAFIELD,
          {
            variables: {
              namespace: METAFIELD_NAMESPACE,
              key: METAFIELD_KEY,
            },
          },
        );

      if (currentMetafieldResponse?.shop?.metafield?.value) {
        existingMetaobjectId = currentMetafieldResponse.shop.metafield.value;

        const metaobjectsResponse =
          await GraphQL.execute<GetMetaobjectsByTypeQuery>(
            admin,
            GET_METAOBJECTS_BY_TYPE,
            {
              variables: {
                type: METAOBJECT_TYPE,
                first: 10,
              },
            },
          );

        const foundMetaobject = metaobjectsResponse?.metaobjects?.edges?.find(
          (edge) => edge.node.id === existingMetaobjectId,
        );

        if (!foundMetaobject) {
          existingMetaobjectId = null;
        }
      }
    } catch (error) {
      existingMetaobjectId = null;
    }

    const metaobjectFields = [
      {
        key: "title",
        value: `Package Protection Config - ${new Date().toLocaleString()}`,
      },
      {
        key: "enabled",
        value: (config.enabled ?? false).toString(),
      },
      {
        key: "implementation_type",
        value: config.implementationType || "plus",
      },
      {
        key: "protection_percentage",
        value: (config.protectionPercentage ?? 0).toString(),
      },
    ];

    metaobjectFields.push({
      key: "markets_config",
      value: JSON.stringify(config.marketsConfig || []),
    });

    if (config.productId) {
      try {
        const productVerification = await GraphQL.execute<SearchProductsQuery>(
          admin,
          SEARCH_PRODUCTS,
          {
            variables: {
              query: `id:${renderShopifyId(config.productId, GID.PRODUCT).id}`,
              first: 1,
            },
          },
        );

        if (productVerification?.products?.edges?.length > 0) {
          metaobjectFields.push({
            key: "protection_product",
            value: config.productId,
          });

          if (config.variantId) {
            const product = productVerification.products.edges[0].node;
            const variantExists = product.variants?.edges?.some(
              (edge) => edge.node.id === config.variantId,
            );

            if (variantExists) {
              metaobjectFields.push({
                key: "protection_variant",
                value: config.variantId,
              });
            }
          }
        }
      } catch (error) {}
    }

    if (config.standardConfig) {
      const shopResponse = await GraphQL.execute<GetShopQuery>(admin, GET_SHOP);
      const shopCurrency = shopResponse?.shop?.currencyCode || "USD";

      metaobjectFields.push(
        {
          key: "standard_min_price",
          value: JSON.stringify({
            amount: (config.standardConfig.minPrice ?? 0).toString(),
            currency_code: shopCurrency,
          }),
        },
        {
          key: "standard_max_price",
          value: JSON.stringify({
            amount: (config.standardConfig.maxPrice ?? 0).toString(),
            currency_code: shopCurrency,
          }),
        },
        {
          key: "standard_variant_count",
          value: (config.standardConfig.variantCount ?? 0).toString(),
        },
      );
    }

    let metaobjectId: string;
    let metaobject: any;

    if (existingMetaobjectId) {
      const metaobjectResponse =
        await GraphQL.execute<UpdateMetaobjectMutation>(
          admin,
          UPDATE_METAOBJECT,
          {
            variables: {
              id: existingMetaobjectId,
              metaobject: {
                fields: metaobjectFields,
              },
            },
          },
        );

      const userErrors = metaobjectResponse?.metaobjectUpdate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return {
          success: false,
          error: userErrors.map((e) => e.message).join(", "),
        };
      }

      metaobject = metaobjectResponse?.metaobjectUpdate?.metaobject;
      if (!metaobject?.id) {
        return {
          success: false,
          error:
            "Failed to update metaobject - no ID returned from GraphQL response",
        };
      }
      metaobjectId = metaobject.id;
    } else {
      const metaobjectResponse = await GraphQL.execute<
        CreateMetaobjectMutation,
        CreateMetaobjectMutationVariables
      >(admin, CREATE_METAOBJECT, {
        variables: {
          metaobject: {
            type: METAOBJECT_TYPE,
            fields: metaobjectFields,
            capabilities: {
              publishable: {
                status: MetaobjectStatus.Active,
              },
            },
          },
        },
      });

      const userErrors = metaobjectResponse?.metaobjectCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return {
          success: false,
          error: userErrors.map((e) => e.message).join(", "),
        };
      }

      metaobject = metaobjectResponse?.metaobjectCreate?.metaobject;
      if (!metaobject?.id) {
        return {
          success: false,
          error:
            "Failed to create metaobject - no ID returned from GraphQL response",
        };
      }
      metaobjectId = metaobject.id;
    }

    const shopId = await getShopId(admin);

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
      metaobjectId: metaobjectId,
    };

    const setResponse = await GraphQL.execute<SetShopMetafieldMutation>(
      admin,
      SET_SHOP_METAFIELD,
      {
        variables: {
          metafields: [
            {
              namespace: METAFIELD_NAMESPACE,
              key: METAFIELD_KEY,
              type: "metaobject_reference",
              value: metaobjectId,
              ownerId: shopId,
            },
            {
              namespace: METAFIELD_NAMESPACE,
              key: METAFIELD_KEY_JSON,
              type: "json",
              value: JSON.stringify(jsonConfig),
              ownerId: shopId,
            },
          ],
        },
      },
    );

    const metafieldUserErrors = setResponse?.metafieldsSet?.userErrors;
    if (metafieldUserErrors && metafieldUserErrors.length > 0) {
      return {
        success: false,
        error: metafieldUserErrors.map((e) => e.message).join(", "),
      };
    }

    return {
      success: true,
      metafield: setResponse?.metafieldsSet?.metafields?.[0],
      jsonMetafield: setResponse?.metafieldsSet?.metafields?.[1],
      metaobject: metaobject,
      jsonConfig: jsonConfig,
      operation: existingMetaobjectId ? "updated" : "created",
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

function parseMarketsConfig(
  marketsConfigString: string,
): Array<{ iso: string; maxOrderValue: number }> {
  try {
    return JSON.parse(marketsConfigString);
  } catch {
    return [];
  }
}

const actionHandlers: ActionProcessor = {
  create_plus_product: async ({ admin, session, input }) => {
    try {
      const { protectionPercentage, marketsConfig } = input;
      const percentage = parseFloat(protectionPercentage);

      if (isNaN(percentage) || percentage < 0 || percentage > 100) {
        return createErrorResponse(
          "Protection percentage must be between 0 and 100",
        );
      }

      let marketsConfigArray: Array<{ iso: string; maxOrderValue: number }> =
        [];
      try {
        marketsConfigArray = marketsConfig
          ? parseMarketsConfig(marketsConfig)
          : [];

        for (const market of marketsConfigArray) {
          if (
            !market.iso ||
            typeof market.iso !== "string" ||
            market.iso.length !== 2
          ) {
            return createErrorResponse(
              "Each market must have a valid 2-character ISO code",
            );
          }
          if (
            typeof market.maxOrderValue !== "number" ||
            market.maxOrderValue < 0
          ) {
            return createErrorResponse(
              "Each market must have a valid max order value (0 or greater)",
            );
          }
        }
      } catch (error) {
        return createErrorResponse("Invalid markets configuration format");
      }

      const productResponse = await GraphQL.execute<
        ProductSetMutation,
        ProductSetMutationVariables
      >(admin, PRODUCT_SET, {
        variables: {
          input: {
            title: "Package Protection",
            descriptionHtml:
              "<p>Protect your package against loss, theft, or damage during shipping.</p>",
            productType: "Insurance",
            vendor: "Package Protection",
            tags: ["package-protection", "package-protection-plus"],
            status: ProductStatus.Active,
            productOptions: [
              {
                name: "Title",
                values: [
                  {
                    name: "Default Title",
                  },
                ],
              },
            ],
            variants: [
              {
                price: "0.00",
                taxable: false,
                inventoryPolicy: ProductVariantInventoryPolicy.Continue,
                inventoryItem: {
                  requiresShipping: false,
                  tracked: false,
                },
                optionValues: [
                  {
                    optionName: "Title",
                    name: "Default Title",
                  },
                ],
              },
            ],
            files: [
              {
                originalSource: `${process.env.SHOPIFY_APP_URL}/package-protection-logo.png`,
                alt: "Package Protection Logo",
                contentType: FileContentType.Image,
                filename: "package-protection-logo.png",
              },
            ],
            metafields: [
              {
                namespace: "seo",
                key: "hidden",
                type: "number_integer",
                value: "1",
              },
            ],
          },
        },
      });

      if (productResponse?.productSet?.userErrors?.length) {
        return createErrorResponse(
          `Failed to create product: ${productResponse.productSet.userErrors.map((e) => e.message).join(", ")}`,
        );
      }

      const product = productResponse?.productSet?.product;
      if (!product) {
        return createErrorResponse(
          "Failed to create product - no product returned",
        );
      }

      const productId = product.id;
      const variantId = product.variants?.edges?.[0]?.node?.id;

      if (!variantId) {
        return createErrorResponse(
          "Failed to get variant ID from created product",
        );
      }

      const onlineStorePublicationId = await getOnlineStorePublicationId(admin);
      if (onlineStorePublicationId) {
        const publishResponse = await GraphQL.execute<ProductPublishMutation>(
          admin,
          PRODUCT_PUBLISH,
          {
            variables: {
              id: productId,
              input: [{ publicationId: onlineStorePublicationId }],
            },
          },
        );

        const publishErrors = publishResponse?.publishablePublish?.userErrors;
        if (publishErrors && publishErrors.length > 0) {
          return createErrorResponse(
            `Product created but failed to publish to online store: ${publishErrors.map((e: any) => e.message).join(", ")}`,
          );
        }
      }

      const updatedSettings: ShopSettings["packageProtection"] = {
        enabled: true,
        implementationType: "plus",
        productId,
        variantId,
        protectionPercentage: percentage,
        marketsConfig: marketsConfigArray,
      };

      const settingsResult = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: "packageProtection",
          sectionData: updatedSettings,
        },
      });

      if (!settingsResult.success) {
        return createErrorResponse(
          `Failed to save settings: ${settingsResult.error}`,
        );
      }

      const metafieldResult = await updateShippingProtectionMetafield(
        admin,
        session,
        updatedSettings,
      );
      if (!metafieldResult.success) {
        return createErrorResponse(
          `Failed to sync to metaobject storage: ${metafieldResult.error}`,
        );
      }

      return createSuccessResponse(
        {
          product,
          settings: settingsResult.data,
          metaobject: metafieldResult.metaobject,
          operation: metafieldResult.operation,
        },
        `Package Protection product created and published to online store successfully for Shopify Plus! Metaobject ${metafieldResult.operation}.`,
      );
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : "An unexpected error occurred",
      );
    }
  },

  create_standard_product: async ({ admin, session, input }) => {
    try {
      const {
        protectionPercentage,
        marketsConfig,
        minPrice,
        maxPrice,
        variantCount,
      } = input;
      const percentage = parseFloat(protectionPercentage);
      const min = parseFloat(minPrice);
      const max = parseFloat(maxPrice);
      const count = parseInt(variantCount);

      if (isNaN(percentage) || percentage < 0 || percentage > 100) {
        return createErrorResponse(
          "Protection percentage must be between 0 and 100",
        );
      }

      if (isNaN(min) || min < 0) {
        return createErrorResponse("Minimum price must be 0 or greater");
      }

      if (isNaN(max) || max <= min) {
        return createErrorResponse(
          "Maximum price must be greater than minimum price",
        );
      }

      if (isNaN(count) || count < 2 || count > 100) {
        return createErrorResponse("Variant count must be between 2 and 100");
      }

      let marketsConfigArray: Array<{ iso: string; maxOrderValue: number }> =
        [];
      try {
        marketsConfigArray = marketsConfig
          ? parseMarketsConfig(marketsConfig)
          : [];

        for (const market of marketsConfigArray) {
          if (
            !market.iso ||
            typeof market.iso !== "string" ||
            market.iso.length !== 2
          ) {
            return createErrorResponse(
              "Each market must have a valid 2-character ISO code",
            );
          }
          if (
            typeof market.maxOrderValue !== "number" ||
            market.maxOrderValue < 0
          ) {
            return createErrorResponse(
              "Each market must have a valid max order value (0 or greater)",
            );
          }
        }
      } catch (error) {
        return createErrorResponse("Invalid markets configuration format");
      }

      const priceStep = (max - min) / (count - 1);
      const variants: ProductVariantSetInput[] = [];

      for (let i = 0; i < count; i++) {
        const price = (min + priceStep * i).toFixed(2);
        variants.push({
          price,
          taxable: false,
          inventoryPolicy: ProductVariantInventoryPolicy.Continue,
          inventoryItem: {
            requiresShipping: false,
            tracked: false,
          },
          optionValues: [
            {
              optionName: "Protection Level",
              name: `Level ${i + 1}`,
            },
          ],
        });
      }

      const productResponse = await GraphQL.execute<
        ProductSetMutation,
        ProductSetMutationVariables
      >(admin, PRODUCT_SET, {
        variables: {
          input: {
            title: "Package Protection",
            descriptionHtml:
              "<p>Protect your package against loss, theft, or damage during shipping.</p>",
            productType: "Insurance",
            vendor: "Package Protection",
            tags: ["package-protection", "package-protection-standard"],
            status: ProductStatus.Active,
            productOptions: [
              {
                name: "Protection Level",
                values: Array.from({ length: count }, (_, i) => ({
                  name: `Level ${i + 1}`,
                })),
              },
            ],
            variants,
            files: [
              {
                originalSource: `${process.env.SHOPIFY_APP_URL}/package-protection-logo.png`,
                alt: "Package Protection Logo",
                contentType: FileContentType.Image,
                filename: "package-protection-logo.png",
              },
            ],
            metafields: [
              {
                namespace: "seo",
                key: "hidden",
                type: "number_integer",
                value: "1",
              },
            ],
          },
        },
      });

      if (productResponse?.productSet?.userErrors?.length) {
        return createErrorResponse(
          `Failed to create product: ${productResponse.productSet.userErrors.map((e) => e.message).join(", ")}`,
        );
      }

      const product = productResponse?.productSet?.product;
      if (!product) {
        return createErrorResponse(
          "Failed to create product - no product returned",
        );
      }

      const productId = product.id;

      const onlineStorePublicationId = await getOnlineStorePublicationId(admin);
      if (onlineStorePublicationId) {
        const publishResponse = await GraphQL.execute<ProductPublishMutation>(
          admin,
          PRODUCT_PUBLISH,
          {
            variables: {
              id: productId,
              input: [{ publicationId: onlineStorePublicationId }],
            },
          },
        );

        const publishErrors = publishResponse?.publishablePublish?.userErrors;
        if (publishErrors && publishErrors.length > 0) {
          return createErrorResponse(
            `Product created but failed to publish to online store: ${publishErrors.map((e: any) => e.message).join(", ")}`,
          );
        }
      }

      const updatedSettings: ShopSettings["packageProtection"] = {
        enabled: true,
        implementationType: "standard",
        productId,
        protectionPercentage: percentage,
        marketsConfig: marketsConfigArray,
        standardConfig: {
          minPrice: min,
          maxPrice: max,
          variantCount: count,
        },
      };

      const settingsResult = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: "packageProtection",
          sectionData: updatedSettings,
        },
      });

      if (!settingsResult.success) {
        return createErrorResponse(
          `Failed to save settings: ${settingsResult.error}`,
        );
      }

      const metafieldResult = await updateShippingProtectionMetafield(
        admin,
        session,
        updatedSettings,
      );
      if (!metafieldResult.success) {
        return createErrorResponse(
          `Failed to sync to metaobject storage: ${metafieldResult.error}`,
        );
      }

      return createSuccessResponse(
        {
          product,
          settings: settingsResult.data,
          metaobject: metafieldResult.metaobject,
          operation: metafieldResult.operation,
        },
        `Package Protection product created and published to online store successfully with ${count} variants! Metaobject ${metafieldResult.operation}.`,
      );
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : "An unexpected error occurred",
      );
    }
  },

  update_settings: async ({ admin, session, input }) => {
    try {
      const { protectionPercentage, marketsConfig } = input;
      const percentage = parseFloat(protectionPercentage);

      if (isNaN(percentage) || percentage < 0 || percentage > 100) {
        return createErrorResponse(
          "Protection percentage must be between 0 and 100",
        );
      }

      let marketsConfigArray: Array<{ iso: string; maxOrderValue: number }> =
        [];
      try {
        marketsConfigArray = marketsConfig
          ? parseMarketsConfig(marketsConfig)
          : [];

        for (const market of marketsConfigArray) {
          if (
            !market.iso ||
            typeof market.iso !== "string" ||
            market.iso.length !== 2
          ) {
            return createErrorResponse(
              "Each market must have a valid 2-character ISO code",
            );
          }
          if (
            typeof market.maxOrderValue !== "number" ||
            market.maxOrderValue < 0
          ) {
            return createErrorResponse(
              "Each market must have a valid max order value (0 or greater)",
            );
          }
        }
      } catch (error) {
        return createErrorResponse("Invalid markets configuration format");
      }

      const settings = await getShopSettings(session.shop);
      const currentShippingProtection = settings?.packageProtection || {};

      const updatedSettings: ShopSettings["packageProtection"] = {
        ...currentShippingProtection,
        protectionPercentage: percentage,
        marketsConfig: marketsConfigArray,
      };

      const result = await settingsActions.updateSettingsSection({
        admin,
        session,
        input: {
          sectionKey: "packageProtection",
          sectionData: updatedSettings,
        },
      });

      if (result.success) {
        const metafieldResult = await updateShippingProtectionMetafield(
          admin,
          session,
          updatedSettings,
        );
        if (!metafieldResult.success) {
          return createErrorResponse(
            `Failed to sync to metaobject storage: ${metafieldResult.error}`,
          );
        }

        return createSuccessResponse(
          {
            settings: result.data,
            metaobject: metafieldResult.metaobject,
            operation: metafieldResult.operation,
          },
          `Package protection settings updated successfully! Metaobject ${metafieldResult.operation}.`,
        );
      } else {
        return createErrorResponse(result.error || "Failed to update settings");
      }
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : "An unexpected error occurred",
      );
    }
  },

  reset_configuration: async ({ admin, session }) => {
    try {
      const resetSettings: ShopSettings["packageProtection"] = {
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
          sectionKey: "packageProtection",
          sectionData: resetSettings,
        },
      });

      if (!result.success) {
        return createErrorResponse(
          result.message || "Failed to reset settings",
        );
      }

      const metafieldResult = await updateShippingProtectionMetafield(
        admin,
        session,
        resetSettings,
      );

      if (!metafieldResult.success) {
        return createErrorResponse(
          `Settings reset but failed to update metaobject storage: ${metafieldResult.error}`,
        );
      }

      return createSuccessResponse(
        {
          settings: result.data,
          metaobject: metafieldResult.metaobject,
          operation: metafieldResult.operation,
        },
        `Package protection configuration reset successfully! Metaobject ${metafieldResult.operation} to disabled state.`,
      );
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : "An unexpected error occurred",
      );
    }
  },

  remove_metafield: async ({ admin, session }) => {
    try {
      const resetSettings: ShopSettings["packageProtection"] = {
        enabled: false,
        implementationType: undefined,
        productId: null,
        protectionPercentage: 0,
        marketsConfig: [],
        standardConfig: undefined,
      };

      const metafieldResult = await updateShippingProtectionMetafield(
        admin,
        session,
        resetSettings,
      );

      if (!metafieldResult.success) {
        return createErrorResponse(
          `Failed to update metaobject storage: ${metafieldResult.error}`,
        );
      }

      return createSuccessResponse(
        {
          metaobject: metafieldResult.metaobject,
          operation: metafieldResult.operation,
        },
        `Package protection metaobject ${metafieldResult.operation} to disabled state!`,
      );
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : "An unexpected error occurred",
      );
    }
  },

  startPackageProtectionFulfillment: async ({ admin, session }) => {
    try {
      const { ShopifyBulk } = await import("../utils/shopify-bulk.server");
      const { GET_ORDERS_FOR_PACKAGE_PROTECTION_FULFILLMENT } = await import(
        "../graphql/admin"
      );
      const { AdminOperationType } = await import("../types/Utils");

      const operation = await ShopifyBulk.query(
        admin,
        session.shop,
        GET_ORDERS_FOR_PACKAGE_PROTECTION_FULFILLMENT,
        AdminOperationType.PACKAGE_PROTECTION_BULK_FULFILLMENT,
        {
          metadata: {
            description: "Bulk package protection fulfillment operation",
          },
        },
      );

      return createSuccessResponse(
        operation,
        "Package protection fulfillment job started. Orders with unfulfilled package protection will be processed automatically.",
      );
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : "An unexpected error occurred",
      );
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "package-protection-setup",
});

export default function PackageProtectionSetupPage() {
  const { setupStatus, settings, shopName, error } =
    useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();

  const [selectedImplementation, setSelectedImplementation] = useState<
    "plus" | "standard" | null
  >(setupStatus.implementationType);
  const [minPrice, setMinPrice] = useState("5.00");
  const [maxPrice, setMaxPrice] = useState("25.00");
  const [variantCount, setVariantCount] = useState("5");
  const [protectionPercentage, setProtectionPercentage] = useState(
    setupStatus.protectionPercentage.toString(),
  );
  const [marketsConfig, setMarketsConfig] = useState<
    Array<{ iso: string; maxOrderValue: number }>
  >(
    setupStatus.marketsConfig?.filter(
      (market): market is { iso: string; maxOrderValue: number } =>
        market !== null,
    ) || [],
  );
  const [isEditing, setIsEditing] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);

  const [newMarketIso, setNewMarketIso] = useState("");
  const [newMarketMaxOrderValue, setNewMarketMaxOrderValue] = useState("0");

  const isSubmitting = navigation.state === "submitting";

  useActionToast(actionData);
  useLoaderToast({ error }, "error", {
    errorMessage:
      error || "Failed to load setup data. Please refresh the page.",
  });

  const getProductUrl = (productId: string) => {
    const cleanId = renderShopifyId(productId, GID.PRODUCT).id;
    return `https://admin.shopify.com/store/${shopName}/products/${cleanId}`;
  };

  const getVariantUrl = (productId: string, variantId: string) => {
    const cleanProductId = renderShopifyId(productId, GID.PRODUCT).id;
    const cleanVariantId = renderShopifyId(variantId, GID.PRODUCTVARIANT).id;
    return `https://admin.shopify.com/store/${shopName}/products/${cleanProductId}/variants/${cleanVariantId}`;
  };

  const handleResetConfiguration = () => {
    if (
      confirm(
        "Are you sure you want to reset the package protection configuration? This will not delete the existing product.",
      )
    ) {
      submit({ action: "reset_configuration" }, { method: "post" });
    }
  };

  const handleAddMarket = () => {
    if (!newMarketIso.trim()) return;

    const iso = newMarketIso.toUpperCase();
    const maxOrderValue = parseFloat(newMarketMaxOrderValue) || 0;

    if (marketsConfig.some((market) => market.iso === iso)) {
      return;
    }

    setMarketsConfig([...marketsConfig, { iso, maxOrderValue }]);
    setNewMarketIso("");
    setNewMarketMaxOrderValue("0");
  };

  const handleRemoveMarket = (isoToRemove: string) => {
    setMarketsConfig(
      marketsConfig.filter((market) => market.iso !== isoToRemove),
    );
  };

  const handleVariantCountChange = (value: string) => {
    setVariantCount(value);

    const numValue = parseInt(value);
    if (!isNaN(numValue) && numValue < 2) {
      setVariantCount("2");
    } else if (!isNaN(numValue) && numValue > 100) {
      setVariantCount("100");
    }
  };

  const getStatusBadge = () => {
    if (setupStatus.isConfigured && setupStatus.productExists) {
      return (
        <Badge tone="success" icon={CheckCircleIcon}>
          Configured
        </Badge>
      );
    } else if (setupStatus.isConfigured && !setupStatus.productExists) {
      return (
        <Badge tone="attention" icon={AlertCircleIcon}>
          Product Missing
        </Badge>
      );
    } else {
      return (
        <Badge tone="critical" icon={XCircleIcon}>
          Not Configured
        </Badge>
      );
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
      prices.push((min + priceStep * i).toFixed(2));
    }

    return prices;
  };

  const tabs = [
    {
      id: "overview",
      content: "Overview",
      accessibilityLabel: "Overview tab",
      panelID: "overview-content",
    },
    {
      id: "configuration",
      content: "Configuration",
      accessibilityLabel: "Configuration tab",
      panelID: "configuration-content",
    },
    {
      id: "operations",
      content: "Operations",
      accessibilityLabel: "Operations tab",
      panelID: "operations-content",
    },
  ];

  return (
    <Page
      backAction={{ content: "Setup", url: "/app/setup" }}
      title="Package Protection Setup"
      subtitle="Configure package protection for your store"
      primaryAction={
        setupStatus.isConfigured
          ? {
              content: "Reset Configuration",
              destructive: true,
              onAction: handleResetConfiguration,
              loading:
                isSubmitting &&
                navigation.formData?.get("action") === "reset_configuration",
            }
          : undefined
      }
      secondaryActions={
        setupStatus.isConfigured
          ? [
              {
                content: "View Analytics",
                url: "/app/setup/package-protection/stats",
              },
            ]
          : undefined
      }
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="600">
            <Card>
              <BlockStack gap="400">
                <InlineStack gap="400" align="space-between">
                  <InlineStack gap="200" align="start">
                    <Text as="span">
                      <Icon source={PackageIcon} />
                    </Text>
                    <Text as="h2" variant="headingMd">
                      Package Protection Status
                    </Text>
                  </InlineStack>
                  {getStatusBadge()}
                </InlineStack>

                {setupStatus.isConfigured && (
                  <Grid>
                    <Grid.Cell
                      columnSpan={{ xs: 6, sm: 3, md: 3, lg: 6, xl: 6 }}
                    >
                      <Box
                        background="bg-surface-secondary"
                        padding="400"
                        borderRadius="200"
                      >
                        <BlockStack gap="200">
                          <Text as="dt" variant="bodyMd" tone="subdued">
                            Implementation
                          </Text>
                          <Text as="dd" variant="headingSm">
                            {setupStatus.implementationType === "plus"
                              ? "Shopify Plus"
                              : "Standard"}
                          </Text>
                        </BlockStack>
                      </Box>
                    </Grid.Cell>
                    <Grid.Cell
                      columnSpan={{ xs: 6, sm: 3, md: 3, lg: 6, xl: 6 }}
                    >
                      <Box
                        background="bg-surface-secondary"
                        padding="400"
                        borderRadius="200"
                      >
                        <BlockStack gap="200">
                          <Text as="dt" variant="bodyMd" tone="subdued">
                            Protection Rate
                          </Text>
                          <Text as="dd" variant="headingSm">
                            {setupStatus.protectionPercentage}%
                          </Text>
                        </BlockStack>
                      </Box>
                    </Grid.Cell>
                    <Grid.Cell
                      columnSpan={{ xs: 6, sm: 3, md: 3, lg: 6, xl: 6 }}
                    >
                      <Box
                        background="bg-surface-secondary"
                        padding="400"
                        borderRadius="200"
                      >
                        <BlockStack gap="200">
                          <Text as="dt" variant="bodyMd" tone="subdued">
                            Markets
                          </Text>
                          <Text as="dd" variant="headingSm">
                            {setupStatus.marketsConfig.length > 0
                              ? `${setupStatus.marketsConfig.length} configured`
                              : "All markets"}
                          </Text>
                        </BlockStack>
                      </Box>
                    </Grid.Cell>
                    <Grid.Cell
                      columnSpan={{ xs: 6, sm: 3, md: 3, lg: 6, xl: 6 }}
                    >
                      <Box
                        background="bg-surface-secondary"
                        padding="400"
                        borderRadius="200"
                      >
                        <BlockStack gap="200">
                          <Text as="dt" variant="bodyMd" tone="subdued">
                            Product Status
                          </Text>
                          <Text as="dd" variant="headingSm">
                            {setupStatus.productExists ? (
                              <Link
                                url={getProductUrl(setupStatus.productId!)}
                                target="_blank"
                              >
                                View Product
                              </Link>
                            ) : (
                              <Text as="span" tone="critical">
                                Missing
                              </Text>
                            )}
                          </Text>
                        </BlockStack>
                      </Box>
                    </Grid.Cell>
                  </Grid>
                )}
              </BlockStack>
            </Card>

            {setupStatus.isConfigured &&
              (setupStatus.metafieldExists ||
                setupStatus.jsonMetafieldExists) && (
                <Banner
                  title="Configuration Synced"
                  tone="success"
                  icon={CheckCircleIcon}
                >
                  <Text as="p">
                    Package protection configuration has been successfully
                    stored in shop metafields using both metaobjects and JSON
                    format.
                  </Text>
                </Banner>
              )}

            <Card>
              <Tabs
                tabs={tabs}
                selected={selectedTab}
                onSelect={setSelectedTab}
              >
                <Box padding="400">
                  {selectedTab === 0 && (
                    <BlockStack gap="400">
                      <Text as="h3" variant="headingMd">
                        Configuration Overview
                      </Text>

                      {setupStatus.isConfigured ? (
                        <DescriptionList
                          items={[
                            {
                              term: "Implementation Type",
                              description:
                                setupStatus.implementationType === "plus"
                                  ? "Shopify Plus"
                                  : "Standard",
                            },
                            {
                              term: "Product",
                              description: setupStatus.productId ? (
                                <Link
                                  url={getProductUrl(setupStatus.productId)}
                                  target="_blank"
                                >
                                  View in Shopify Admin
                                </Link>
                              ) : (
                                "Not set"
                              ),
                            },
                            ...(setupStatus.implementationType === "plus" &&
                            setupStatus.variantId
                              ? [
                                  {
                                    term: "Default Variant",
                                    description: (
                                      <Link
                                        url={getVariantUrl(
                                          setupStatus.productId!,
                                          setupStatus.variantId,
                                        )}
                                        target="_blank"
                                      >
                                        View Variant
                                      </Link>
                                    ),
                                  },
                                ]
                              : []),
                            {
                              term: "Markets Configuration",
                              description:
                                setupStatus.marketsConfig.length > 0
                                  ? setupStatus.marketsConfig
                                      .filter(
                                        (
                                          market,
                                        ): market is {
                                          iso: string;
                                          maxOrderValue: number;
                                        } => market !== null,
                                      )
                                      .map(
                                        (market) =>
                                          `${market.iso}: ${market.maxOrderValue > 0 ? `$${market.maxOrderValue} max` : "No limit"}`,
                                      )
                                      .join(", ")
                                  : "All markets (no restrictions)",
                            },
                            ...(setupStatus.implementationType === "standard" &&
                            setupStatus.standardConfig
                              ? [
                                  {
                                    term: "Price Range",
                                    description: `$${setupStatus.standardConfig.minPrice} - $${setupStatus.standardConfig.maxPrice} (${setupStatus.standardConfig.variantCount} variants)`,
                                  },
                                ]
                              : []),
                          ]}
                        />
                      ) : (
                        <Text as="p" variant="bodyMd" tone="subdued">
                          Package protection is not configured yet. Use the
                          Configuration tab to set it up.
                        </Text>
                      )}
                    </BlockStack>
                  )}

                  {selectedTab === 1 && (
                    <BlockStack gap="500">
                      {!setupStatus.isConfigured ? (
                        <>
                          <BlockStack gap="400">
                            <Text as="h3" variant="headingMd">
                              Choose Implementation Type
                            </Text>
                            <BlockStack gap="300">
                              <RadioButton
                                label="Shopify Plus"
                                helpText="Creates a single digital product with $0 price - ideal for dynamic pricing"
                                checked={selectedImplementation === "plus"}
                                id="implementation-plus"
                                name="implementation"
                                onChange={() =>
                                  setSelectedImplementation("plus")
                                }
                              />
                              <RadioButton
                                label="Standard Plan"
                                helpText="Creates a product with multiple price variants for fixed pricing tiers"
                                checked={selectedImplementation === "standard"}
                                id="implementation-standard"
                                name="implementation"
                                onChange={() =>
                                  setSelectedImplementation("standard")
                                }
                              />
                            </BlockStack>
                          </BlockStack>

                          <Divider />

                          {selectedImplementation === "plus" && (
                            <Card background="bg-surface-secondary">
                              <BlockStack gap="400">
                                <InlineStack gap="200">
                                  <Text as="span">
                                    <Icon source={SettingsIcon} />
                                  </Text>
                                  <Text as="h4" variant="headingSm">
                                    Shopify Plus Configuration
                                  </Text>
                                </InlineStack>

                                <Text as="p" variant="bodyMd">
                                  This will create a digital product called
                                  "Package Protection" with $0.00 price, perfect
                                  for dynamic pricing through cart transforms
                                  and checkout extensions.
                                </Text>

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

                                <Collapsible
                                  open={true}
                                  id="markets-config"
                                  transition={{
                                    duration: "150ms",
                                    timingFunction: "ease",
                                  }}
                                >
                                  <BlockStack gap="300">
                                    <Text as="h5" variant="headingXs">
                                      Markets Configuration
                                    </Text>
                                    <Text
                                      as="p"
                                      variant="bodyMd"
                                      tone="subdued"
                                    >
                                      Configure which markets can use package
                                      protection. Leave empty to allow all
                                      markets.
                                    </Text>

                                    <InlineStack gap="200">
                                      <TextField
                                        label="Country Code"
                                        value={newMarketIso}
                                        onChange={setNewMarketIso}
                                        placeholder="US"
                                        maxLength={2}
                                        autoComplete="off"
                                      />
                                      <TextField
                                        label="Max Order Value"
                                        type="number"
                                        value={newMarketMaxOrderValue}
                                        onChange={setNewMarketMaxOrderValue}
                                        min={0}
                                        step={0.01}
                                        helpText="0 = no limit"
                                        autoComplete="off"
                                      />
                                      <Button
                                        onClick={handleAddMarket}
                                        disabled={!newMarketIso.trim()}
                                      >
                                        Add
                                      </Button>
                                    </InlineStack>

                                    {marketsConfig.length > 0 && (
                                      <Box
                                        background="bg-surface"
                                        padding="300"
                                        borderRadius="200"
                                      >
                                        <BlockStack gap="200">
                                          {marketsConfig.map((market) => (
                                            <InlineStack
                                              key={market.iso}
                                              gap="200"
                                              align="space-between"
                                            >
                                              <Text as="p">
                                                <strong>{market.iso}</strong>:{" "}
                                                {market.maxOrderValue > 0
                                                  ? `$${market.maxOrderValue} max`
                                                  : "No limit"}
                                              </Text>
                                              <Button
                                                size="micro"
                                                variant="plain"
                                                tone="critical"
                                                icon={DeleteIcon}
                                                onClick={() =>
                                                  handleRemoveMarket(market.iso)
                                                }
                                              />
                                            </InlineStack>
                                          ))}
                                        </BlockStack>
                                      </Box>
                                    )}
                                  </BlockStack>
                                </Collapsible>

                                <Button
                                  variant="primary"
                                  onClick={() => {
                                    submit(
                                      {
                                        action: "create_plus_product",
                                        protectionPercentage,
                                        marketsConfig:
                                          JSON.stringify(marketsConfig),
                                      },
                                      { method: "post" },
                                    );
                                  }}
                                  loading={
                                    isSubmitting &&
                                    navigation.formData?.get("action") ===
                                      "create_plus_product"
                                  }
                                >
                                  Create Plus Product
                                </Button>
                              </BlockStack>
                            </Card>
                          )}

                          {selectedImplementation === "standard" && (
                            <Card background="bg-surface-secondary">
                              <BlockStack gap="400">
                                <InlineStack gap="200">
                                  <Text as="span">
                                    <Icon source={SettingsIcon} />
                                  </Text>
                                  <Text as="h4" variant="headingSm">
                                    Standard Plan Configuration
                                  </Text>
                                </InlineStack>

                                <Text as="p" variant="bodyMd">
                                  This will create a product with multiple price
                                  variants for different protection levels.
                                </Text>

                                <Grid>
                                  <Grid.Cell
                                    columnSpan={{
                                      xs: 6,
                                      sm: 3,
                                      md: 3,
                                      lg: 6,
                                      xl: 6,
                                    }}
                                  >
                                    <TextField
                                      label="Minimum Price"
                                      type="number"
                                      value={minPrice}
                                      onChange={setMinPrice}
                                      prefix="$"
                                      min={0}
                                      step={0.01}
                                      autoComplete="off"
                                    />
                                  </Grid.Cell>
                                  <Grid.Cell
                                    columnSpan={{
                                      xs: 6,
                                      sm: 3,
                                      md: 3,
                                      lg: 6,
                                      xl: 6,
                                    }}
                                  >
                                    <TextField
                                      label="Maximum Price"
                                      type="number"
                                      value={maxPrice}
                                      onChange={setMaxPrice}
                                      prefix="$"
                                      min={0}
                                      step={0.01}
                                      autoComplete="off"
                                    />
                                  </Grid.Cell>
                                </Grid>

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

                                <Collapsible
                                  open={true}
                                  id="markets-config-standard"
                                  transition={{
                                    duration: "150ms",
                                    timingFunction: "ease",
                                  }}
                                >
                                  <BlockStack gap="300">
                                    <Text as="h5" variant="headingXs">
                                      Markets Configuration
                                    </Text>
                                    <Text
                                      as="p"
                                      variant="bodyMd"
                                      tone="subdued"
                                    >
                                      Configure which markets can use package
                                      protection. Leave empty to allow all
                                      markets.
                                    </Text>

                                    <InlineStack gap="200">
                                      <TextField
                                        label="Country Code"
                                        value={newMarketIso}
                                        onChange={setNewMarketIso}
                                        placeholder="US"
                                        maxLength={2}
                                        autoComplete="off"
                                      />
                                      <TextField
                                        label="Max Order Value"
                                        type="number"
                                        value={newMarketMaxOrderValue}
                                        onChange={setNewMarketMaxOrderValue}
                                        min={0}
                                        step={0.01}
                                        helpText="0 = no limit"
                                        autoComplete="off"
                                      />
                                      <Button
                                        onClick={handleAddMarket}
                                        disabled={!newMarketIso.trim()}
                                      >
                                        Add
                                      </Button>
                                    </InlineStack>

                                    {marketsConfig.length > 0 && (
                                      <Box
                                        background="bg-surface"
                                        padding="300"
                                        borderRadius="200"
                                      >
                                        <BlockStack gap="200">
                                          {marketsConfig.map((market) => (
                                            <InlineStack
                                              key={market.iso}
                                              gap="200"
                                              align="space-between"
                                            >
                                              <Text as="p">
                                                <strong>{market.iso}</strong>:{" "}
                                                {market.maxOrderValue > 0
                                                  ? `$${market.maxOrderValue} max`
                                                  : "No limit"}
                                              </Text>
                                              <Button
                                                size="micro"
                                                variant="plain"
                                                tone="critical"
                                                icon={DeleteIcon}
                                                onClick={() =>
                                                  handleRemoveMarket(market.iso)
                                                }
                                              />
                                            </InlineStack>
                                          ))}
                                        </BlockStack>
                                      </Box>
                                    )}
                                  </BlockStack>
                                </Collapsible>

                                {calculateVariantPrices().length > 0 && (
                                  <Box
                                    background="bg-surface"
                                    padding="300"
                                    borderRadius="200"
                                  >
                                    <BlockStack gap="200">
                                      <Text as="h5" variant="headingXs">
                                        Price Preview
                                      </Text>
                                      <Text
                                        as="p"
                                        variant="bodyMd"
                                        tone="subdued"
                                      >
                                        ${calculateVariantPrices().join(", $")}
                                      </Text>
                                    </BlockStack>
                                  </Box>
                                )}

                                <Button
                                  variant="primary"
                                  onClick={() => {
                                    submit(
                                      {
                                        action: "create_standard_product",
                                        protectionPercentage,
                                        marketsConfig:
                                          JSON.stringify(marketsConfig),
                                        minPrice,
                                        maxPrice,
                                        variantCount,
                                      },
                                      { method: "post" },
                                    );
                                  }}
                                  loading={
                                    isSubmitting &&
                                    navigation.formData?.get("action") ===
                                      "create_standard_product"
                                  }
                                >
                                  Create Standard Product
                                </Button>
                              </BlockStack>
                            </Card>
                          )}
                        </>
                      ) : (
                        <BlockStack gap="400">
                          <Text as="h3" variant="headingMd">
                            Update Settings
                          </Text>

                          <TextField
                            label="Protection Percentage"
                            type="number"
                            value={
                              isEditing
                                ? protectionPercentage
                                : setupStatus.protectionPercentage.toString()
                            }
                            onChange={setProtectionPercentage}
                            suffix="%"
                            helpText="Percentage used for protection calculations (0-100)"
                            min={0}
                            max={100}
                            autoComplete="off"
                            disabled={!isEditing}
                          />

                          <BlockStack gap="300">
                            <Text as="h5" variant="headingXs">
                              Markets Configuration
                            </Text>

                            {!isEditing ? (
                              <Box
                                background="bg-surface-secondary"
                                padding="300"
                                borderRadius="200"
                              >
                                <BlockStack gap="200">
                                  <Text as="p" variant="bodyMd" tone="subdued">
                                    {setupStatus.marketsConfig.length > 0
                                      ? "Configured markets:"
                                      : "All markets allowed (no restrictions)"}
                                  </Text>
                                  {setupStatus.marketsConfig.length > 0 && (
                                    <BlockStack gap="100">
                                      {setupStatus.marketsConfig
                                        .filter(
                                          (
                                            market,
                                          ): market is {
                                            iso: string;
                                            maxOrderValue: number;
                                          } => market !== null,
                                        )
                                        .map((market) => (
                                          <Text
                                            key={market.iso}
                                            as="p"
                                            variant="bodyMd"
                                          >
                                            <strong>{market.iso}</strong>:{" "}
                                            {market.maxOrderValue > 0
                                              ? `$${market.maxOrderValue} max`
                                              : "No limit"}
                                          </Text>
                                        ))}
                                    </BlockStack>
                                  )}
                                </BlockStack>
                              </Box>
                            ) : (
                              <Collapsible
                                open={true}
                                id="markets-config-update"
                                transition={{
                                  duration: "150ms",
                                  timingFunction: "ease",
                                }}
                              >
                                <BlockStack gap="300">
                                  <Text as="p" variant="bodyMd" tone="subdued">
                                    Configure which markets can use package
                                    protection. Leave empty to allow all
                                    markets.
                                  </Text>

                                  <InlineStack gap="200">
                                    <TextField
                                      label="Country Code"
                                      value={newMarketIso}
                                      onChange={setNewMarketIso}
                                      placeholder="US"
                                      maxLength={2}
                                      autoComplete="off"
                                    />
                                    <TextField
                                      label="Max Order Value"
                                      type="number"
                                      value={newMarketMaxOrderValue}
                                      onChange={setNewMarketMaxOrderValue}
                                      min={0}
                                      step={0.01}
                                      helpText="0 = no limit"
                                      autoComplete="off"
                                    />
                                    <Button
                                      onClick={handleAddMarket}
                                      disabled={!newMarketIso.trim()}
                                    >
                                      Add
                                    </Button>
                                  </InlineStack>

                                  {marketsConfig.length > 0 && (
                                    <Box
                                      background="bg-surface"
                                      padding="300"
                                      borderRadius="200"
                                    >
                                      <BlockStack gap="200">
                                        <Text as="h6" variant="headingXs">
                                          Configured Markets
                                        </Text>
                                        {marketsConfig.map((market) => (
                                          <InlineStack
                                            key={market.iso}
                                            gap="200"
                                            align="space-between"
                                          >
                                            <Text as="p">
                                              <strong>{market.iso}</strong>:{" "}
                                              {market.maxOrderValue > 0
                                                ? `$${market.maxOrderValue} max`
                                                : "No limit"}
                                            </Text>
                                            <Button
                                              size="micro"
                                              variant="plain"
                                              tone="critical"
                                              icon={DeleteIcon}
                                              onClick={() =>
                                                handleRemoveMarket(market.iso)
                                              }
                                            />
                                          </InlineStack>
                                        ))}
                                      </BlockStack>
                                    </Box>
                                  )}
                                </BlockStack>
                              </Collapsible>
                            )}
                          </BlockStack>

                          <InlineStack gap="200">
                            {!isEditing ? (
                              <Button
                                onClick={() => {
                                  setIsEditing(true);
                                  setMarketsConfig(
                                    setupStatus.marketsConfig?.filter(
                                      (
                                        market,
                                      ): market is {
                                        iso: string;
                                        maxOrderValue: number;
                                      } => market !== null,
                                    ) || [],
                                  );
                                  setProtectionPercentage(
                                    setupStatus.protectionPercentage.toString(),
                                  );
                                }}
                              >
                                Edit Settings
                              </Button>
                            ) : (
                              <>
                                <Button
                                  variant="primary"
                                  onClick={() => {
                                    submit(
                                      {
                                        action: "update_settings",
                                        protectionPercentage,
                                        marketsConfig:
                                          JSON.stringify(marketsConfig),
                                      },
                                      { method: "post" },
                                    );
                                    setIsEditing(false);
                                  }}
                                  loading={
                                    isSubmitting &&
                                    navigation.formData?.get("action") ===
                                      "update_settings"
                                  }
                                >
                                  Save Changes
                                </Button>
                                <Button
                                  onClick={() => {
                                    setIsEditing(false);
                                    setMarketsConfig(
                                      setupStatus.marketsConfig?.filter(
                                        (
                                          market,
                                        ): market is {
                                          iso: string;
                                          maxOrderValue: number;
                                        } => market !== null,
                                      ) || [],
                                    );
                                    setProtectionPercentage(
                                      setupStatus.protectionPercentage.toString(),
                                    );
                                    setNewMarketIso("");
                                    setNewMarketMaxOrderValue("0");
                                  }}
                                >
                                  Cancel
                                </Button>
                              </>
                            )}
                          </InlineStack>
                        </BlockStack>
                      )}
                    </BlockStack>
                  )}

                  {selectedTab === 2 && (
                    <BlockStack gap="500">
                      <Text as="h3" variant="headingMd">
                        Bulk Operations
                      </Text>

                      {setupStatus.isConfigured ? (
                        <Card>
                          <BlockStack gap="400">
                            <InlineStack gap="200">
                              <Text as="span">
                                <Icon source={PlayIcon} />
                              </Text>
                              <Text as="h4" variant="headingSm">
                                Bulk Package Protection Fulfillment
                              </Text>
                            </InlineStack>

                            <Text as="p" variant="bodyMd" tone="subdued">
                              Process orders that had package protection added
                              before webhook automation was enabled. This
                              operation will automatically fulfill package
                              protection items for orders where all regular
                              items are already fulfilled.
                            </Text>

                            <Banner
                              title="Important"
                              tone="warning"
                              icon={InfoIcon}
                            >
                              <Text as="p">
                                This operation will process all orders with
                                unfulfilled package protection items. Make sure
                                to review your orders before running this
                                operation. The process will only fulfill package
                                protection items for orders where all regular
                                products have already been fulfilled.
                              </Text>
                            </Banner>

                            <Button
                              variant="primary"
                              tone="critical"
                              icon={PlayIcon}
                              onClick={() => {
                                submit(
                                  {
                                    action: "startPackageProtectionFulfillment",
                                  },
                                  {
                                    method: "post",
                                  },
                                );
                              }}
                              loading={
                                navigation.state === "submitting" &&
                                navigation.formData?.get("action") ===
                                  "startPackageProtectionFulfillment"
                              }
                            >
                              Process Unfulfilled Package Protection Orders
                            </Button>
                          </BlockStack>
                        </Card>
                      ) : (
                        <Text as="p" variant="bodyMd" tone="subdued">
                          Configure package protection first to access bulk
                          operations.
                        </Text>
                      )}
                    </BlockStack>
                  )}
                </Box>
              </Tabs>
            </Card>

            {setupStatus.isConfigured && (
              <Card background="bg-surface-success">
                <BlockStack gap="400">
                  <InlineStack gap="200">
                    <Text as="span" tone="success">
                      <Icon source={CheckCircleIcon} />
                    </Text>
                    <Text as="h3" variant="headingSm" tone="success">
                      Next Steps
                    </Text>
                  </InlineStack>

                  <Text as="p" variant="bodyMd">
                    Your package protection is configured! Here's what to do
                    next:
                  </Text>

                  {setupStatus.implementationType === "plus" ? (
                    <BlockStack gap="200">
                      <Text as="p" variant="bodyMd">
                        <strong>1. Product Configuration:</strong> Customize the
                        product in Shopify Admin - add descriptions, images, or
                        additional tags.
                      </Text>
                      <Text as="p" variant="bodyMd">
                        <strong>2. Checkout UI Extension:</strong> Add the UI
                        extension to checkout at the desired placement.
                      </Text>
                      <Text as="p" variant="bodyMd">
                        <strong>3. Cart Transform Function:</strong> Enable the
                        cart transform function from the Functions tab.
                      </Text>
                      <Text as="p" variant="bodyMd">
                        <strong>4. Theme App Embed:</strong> Enable the theme
                        app embed to add package protection functionality.
                      </Text>
                    </BlockStack>
                  ) : (
                    <BlockStack gap="200">
                      <Text as="p" variant="bodyMd">
                        <strong>1. Product Review:</strong> Review and customize
                        the created product in Shopify Admin.
                      </Text>
                      <Text as="p" variant="bodyMd">
                        <strong>2. Theme App Embed:</strong> Enable the theme
                        app embed to add package protection functionality.
                      </Text>
                    </BlockStack>
                  )}
                </BlockStack>
              </Card>
            )}

            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingSm">
                  About Package Protection
                </Text>
                <Text as="p" variant="bodyMd">
                  Package protection allows customers to add insurance to their
                  orders to protect against loss or damage during shipping. The
                  setup process is now fully automated - simply choose your
                  implementation type and the system will handle product
                  creation, metafield configuration, and publishing.
                </Text>

                <Text as="h4" variant="headingXs">
                  Implementation Types:
                </Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodyMd">
                    <strong>Shopify Plus:</strong> Creates a single digital
                    product with $0 price. The protection amount is calculated
                    dynamically based on your configured percentage.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>Standard Plan:</strong> Creates a product with
                    multiple price variants based on your specified range. Each
                    variant represents a different protection level.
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
                    • Protection percentage (the only setting you need to
                    manage)
                  </Text>
                  <Text as="p" variant="bodySm">
                    • Price range and variant count (Standard plan only)
                  </Text>
                </BlockStack>

                {(setupStatus.isConfigured || selectedImplementation) && (
                  <BlockStack gap="300">
                    <Text as="h4" variant="headingXs">
                      Next Steps for{" "}
                      {setupStatus.implementationType === "plus" ||
                      selectedImplementation === "plus"
                        ? "Shopify Plus"
                        : "Standard"}{" "}
                      Implementation:
                    </Text>

                    {setupStatus.implementationType === "plus" ||
                    selectedImplementation === "plus" ? (
                      <BlockStack gap="200">
                        <Text as="p" variant="bodyMd">
                          <strong>1. Product Configuration:</strong> Customize
                          the product in Shopify Admin - add descriptions,
                          images, or additional tags. Remove from target
                          collections to avoid unwanted impact on package prices
                          or discounts.
                        </Text>
                        <Text as="p" variant="bodyMd">
                          <strong>2. Checkout UI Extension:</strong> Add the UI
                          extension to the checkout at the desired placement.
                          The variant ID and protection percentage are
                          automatically pre-configured using metaobjects.
                        </Text>
                        <Text as="p" variant="bodyMd">
                          <strong>3. Cart Transform Function:</strong> Enable
                          the cart transform function from the Functions tab in
                          the app. All configuration is automatically
                          synchronized through metaobjects.
                        </Text>
                        <Text as="p" variant="bodyMd">
                          <strong>4. Theme App Embed:</strong> Enable the theme
                          app embed to add package protection functionality to
                          your theme. Configuration is automatically linked
                          through shop metafields.
                        </Text>
                        <Text as="p" variant="bodyMd" tone="success">
                          <strong>Automated Configuration:</strong> All
                          extensions automatically read the variant ID and
                          protection percentage from shop metaobjects - no
                          manual linking required!
                        </Text>
                      </BlockStack>
                    ) : (
                      <BlockStack gap="200">
                        <Text as="p" variant="bodyMd">
                          <strong>1. Product Review:</strong> Review and
                          customize the created product in Shopify Admin - add
                          descriptions, images, or additional tags. Remove from
                          target collections to avoid unwanted impact on package
                          prices or discounts.
                        </Text>
                        <Text as="p" variant="bodyMd">
                          <strong>2. Theme App Embed:</strong> Enable the theme
                          app embed to add package protection functionality to
                          your theme. Test that package protection is being
                          added to the cart automatically and updates correctly
                          when new products are added.
                        </Text>
                        <Text as="p" variant="bodyMd" tone="subdued">
                          <strong>Note:</strong> Standard implementation uses
                          predefined variant prices, so make sure the price
                          range and variants created meet your protection
                          coverage needs.
                        </Text>
                      </BlockStack>
                    )}
                  </BlockStack>
                )}

                <Text as="p" variant="bodyMd" tone="subdued">
                  The protection percentage setting is used by other parts of
                  the system to calculate recommended protection amounts. The
                  included markets setting allows you to restrict protection to
                  specific countries (leave empty for all markets). The max
                  order value setting limits the maximum order value that can be
                  covered in each market's local currency.
                </Text>

                <Text as="p" variant="bodyMd" tone="subdued">
                  Configuration data is stored using dual metafield approach:
                  structured metaobjects with proper product and variant
                  references (namespace: "$app:tmr_app", key:
                  "package_protection_config"), and JSON backup for
                  compatibility (key: "package_protection_config_json"). This
                  provides type-safe access for integrations while maintaining
                  flexibility and future extensibility.
                </Text>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
