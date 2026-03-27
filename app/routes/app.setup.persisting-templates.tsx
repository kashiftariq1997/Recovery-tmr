import type { LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "@remix-run/react";
import type React from "react";
import { Page, Layout, Card, Text, Button, BlockStack, InlineStack, Banner, Badge, Box, DataTable, EmptyState, ButtonGroup } from '@shopify/polaris';
import { useActionToast } from "../hooks/useActionToast";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { authenticate } from "../shopify.server";
import { GET_SHOP, GET_METAFIELD_DEFINITIONS, GET_SHOP_METAFIELD, GET_METAOBJECT_DEFINITION_BY_TYPE, GET_METAOBJECTS_BY_TYPE, CREATE_METAOBJECT_DEFINITION, CREATE_METAFIELD_DEFINITION, SET_SHOP_METAFIELD, DELETE_METAOBJECT_DEFINITION, DELETE_METAFIELD_DEFINITION, GET_METAFIELD_DEFINITIONS_BY_OWNER, DELETE_METAFIELDS, GET_METAFIELD_DEFINITION_BY_KEY } from "../graphql/admin";
import { GraphQL } from "../utils.server";
import { MetafieldAdminAccessInput, MetafieldCustomerAccountAccessInput, MetafieldDefinitionInput, MetafieldOwnerType, MetafieldsSetInput, MetafieldStorefrontAccessInput, MetaobjectAdminAccessInput, MetaobjectDefinitionCreateInput, MetaobjectStorefrontAccess } from "../types/codegen/admin/admin.types";
import { CreateMetafieldDefinitionMutation, CreateMetaobjectDefinitionMutation, GetMetaobjectDefinitionByTypeQuery, GetShopMetafieldQuery, GetMetaobjectsByTypeQuery, SetShopMetafieldMutation, GetShopQuery, DeleteMetaobjectDefinitionMutation, DeleteMetafieldDefinitionMutation, GetMetafieldDefinitionsByOwnerQuery, DeleteMetafieldsMutation, DeleteMetafieldsMutationVariables, DeleteMetafieldDefinitionMutationVariables, GetMetafieldDefinitionsQuery, GetMetafieldDefinitionByKeyQuery } from "../types/codegen/admin/admin.generated";

// Constants
const METAFIELD_NAMESPACE = "$app:tmr_app";
const PRODUCTION_METAFIELD_KEY = "persisting_templates_production";
const DEVELOPMENT_METAFIELD_KEY = "persisting_templates_development";
const METAOBJECT_TYPE = "persisting_template";

interface SetupStatus {
  productionMetafieldExists: boolean;
  developmentMetafieldExists: boolean;
  metaobjectDefinitionExists: boolean;
  productionMetafieldHasValues: boolean;
  developmentMetafieldHasValues: boolean;
  availableMetaobjectsCount: number;
  isFullyConfigured: boolean;
}

/**
 * Helper function to get the current shop's ID
 */
async function getShopId(admin: any): Promise<string> {
  const shopResponse = await GraphQL.execute<GetShopQuery>(admin, GET_SHOP);
  return shopResponse.shop.id;
}

/**
 * Loads the current status of the Persisting Templates setup
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  try {
    // Check if production metafield definition exists
    const productionMetafieldDefinitionResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(admin, GET_METAFIELD_DEFINITION_BY_KEY, {
      variables: {
        namespace: METAFIELD_NAMESPACE,
        key: PRODUCTION_METAFIELD_KEY,
        ownerType: MetafieldOwnerType.Shop
      }
    });

    const productionMetafieldDefinitionExists = !!productionMetafieldDefinitionResponse?.metafieldDefinitions?.edges?.[0]?.node;

    // Check if development metafield definition exists
    const developmentMetafieldDefinitionResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(admin, GET_METAFIELD_DEFINITION_BY_KEY, {
      variables: {
        namespace: METAFIELD_NAMESPACE,
        key: DEVELOPMENT_METAFIELD_KEY,
        ownerType: MetafieldOwnerType.Shop
      }
    });

    const developmentMetafieldDefinitionExists = !!developmentMetafieldDefinitionResponse?.metafieldDefinitions?.edges?.[0]?.node;

    // Get actual metafield values for display and counting
    const productionMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
      variables: {
        namespace: METAFIELD_NAMESPACE,
        key: PRODUCTION_METAFIELD_KEY
      }
    });

    const developmentMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
      variables: {
        namespace: METAFIELD_NAMESPACE,
        key: DEVELOPMENT_METAFIELD_KEY
      }
    });

    // Check if metaobject definition exists
    const metaobjectDefinitionResponse = await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(admin, GET_METAOBJECT_DEFINITION_BY_TYPE, {
      variables: {
        type: METAOBJECT_TYPE
      }
    });

    const persistingTemplatesDefinition = metaobjectDefinitionResponse?.metaobjectDefinitionByType;
    const metaobjectDefinitionExists = !!persistingTemplatesDefinition;

    // Check for actual metafield values (not just existence)
    const productionMetafieldHasValues = productionMetafieldDefinitionExists &&
      productionMetafieldResponse?.shop?.metafield?.jsonValue &&
      Array.isArray(productionMetafieldResponse.shop.metafield.jsonValue) &&
      productionMetafieldResponse.shop.metafield.jsonValue.length > 0;

    const developmentMetafieldHasValues = developmentMetafieldDefinitionExists &&
      developmentMetafieldResponse?.shop?.metafield?.jsonValue &&
      Array.isArray(developmentMetafieldResponse.shop.metafield.jsonValue) &&
      developmentMetafieldResponse.shop.metafield.jsonValue.length > 0;

    // Fetch available metaobjects if definition exists
    let availableMetaobjectsCount = 0;
    let availableMetaobjects = null;

    if (metaobjectDefinitionExists) {
      try {
        const metaobjectsResponse = await GraphQL.execute<GetMetaobjectsByTypeQuery>(admin, GET_METAOBJECTS_BY_TYPE, {
          variables: {
            type: METAOBJECT_TYPE,
            first: 50
          }
        });

        availableMetaobjects = metaobjectsResponse?.metaobjects?.edges || [];
        availableMetaobjectsCount = availableMetaobjects.length;
      } catch (error) {
        // Silently handle metaobjects fetch error
      }
    }

    const setupStatus: SetupStatus = {
      productionMetafieldExists: productionMetafieldDefinitionExists,
      developmentMetafieldExists: developmentMetafieldDefinitionExists,
      metaobjectDefinitionExists,
      productionMetafieldHasValues,
      developmentMetafieldHasValues,
      availableMetaobjectsCount,
      isFullyConfigured: productionMetafieldDefinitionExists && developmentMetafieldDefinitionExists && metaobjectDefinitionExists
    };

    return {
      setupStatus,
      productionMetafield: productionMetafieldResponse?.shop?.metafield,
      developmentMetafield: developmentMetafieldResponse?.shop?.metafield,
      metaobjectDefinition: persistingTemplatesDefinition,
      availableMetaobjects,
      error: null
    };
  } catch (error) {
    return {
      setupStatus: {
        productionMetafieldExists: false,
        developmentMetafieldExists: false,
        metaobjectDefinitionExists: false,
        productionMetafieldHasValues: false,
        developmentMetafieldHasValues: false,
        availableMetaobjectsCount: 0,
        isFullyConfigured: false
      },
      productionMetafield: null,
      developmentMetafield: null,
      metaobjectDefinition: null,
      availableMetaobjects: null,
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

const actionHandlers: ActionProcessor = {
  /**
   * Creates the metaobject definition for persisting templates
   */
  create_metaobject_definition: async ({ admin }) => {
    try {
      const metaobjectDefinitionInput = {
        type: METAOBJECT_TYPE,
        name: "Persisting Template",
        description: "A persisting template metaobject definition. Metaobjects of this type will be referenced by shop metafields for production and development environments.",
        access: {
          storefront: MetaobjectStorefrontAccess.PublicRead
        },
        capabilities: {
          publishable: {
            enabled: true
          },
          translatable: {
            enabled: true
          }
        },
        fieldDefinitions: [
          {
            key: "title",
            name: "Title",
            description: "Admin use only",
            required: false,
            type: "single_line_text_field",
          },
          {
            key: "template",
            name: "Template",
            description: "The target template name",
            required: true,
            type: "single_line_text_field"
          },
          {
            key: "global",
            name: "Global",
            description: "If checked the template will persist everywhere",
            required: false,
            type: "boolean"
          },
          {
            key: "surfaces",
            name: "Surfaces",
            description: "The surfaces the template will persist on.",
            required: false,
            type: "list.single_line_text_field",
            validations: [
              {
                name: "choices",
                value: JSON.stringify(["index", "collection", "product", "blog", "article", "page"])
              }
            ]
          },
          {
            key: "products",
            name: "Products",
            description: "If product is selected in the surfaces, only products listed here are considered, empty targets all.",
            required: false,
            type: "list.product_reference"
          },
          {
            key: "collections",
            name: "Collections",
            description: "If collection is selected in the surfaces, only those listed here are considered, empty targets all.",
            required: false,
            type: "list.collection_reference"
          },
          {
            key: "start_time",
            name: "Start time",
            description: "When the template becomes active (global validity period)",
            required: false,
            type: "date_time"
          },
          {
            key: "end_time",
            name: "End time",
            description: "When the template expires (global validity period)",
            required: false,
            type: "date_time"
          },
          {
            key: "time_to_live",
            name: "Time to Live",
            description: "How long the template persists for each visitor from their first visit (e.g., '1 week', '10 hours', '3 days'). Leave empty for indefinite persistence.",
            required: false,
            type: "single_line_text_field"
          }
        ]
      };

      const response = await GraphQL.execute<CreateMetaobjectDefinitionMutation>(admin, CREATE_METAOBJECT_DEFINITION, {
        variables: {
          definition: metaobjectDefinitionInput
        }
      });

      const userErrors = response?.metaobjectDefinitionCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to create delivery customization: ${JSON.stringify(userErrors)}`);
      }

      return createSuccessResponse(
        response?.metaobjectDefinitionCreate?.metaobjectDefinition,
        "Persisting Templates metaobject definition created successfully"
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Creates the production metafield definition
   */
  create_production_metafield: async ({ admin }) => {
    try {
      // Check if the metafield definition already exists
      const existingDefinitionResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(admin, GET_METAFIELD_DEFINITION_BY_KEY, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: PRODUCTION_METAFIELD_KEY,
          ownerType: MetafieldOwnerType.Shop
        }
      });

      const existingDefinition = existingDefinitionResponse?.metafieldDefinitions?.edges?.[0]?.node;
      if (existingDefinition) {
        return createSuccessResponse(
          existingDefinition,
          "Production metafield definition already exists"
        );
      }

      // First, fetch the metaobject definition to get its ID
      const metaobjectDefinitionResponse = await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(admin, GET_METAOBJECT_DEFINITION_BY_TYPE, {
        variables: {
          type: METAOBJECT_TYPE
        }
      });

      const metaobjectDefinition = metaobjectDefinitionResponse?.metaobjectDefinitionByType;
      if (!metaobjectDefinition?.id) {
        return createErrorResponse(`Metaobject definition '${METAOBJECT_TYPE}' not found. Please create it first.`);
      }

      const metafieldDefinitionInput: MetafieldDefinitionInput = {
        namespace: METAFIELD_NAMESPACE,
        key: PRODUCTION_METAFIELD_KEY,
        name: "Persisting Templates Production",
        description: "References to persisting template metaobjects for production environment",
        ownerType: MetafieldOwnerType.Shop,
        type: "list.metaobject_reference",
        validations: [
          {
            name: "metaobject_definition_id",
            value: JSON.stringify([metaobjectDefinition.id])
          }
        ],
        access: {
          admin: MetafieldAdminAccessInput.MerchantReadWrite,
          storefront: MetafieldStorefrontAccessInput.PublicRead,
          customerAccount: MetafieldCustomerAccountAccessInput.ReadWrite
        },
      };

      const response = await GraphQL.execute<CreateMetafieldDefinitionMutation>(admin, CREATE_METAFIELD_DEFINITION, {
        variables: {
          definition: metafieldDefinitionInput
        }
      });

      const userErrors = response?.metafieldDefinitionCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to create production metafield definition: ${JSON.stringify(userErrors)}`);
      }
      if (!response?.metafieldDefinitionCreate?.createdDefinition) {
        return createErrorResponse("Failed to create production metafield definition");
      }

      return createSuccessResponse(
        response?.metafieldDefinitionCreate?.createdDefinition,
        "Production metafield definition created successfully"
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Creates the development metafield definition
   */
  create_development_metafield: async ({ admin }) => {
    try {
      // Check if the metafield definition already exists
      const existingDefinitionResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(admin, GET_METAFIELD_DEFINITION_BY_KEY, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: DEVELOPMENT_METAFIELD_KEY,
          ownerType: MetafieldOwnerType.Shop
        }
      });

      const existingDefinition = existingDefinitionResponse?.metafieldDefinitions?.edges?.[0]?.node;
      if (existingDefinition) {
        return createSuccessResponse(
          existingDefinition,
          "Development metafield definition already exists"
        );
      }

      // First, fetch the metaobject definition to get its ID
      const metaobjectDefinitionResponse = await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(admin, GET_METAOBJECT_DEFINITION_BY_TYPE, {
        variables: {
          type: METAOBJECT_TYPE
        }
      });

      const metaobjectDefinition = metaobjectDefinitionResponse?.metaobjectDefinitionByType;
      if (!metaobjectDefinition?.id) {
        return createErrorResponse(`Metaobject definition '${METAOBJECT_TYPE}' not found. Please create it first.`);
      }

      const metafieldDefinitionInput: MetafieldDefinitionInput = {
        namespace: METAFIELD_NAMESPACE,
        key: DEVELOPMENT_METAFIELD_KEY,
        name: "Persisting Templates Development",
        description: "References to persisting template metaobjects for development environment",
        ownerType: MetafieldOwnerType.Shop,
        type: "list.metaobject_reference",
        validations: [
          {
            name: "metaobject_definition_id",
            value: JSON.stringify([metaobjectDefinition.id])
          }
        ],
        access: {
          admin: MetafieldAdminAccessInput.MerchantReadWrite,
          storefront: MetafieldStorefrontAccessInput.PublicRead,
          customerAccount: MetafieldCustomerAccountAccessInput.ReadWrite
        }
      };

      const response = await GraphQL.execute<CreateMetafieldDefinitionMutation>(admin, CREATE_METAFIELD_DEFINITION, {
        variables: {
          definition: metafieldDefinitionInput
        }
      });

      const userErrors = response?.metafieldDefinitionCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to create development metafield definition: ${JSON.stringify(userErrors)}`);
      }

      return createSuccessResponse(
        response?.metafieldDefinitionCreate?.createdDefinition,
        "Development metafield definition created successfully"
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Assigns metaobjects to production metafield (appends to existing, prevents duplicates)
   */
  assign_to_production: async ({ admin, input }) => {
    try {
      const { metaobjectIds } = input;

      if (!metaobjectIds || !Array.isArray(metaobjectIds) || metaobjectIds.length === 0) {
        return createErrorResponse("No metaobject IDs provided");
      }

      // Get current production metafield value
      const currentMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: "persisting_templates_production"
        }
      });

      // Parse existing IDs
      let existingIds: string[] = [];
      if (currentMetafieldResponse?.shop?.metafield?.jsonValue) {
        const currentValue = currentMetafieldResponse.shop.metafield.jsonValue;
        if (Array.isArray(currentValue)) {
          existingIds = currentValue.filter((id): id is string => typeof id === 'string');
        }
      }

      // Combine existing and new IDs, removing duplicates
      const combinedIds = Array.from(new Set([...existingIds, ...metaobjectIds]));

      // Check if any new IDs were actually added
      const newIdsAdded = combinedIds.filter(id => !existingIds.includes(id));
      if (newIdsAdded.length === 0) {
        return createSuccessResponse(
          { existingIds, duplicates: metaobjectIds },
          "All provided metaobjects are already assigned to production"
        );
      }

      // Get the dynamic shop ID
      const shopId = await getShopId(admin);

      const metafields = [{
        ownerId: shopId,
        namespace: METAFIELD_NAMESPACE,
        key: PRODUCTION_METAFIELD_KEY,
        value: JSON.stringify(combinedIds),
        type: "list.metaobject_reference"
      }] as MetafieldsSetInput[];

      const response = await GraphQL.execute<SetShopMetafieldMutation>(admin, SET_SHOP_METAFIELD, {
        variables: { metafields }
      });

      const userErrors = response?.metafieldsSet?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to assign to production: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        {
          metafields: response?.metafieldsSet?.metafields,
          addedIds: newIdsAdded,
          totalCount: combinedIds.length,
          previousCount: existingIds.length
        },
        `${newIdsAdded.length} metaobject(s) added to production (${combinedIds.length} total)`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Assigns metaobjects to development metafield (appends to existing, prevents duplicates)
   */
  assign_to_development: async ({ admin, input }) => {
    try {
      const { metaobjectIds } = input;

      if (!metaobjectIds || !Array.isArray(metaobjectIds) || metaobjectIds.length === 0) {
        return createErrorResponse("No metaobject IDs provided");
      }

      // Get current development metafield value
      const currentMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: "persisting_templates_development"
        }
      });

      // Parse existing IDs
      let existingIds: string[] = [];
      if (currentMetafieldResponse?.shop?.metafield?.jsonValue) {
        const currentValue = currentMetafieldResponse.shop.metafield.jsonValue;
        if (Array.isArray(currentValue)) {
          existingIds = currentValue.filter((id): id is string => typeof id === 'string');
        }
      }

      // Combine existing and new IDs, removing duplicates
      const combinedIds = Array.from(new Set([...existingIds, ...metaobjectIds]));

      // Check if any new IDs were actually added
      const newIdsAdded = combinedIds.filter(id => !existingIds.includes(id));
      if (newIdsAdded.length === 0) {
        return createSuccessResponse(
          { existingIds, duplicates: metaobjectIds },
          "All provided metaobjects are already assigned to development"
        );
      }

      // Get the dynamic shop ID
      const shopId = await getShopId(admin);

      const metafields = [{
        ownerId: shopId,
        namespace: METAFIELD_NAMESPACE,
        key: DEVELOPMENT_METAFIELD_KEY,
        value: JSON.stringify(combinedIds),
        type: "list.metaobject_reference"
      }] as MetafieldsSetInput[];

      const response = await GraphQL.execute<SetShopMetafieldMutation>(admin, SET_SHOP_METAFIELD, {
        variables: { metafields }
      });

      const userErrors = response?.metafieldsSet?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to assign to development: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        {
          metafields: response?.metafieldsSet?.metafields,
          addedIds: newIdsAdded,
          totalCount: combinedIds.length,
          previousCount: existingIds.length
        },
        `${newIdsAdded.length} metaobject(s) added to development (${combinedIds.length} total)`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Removes metaobjects from production metafield
   */
  remove_from_production: async ({ admin, input }) => {
    try {
      const { metaobjectIds } = input;

      if (!metaobjectIds || !Array.isArray(metaobjectIds) || metaobjectIds.length === 0) {
        return createErrorResponse("No metaobject IDs provided");
      }

      // Get current production metafield value
      const currentMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: "persisting_templates_production"
        }
      });

      // Parse existing IDs
      let existingIds: string[] = [];
      if (currentMetafieldResponse?.shop?.metafield?.jsonValue) {
        const currentValue = currentMetafieldResponse.shop.metafield.jsonValue;
        if (Array.isArray(currentValue)) {
          existingIds = currentValue.filter((id): id is string => typeof id === 'string');
        }
      }

      if (existingIds.length === 0) {
        return createSuccessResponse(
          { existingIds: [] },
          "No metaobjects currently assigned to production"
        );
      }

      // Remove specified IDs
      const updatedIds = existingIds.filter(id => !metaobjectIds.includes(id));
      const removedIds = existingIds.filter(id => metaobjectIds.includes(id));

      if (removedIds.length === 0) {
        return createSuccessResponse(
          { existingIds, notFound: metaobjectIds },
          "None of the specified metaobjects were found in production"
        );
      }

      // Get the dynamic shop ID
      const shopId = await getShopId(admin);

      const metafields = [{
        ownerId: shopId,
        namespace: METAFIELD_NAMESPACE,
        key: PRODUCTION_METAFIELD_KEY,
        value: JSON.stringify(updatedIds),
        type: "list.metaobject_reference"
      }] as MetafieldsSetInput[];

      const response = await GraphQL.execute<SetShopMetafieldMutation>(admin, SET_SHOP_METAFIELD, {
        variables: { metafields }
      });

      const userErrors = response?.metafieldsSet?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to remove from production: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        {
          metafields: response?.metafieldsSet?.metafields,
          removedIds,
          totalCount: updatedIds.length,
          previousCount: existingIds.length
        },
        `${removedIds.length} metaobject(s) removed from production (${updatedIds.length} remaining)`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Removes metaobjects from development metafield
   */
  remove_from_development: async ({ admin, input }) => {
    try {
      const { metaobjectIds } = input;

      if (!metaobjectIds || !Array.isArray(metaobjectIds) || metaobjectIds.length === 0) {
        return createErrorResponse("No metaobject IDs provided");
      }

      // Get current development metafield value
      const currentMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: "persisting_templates_development"
        }
      });

      // Parse existing IDs
      let existingIds: string[] = [];
      if (currentMetafieldResponse?.shop?.metafield?.jsonValue) {
        const currentValue = currentMetafieldResponse.shop.metafield.jsonValue;
        if (Array.isArray(currentValue)) {
          existingIds = currentValue.filter((id): id is string => typeof id === 'string');
        }
      }

      if (existingIds.length === 0) {
        return createSuccessResponse(
          { existingIds: [] },
          "No metaobjects currently assigned to development"
        );
      }

      // Remove specified IDs
      const updatedIds = existingIds.filter(id => !metaobjectIds.includes(id));
      const removedIds = existingIds.filter(id => metaobjectIds.includes(id));

      if (removedIds.length === 0) {
        return createSuccessResponse(
          { existingIds, notFound: metaobjectIds },
          "None of the specified metaobjects were found in development"
        );
      }

      // Get the dynamic shop ID
      const shopId = await getShopId(admin);

      const metafields = [{
        ownerId: shopId,
        namespace: METAFIELD_NAMESPACE,
        key: DEVELOPMENT_METAFIELD_KEY,
        value: JSON.stringify(updatedIds),
        type: "list.metaobject_reference"
      }] as MetafieldsSetInput[];

      const response = await GraphQL.execute<SetShopMetafieldMutation>(admin, SET_SHOP_METAFIELD, {
        variables: { metafields }
      });

      const userErrors = response?.metafieldsSet?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to remove from development: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        {
          metafields: response?.metafieldsSet?.metafields,
          removedIds,
          totalCount: updatedIds.length,
          previousCount: existingIds.length
        },
        `${removedIds.length} metaobject(s) removed from development (${updatedIds.length} remaining)`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Bulk assign all available metaobjects to production
   */
  bulk_assign_to_production: async ({ admin, input }) => {
    try {
      let { metaobjectIds } = input;

      // Handle stringified metaobjectIds from form submission
      if (typeof metaobjectIds === 'string') {
        try {
          metaobjectIds = JSON.parse(metaobjectIds);
        } catch (error) {
          return createErrorResponse("Invalid metaobjectIds format");
        }
      }

      if (!metaobjectIds || !Array.isArray(metaobjectIds) || metaobjectIds.length === 0) {
        return createErrorResponse("No metaobject IDs provided");
      }

      // Get current production metafield value
      const currentMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: "persisting_templates_production"
        }
      });

      // Parse existing IDs
      let existingIds: string[] = [];
      if (currentMetafieldResponse?.shop?.metafield?.jsonValue) {
        const currentValue = currentMetafieldResponse.shop.metafield.jsonValue;
        if (Array.isArray(currentValue)) {
          existingIds = currentValue.filter((id): id is string => typeof id === 'string');
        }
      }

      // Combine existing and new IDs, removing duplicates
      const combinedIds = Array.from(new Set([...existingIds, ...metaobjectIds]));
      const newIdsAdded = combinedIds.filter(id => !existingIds.includes(id));

      if (newIdsAdded.length === 0) {
        return createSuccessResponse(
          { existingIds, duplicates: metaobjectIds },
          "All metaobjects are already assigned to production"
        );
      }

      // Get the dynamic shop ID
      const shopId = await getShopId(admin);

      const metafields = [{
        ownerId: shopId,
        namespace: METAFIELD_NAMESPACE,
        key: PRODUCTION_METAFIELD_KEY,
        value: JSON.stringify(combinedIds),
        type: "list.metaobject_reference"
      }] as MetafieldsSetInput[];

      const response = await GraphQL.execute<SetShopMetafieldMutation>(admin, SET_SHOP_METAFIELD, {
        variables: { metafields }
      });

      const userErrors = response?.metafieldsSet?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to bulk assign to production: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        {
          metafields: response?.metafieldsSet?.metafields,
          addedIds: newIdsAdded,
          totalCount: combinedIds.length,
          previousCount: existingIds.length
        },
        `Bulk assigned ${newIdsAdded.length} metaobject(s) to production (${combinedIds.length} total)`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Bulk assign all available metaobjects to development
   */
  bulk_assign_to_development: async ({ admin, input }) => {
    try {
      let { metaobjectIds } = input;

      // Handle stringified metaobjectIds from form submission
      if (typeof metaobjectIds === 'string') {
        try {
          metaobjectIds = JSON.parse(metaobjectIds);
        } catch (error) {
          return createErrorResponse("Invalid metaobjectIds format");
        }
      }

      if (!metaobjectIds || !Array.isArray(metaobjectIds) || metaobjectIds.length === 0) {
        return createErrorResponse("No metaobject IDs provided");
      }

      // Get current development metafield value
      const currentMetafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          key: "persisting_templates_development"
        }
      });

      // Parse existing IDs
      let existingIds: string[] = [];
      if (currentMetafieldResponse?.shop?.metafield?.jsonValue) {
        const currentValue = currentMetafieldResponse.shop.metafield.jsonValue;
        if (Array.isArray(currentValue)) {
          existingIds = currentValue.filter((id): id is string => typeof id === 'string');
        }
      }

      // Combine existing and new IDs, removing duplicates
      const combinedIds = Array.from(new Set([...existingIds, ...metaobjectIds]));
      const newIdsAdded = combinedIds.filter(id => !existingIds.includes(id));

      if (newIdsAdded.length === 0) {
        return createSuccessResponse(
          { existingIds, duplicates: metaobjectIds },
          "All metaobjects are already assigned to development"
        );
      }

      // Get the dynamic shop ID
      const shopId = await getShopId(admin);

      const metafields = [{
        ownerId: shopId,
        namespace: METAFIELD_NAMESPACE,
        key: DEVELOPMENT_METAFIELD_KEY,
        value: JSON.stringify(combinedIds),
        type: "list.metaobject_reference"
      }] as MetafieldsSetInput[];

      const response = await GraphQL.execute<SetShopMetafieldMutation>(admin, SET_SHOP_METAFIELD, {
        variables: { metafields }
      });

      const userErrors = response?.metafieldsSet?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return createErrorResponse(`Failed to bulk assign to development: ${userErrors[0].message}`);
      }

      return createSuccessResponse(
        {
          metafields: response?.metafieldsSet?.metafields,
          addedIds: newIdsAdded,
          totalCount: combinedIds.length,
          previousCount: existingIds.length
        },
        `Bulk assigned ${newIdsAdded.length} metaobject(s) to development (${combinedIds.length} total)`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  /**
   * Resets the metafields by deleting production and development metafield definitions
   */
  reset_metafields: async ({ admin }) => {
    try {
      const deletedMetafields = [];

      const metafieldDefinitionsResponse = await GraphQL.execute<GetMetafieldDefinitionsQuery>(admin, GET_METAFIELD_DEFINITIONS, {
        variables: {
          namespace: METAFIELD_NAMESPACE,
          query: `key:${PRODUCTION_METAFIELD_KEY} OR key:${DEVELOPMENT_METAFIELD_KEY}`,
          ownerType: MetafieldOwnerType.Shop,
          first: 10
        }
      });

      const metafieldDefinitions = metafieldDefinitionsResponse?.metafieldDefinitions?.edges || [];

      for (const edge of metafieldDefinitions) {
        const definition = edge.node;

        try {
          const deleteResponse = await GraphQL.execute<DeleteMetafieldDefinitionMutation, DeleteMetafieldDefinitionMutationVariables>(admin, DELETE_METAFIELD_DEFINITION, {
            variables: {
              id: definition.id,
              deleteAllAssociatedMetafields: true
            }
          });

          const userErrors = deleteResponse?.metafieldDefinitionDelete?.userErrors;
          if (!userErrors || userErrors.length === 0) {
            if (definition.key === PRODUCTION_METAFIELD_KEY) {
              deletedMetafields.push("production");
            } else if (definition.key === DEVELOPMENT_METAFIELD_KEY) {
              deletedMetafields.push("development");
            }
          }
        } catch (error) {
          // Silently handle individual deletion errors
        }
      }

      return createSuccessResponse(
        {
          deletedMetafields
        },
        `Successfully reset the persisting templates system. Deleted ${deletedMetafields.length} metafield definition(s).`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  }
};

export const action = createAction(actionHandlers, {
  source: "persisting-templates-setup"
});

/**
 * PersistingTemplatesSetup - Main component for setting up persisting templates
 */
export default function PersistingTemplatesSetup() {
  const { setupStatus, productionMetafield, developmentMetafield, metaobjectDefinition, availableMetaobjects, error } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const submit = useSubmit();

  // Use action toast for feedback
  useActionToast(actionData);
  useLoaderToast(
    { error },
    "error",
    {
      errorMessage: error || "Failed to load setup data. Please refresh the page."
    }
  );

  const isLoading = navigation.state === "submitting";

  const handleAction = (actionType: string, data?: any) => {
    submit(
      { action: actionType, ...data },
      { method: "POST" }
    );
  };

  const getStepStatus = (condition: boolean, hasValues?: boolean) => {
    if (condition && hasValues) return { badge: "success", text: "Configured" };
    if (condition && hasValues === false) return { badge: "attention", text: "Empty" };
    if (condition) return { badge: "info", text: "Created" };
    return { badge: "critical", text: "Pending" };
  };

  return (
    <Page
      backAction={{ content: "Setup", url: "/app/setup" }}
      title="Persisting Templates Setup"
      subtitle="Configure your persisting templates system to control template persistence across different surfaces, timeframes, and visitor-specific time-to-live (TTL) settings"
      primaryAction={
        availableMetaobjects && availableMetaobjects.length > 0
          ? {
            content: "Assign All to Production",
            loading: isLoading,
            onAction: () => {
              const metaobjectIds = availableMetaobjects.map((edge: any) => edge.node.id);
              submit(
                { action: "bulk_assign_to_production", metaobjectIds: JSON.stringify(metaobjectIds) },
                { method: "POST" }
              );
            },
          }
          : undefined
      }
      secondaryActions={[
        ...(availableMetaobjects && availableMetaobjects.length > 0
          ? [
            {
              content: "Assign All to Development",
              loading: isLoading,
              onAction: () => {
                const metaobjectIds = availableMetaobjects.map((edge: any) => edge.node.id);
                submit(
                  { action: "bulk_assign_to_development", metaobjectIds: JSON.stringify(metaobjectIds) },
                  { method: "POST" }
                );
              },
            },
          ]
          : []),
        {
          content: "Reset All Metafields",
          destructive: true,
          loading: isLoading,
          onAction: () => {
            if (confirm("Are you sure you want to reset all metafields? This will delete both production and development metafields and cannot be undone.")) {
              submit({ action: "reset_metafields" }, { method: "POST" });
            }
          },
        },
      ]}
    >
      <Layout>
        <Layout.Section>
          <Banner tone={setupStatus.isFullyConfigured ? "success" : "info"}>
            <BlockStack gap="200">
              <Text as="h2" variant="headingMd">
                {setupStatus.isFullyConfigured
                  ? "Setup Complete"
                  : "Setup Required"
                }
              </Text>
              <Text as="p">
                {setupStatus.isFullyConfigured
                  ? "Your Persisting Templates system is fully configured and ready to use."
                  : "Complete the setup to enable the Persisting Templates metaobject system for your store."
                }
              </Text>
            </BlockStack>
          </Banner>
        </Layout.Section>

        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <Text as="h2" variant="headingLg">Setup Progress</Text>

              {/* Step 1: Metaobject Definition */}
              <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                <InlineStack align="space-between" blockAlign="center">
                  <BlockStack gap="200">
                    <Text as="h3" variant="headingMd">1. Metaobject Definition</Text>
                    <Text as="p" tone="subdued">
                      Create the "persisting_templates" metaobject definition with required fields
                    </Text>
                  </BlockStack>
                  <InlineStack gap="200" blockAlign="center">
                    <Badge tone={getStepStatus(setupStatus.metaobjectDefinitionExists).badge as any}>
                      {getStepStatus(setupStatus.metaobjectDefinitionExists).text}
                    </Badge>
                    {!setupStatus.metaobjectDefinitionExists && (
                      <Button
                        onClick={() => handleAction("create_metaobject_definition")}
                        loading={isLoading}
                        size="medium"
                      >
                        Create Definition
                      </Button>
                    )}
                  </InlineStack>
                </InlineStack>
              </Box>

              {/* Step 2: Production Metafield */}
              <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                <InlineStack align="space-between" blockAlign="center">
                  <BlockStack gap="200">
                    <Text as="h3" variant="headingMd">2. Production Metafield</Text>
                    <Text as="p" tone="subdued">
                      Create the production metafield definition for persisting template references
                    </Text>
                    {setupStatus.productionMetafieldExists && (
                      <Text as="p" tone={setupStatus.productionMetafieldHasValues ? "success" : "subdued"}>
                        {setupStatus.productionMetafieldHasValues
                          ? `Contains ${productionMetafield?.jsonValue ? (Array.isArray(productionMetafield.jsonValue) ? productionMetafield.jsonValue.length : 0) : 0} references`
                          : "No templates assigned yet"
                        }
                      </Text>
                    )}
                  </BlockStack>
                  <InlineStack gap="200" blockAlign="center">
                    <Badge tone={getStepStatus(setupStatus.productionMetafieldExists, setupStatus.productionMetafieldHasValues).badge as any}>
                      {getStepStatus(setupStatus.productionMetafieldExists, setupStatus.productionMetafieldHasValues).text}
                    </Badge>
                    {!setupStatus.productionMetafieldExists && (
                      <Button
                        onClick={() => handleAction("create_production_metafield")}
                        loading={isLoading}
                        size="medium"
                      >
                        Create Production
                      </Button>
                    )}
                  </InlineStack>
                </InlineStack>
              </Box>

              {/* Step 3: Development Metafield */}
              <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                <InlineStack align="space-between" blockAlign="center">
                  <BlockStack gap="200">
                    <Text as="h3" variant="headingMd">3. Development Metafield</Text>
                    <Text as="p" tone="subdued">
                      Create the development metafield definition for persisting template references
                    </Text>
                    {setupStatus.developmentMetafieldExists && (
                      <Text as="p" tone={setupStatus.developmentMetafieldHasValues ? "success" : "subdued"}>
                        {setupStatus.developmentMetafieldHasValues
                          ? `Contains ${developmentMetafield?.jsonValue ? (Array.isArray(developmentMetafield.jsonValue) ? developmentMetafield.jsonValue.length : 0) : 0} references`
                          : "No templates assigned yet"
                        }
                      </Text>
                    )}
                  </BlockStack>
                  <InlineStack gap="200" blockAlign="center">
                    <Badge tone={getStepStatus(setupStatus.developmentMetafieldExists, setupStatus.developmentMetafieldHasValues).badge as any}>
                      {getStepStatus(setupStatus.developmentMetafieldExists, setupStatus.developmentMetafieldHasValues).text}
                    </Badge>
                    {!setupStatus.developmentMetafieldExists && (
                      <Button
                        onClick={() => handleAction("create_development_metafield")}
                        loading={isLoading}
                        size="medium"
                      >
                        Create Development
                      </Button>
                    )}
                  </InlineStack>
                </InlineStack>
              </Box>

              {/* Current Configuration */}
              {setupStatus.isFullyConfigured && (
                <Box padding="400" background="bg-surface-success" borderRadius="200">
                  <BlockStack gap="300">
                    <Text as="h3" variant="headingMd" tone="success">
                      System Ready
                    </Text>
                    <Text as="p">
                      The Persisting Templates system is fully configured. You can now:
                    </Text>
                    <BlockStack gap="200">
                      <Text as="p">• Create persisting template metaobjects</Text>
                      <Text as="p">• Reference them in production and development metafields</Text>
                      <Text as="p">• Control template persistence across different surfaces</Text>
                      <Text as="p">• Set time-based template activation (start/end dates)</Text>
                      <Text as="p">• Configure time-to-live (TTL) for individual visitor persistence</Text>
                    </BlockStack>
                  </BlockStack>
                </Box>
              )}
            </BlockStack>
          </Card>
        </Layout.Section>

        {/* Metaobject Management */}
        {setupStatus.metaobjectDefinitionExists && (
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingLg">Template Management</Text>

                <BlockStack gap="300">
                  <Text as="p" tone="subdued">
                    Manage persisting template metaobjects and assign them to production or development environments.
                  </Text>

                  <InlineStack gap="400">
                    <Text as="p">
                      <Text as="span" fontWeight="medium">Available Templates:</Text> {setupStatus.availableMetaobjectsCount}
                    </Text>
                    <Text as="p">
                      <Text as="span" fontWeight="medium">Production:</Text> {setupStatus.productionMetafieldHasValues
                        ? (productionMetafield?.jsonValue ? (Array.isArray(productionMetafield.jsonValue) ? productionMetafield.jsonValue.length : 0) : 0)
                        : 0} assigned
                    </Text>
                    <Text as="p">
                      <Text as="span" fontWeight="medium">Development:</Text> {setupStatus.developmentMetafieldHasValues
                        ? (developmentMetafield?.jsonValue ? (Array.isArray(developmentMetafield.jsonValue) ? developmentMetafield.jsonValue.length : 0) : 0)
                        : 0} assigned
                    </Text>
                  </InlineStack>
                </BlockStack>

                {/* Metaobjects Table */}
                {availableMetaobjects && availableMetaobjects.length > 0 ? (
                  <DataTable
                    columnContentTypes={["text", "text", "text", "text", "text", "text", "text"]}
                    headings={["Handle", "Title", "Template", "Global", "TTL", "Current Assignment", "Actions"]}
                    rows={availableMetaobjects.map((edge: any) => {
                      const metaobject = edge.node;
                      const titleField = metaobject.fields.find((f: any) => f.key === "title");
                      const templateField = metaobject.fields.find((f: any) => f.key === "template");
                      const globalField = metaobject.fields.find((f: any) => f.key === "global");
                      const ttlField = metaobject.fields.find((f: any) => f.key === "time_to_live");

                      // Check current assignments
                      const inProduction = productionMetafield?.jsonValue &&
                        Array.isArray(productionMetafield.jsonValue) &&
                        productionMetafield.jsonValue.includes(metaobject.id);
                      const inDevelopment = developmentMetafield?.jsonValue &&
                        Array.isArray(developmentMetafield.jsonValue) &&
                        developmentMetafield.jsonValue.includes(metaobject.id);

                      let assignmentStatus = "None";
                      let assignmentBadges: React.ReactElement[] = [];
                      if (inProduction && inDevelopment) {
                        assignmentStatus = "Both";
                        assignmentBadges = [
                          <Badge key="prod" tone="success">Production</Badge>,
                          <Badge key="dev" tone="info">Development</Badge>
                        ];
                      } else if (inProduction) {
                        assignmentStatus = "Production";
                        assignmentBadges = [<Badge key="prod" tone="success">Production</Badge>];
                      } else if (inDevelopment) {
                        assignmentStatus = "Development";
                        assignmentBadges = [<Badge key="dev" tone="info">Development</Badge>];
                      }

                      return [
                        metaobject.handle,
                        titleField?.value || "—",
                        templateField?.value || "—",
                        globalField?.value === "true" ? "Yes" : "No",
                        ttlField?.value || "Indefinite",
                        assignmentBadges.length > 0 ? (
                          <InlineStack key={metaobject.id} gap="100">
                            {assignmentBadges}
                          </InlineStack>
                        ) : "—",
                        (
                          <ButtonGroup key={metaobject.id}>
                            {!inProduction && (
                              <Button
                                size="micro"
                                onClick={() => handleAction("assign_to_production", { metaobjectIds: [metaobject.id] })}
                                loading={isLoading}
                              >
                                → Production
                              </Button>
                            )}
                            {inProduction && (
                              <Button
                                size="micro"
                                tone="critical"
                                onClick={() => handleAction("remove_from_production", { metaobjectIds: [metaobject.id] })}
                                loading={isLoading}
                              >
                                ✕ Production
                              </Button>
                            )}
                            {!inDevelopment && (
                              <Button
                                size="micro"
                                onClick={() => handleAction("assign_to_development", { metaobjectIds: [metaobject.id] })}
                                loading={isLoading}
                              >
                                → Development
                              </Button>
                            )}
                            {inDevelopment && (
                              <Button
                                size="micro"
                                tone="critical"
                                onClick={() => handleAction("remove_from_development", { metaobjectIds: [metaobject.id] })}
                                loading={isLoading}
                              >
                                ✕ Development
                              </Button>
                            )}
                          </ButtonGroup>
                        )
                      ];
                    })}
                  />
                ) : (
                  <EmptyState
                    heading="No templates created yet"
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <Text as="p">
                      Create persisting template metaobjects to control which templates persist across different surfaces and timeframes.
                    </Text>
                  </EmptyState>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>
        )}

        {/* Technical Details */}
        {(metaobjectDefinition || productionMetafield || developmentMetafield) && (
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">Technical Details</Text>

                {metaobjectDefinition && (
                  <Box padding="300" background="bg-surface-secondary" borderRadius="200">
                    <BlockStack gap="200">
                      <Text as="h3" variant="headingSm">Metaobject Definition</Text>
                      <Text as="p" tone="subdued">Type: {metaobjectDefinition.type}</Text>
                      <Text as="p" tone="subdued">ID: {metaobjectDefinition.id}</Text>
                      <Text as="p" tone="subdued">Fields: {metaobjectDefinition.fieldDefinitions?.length || 0}</Text>
                    </BlockStack>
                  </Box>
                )}

                {productionMetafield && (
                  <Box padding="300" background="bg-surface-secondary" borderRadius="200">
                    <BlockStack gap="200">
                      <Text as="h3" variant="headingSm">Production Metafield</Text>
                      <Text as="p" tone="subdued">Namespace: {productionMetafield.namespace}</Text>
                      <Text as="p" tone="subdued">Key: {productionMetafield.key}</Text>
                      <Text as="p" tone="subdued">Type: {productionMetafield.type}</Text>
                      {productionMetafield.jsonValue && (
                        <Text as="p" tone="subdued">
                          References: {Array.isArray(productionMetafield.jsonValue) ? productionMetafield.jsonValue.length : 0}
                        </Text>
                      )}
                    </BlockStack>
                  </Box>
                )}

                {developmentMetafield && (
                  <Box padding="300" background="bg-surface-secondary" borderRadius="200">
                    <BlockStack gap="200">
                      <Text as="h3" variant="headingSm">Development Metafield</Text>
                      <Text as="p" tone="subdued">Namespace: {developmentMetafield.namespace}</Text>
                      <Text as="p" tone="subdued">Key: {developmentMetafield.key}</Text>
                      <Text as="p" tone="subdued">Type: {developmentMetafield.type}</Text>
                      {developmentMetafield.jsonValue && (
                        <Text as="p" tone="subdued">
                          References: {Array.isArray(developmentMetafield.jsonValue) ? developmentMetafield.jsonValue.length : 0}
                        </Text>
                      )}
                    </BlockStack>
                  </Box>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>
        )}
      </Layout>
    </Page>
  );
}