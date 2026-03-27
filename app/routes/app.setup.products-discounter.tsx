import type { LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "@remix-run/react";
import { Badge, BlockStack, Button, Card, DescriptionList, Divider, InlineStack, Layout, Page, Select, Text } from '@shopify/polaris';
import { useState } from 'react';
import { CREATE_METAFIELD_DEFINITION, CREATE_METAOBJECT_DEFINITION, DELETE_METAFIELD_DEFINITION, GET_METAFIELD_DEFINITION_BY_KEY, GET_METAOBJECT_DEFINITION_BY_TYPE, GET_METAOBJECTS_BY_TYPE, GET_SHOP, GET_SHOP_METAFIELD, SET_SHOP_METAFIELD } from "../graphql/admin";
import { useActionToast } from "../hooks/useActionToast";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { authenticate } from "../shopify.server";
import type { CreateMetafieldDefinitionMutation, CreateMetaobjectDefinitionMutation, DeleteMetafieldDefinitionMutation, GetMetafieldDefinitionByKeyQuery, GetMetaobjectDefinitionByTypeQuery, GetMetaobjectsByTypeQuery, GetShopMetafieldQuery, GetShopQuery, SetShopMetafieldMutation } from "../types/codegen/admin/admin.generated";
import type { MetaobjectDefinitionCreateInput } from "../types/codegen/admin/admin.types";
import { MetafieldAdminAccessInput, MetafieldOwnerType, MetaobjectStorefrontAccess } from "../types/codegen/admin/admin.types";
import { getShopSettings, GraphQL } from "../utils.server";
import type { ActionProcessor } from "../utils/remix-extension.server";
import { createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";

const METAOBJECT_TYPE = "products_discounter_config";
const METAFIELD_NAMESPACE = "$app:tmr_app";
const METAFIELD_KEY = "products_discounter_config";
const METAFIELD_KEY_JSON = "products_discounter_config_json";

interface MetaobjectEntry {
  id: string;
  handle: string;
  fields: Array<{ key: string; value: string | null }>;
}

interface SetupStatus {
  metaobjectDefinitionExists: boolean;
  metafieldDefinitionExists: boolean;
  jsonMetafieldDefinitionExists: boolean;
  linkedMetaobjectId: string | null;
  linkedMetaobjectData: MetaobjectEntry | null;
  availableEntries: MetaobjectEntry[];
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const settings = await getShopSettings(session.shop);

  try {
    let metaobjectDefinitionExists = false;
    let metafieldDefinitionExists = false;
    let jsonMetafieldDefinitionExists = false;
    let linkedMetaobjectId: string | null = null;
    let linkedMetaobjectData: MetaobjectEntry | null = null;
    let availableEntries: MetaobjectEntry[] = [];

    try {
      const metaobjectDefinitionResponse = await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(admin, GET_METAOBJECT_DEFINITION_BY_TYPE, {
        variables: { type: METAOBJECT_TYPE }
      });
      metaobjectDefinitionExists = !!metaobjectDefinitionResponse?.metaobjectDefinitionByType;

      const metafieldDefResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(admin, GET_METAFIELD_DEFINITION_BY_KEY, {
        variables: { namespace: METAFIELD_NAMESPACE, key: METAFIELD_KEY, ownerType: MetafieldOwnerType.Shop }
      });
      metafieldDefinitionExists = !!metafieldDefResponse?.metafieldDefinitions?.edges?.[0]?.node;

      const jsonMetafieldDefResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(admin, GET_METAFIELD_DEFINITION_BY_KEY, {
        variables: { namespace: METAFIELD_NAMESPACE, key: METAFIELD_KEY_JSON, ownerType: MetafieldOwnerType.Shop }
      });
      jsonMetafieldDefinitionExists = !!jsonMetafieldDefResponse?.metafieldDefinitions?.edges?.[0]?.node;

      if (metaobjectDefinitionExists) {
        const metaobjectsResponse = await GraphQL.execute<GetMetaobjectsByTypeQuery>(admin, GET_METAOBJECTS_BY_TYPE, {
          variables: { type: METAOBJECT_TYPE, first: 50 }
        });

        availableEntries = (metaobjectsResponse?.metaobjects?.edges || []).map(edge => ({
          id: edge.node.id,
          handle: edge.node.handle,
          fields: (edge.node.fields || []).map((f: any) => ({ key: f.key, value: f.value })),
        }));
      }

      const metafieldResponse = await GraphQL.execute<GetShopMetafieldQuery>(admin, GET_SHOP_METAFIELD, {
        variables: { namespace: METAFIELD_NAMESPACE, key: METAFIELD_KEY }
      });

      if (metafieldResponse?.shop?.metafield?.value) {
        linkedMetaobjectId = metafieldResponse.shop.metafield.value;
        linkedMetaobjectData = availableEntries.find(e => e.id === linkedMetaobjectId) || null;
        if (!linkedMetaobjectData) {
          linkedMetaobjectId = null;
        }
      }
    } catch (error) {
      // Silently handle
    }

    const setupStatus: SetupStatus = {
      metaobjectDefinitionExists,
      metafieldDefinitionExists,
      jsonMetafieldDefinitionExists,
      linkedMetaobjectId,
      linkedMetaobjectData,
      availableEntries,
    };

    return { setupStatus, settings, error: null };
  } catch (error) {
    return {
      setupStatus: {
        metaobjectDefinitionExists: false,
        metafieldDefinitionExists: false,
        jsonMetafieldDefinitionExists: false,
        linkedMetaobjectId: null,
        linkedMetaobjectData: null,
        availableEntries: [],
      },
      settings,
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

async function getShopId(admin: any): Promise<string> {
  const shopResponse = await GraphQL.execute<GetShopQuery>(admin, GET_SHOP);
  return shopResponse?.shop?.id || '';
}

async function ensureMetaobjectDefinition(admin: any) {
  try {
    const definitionsResponse = await GraphQL.execute<GetMetaobjectDefinitionByTypeQuery>(
      admin, GET_METAOBJECT_DEFINITION_BY_TYPE, { variables: { type: METAOBJECT_TYPE } }
    );

    if (definitionsResponse?.metaobjectDefinitionByType) {
      return { success: true, definitionId: definitionsResponse.metaobjectDefinitionByType.id };
    }

    const metaobjectDefinitionInput: MetaobjectDefinitionCreateInput = {
      type: METAOBJECT_TYPE,
      name: "Products Discounter Configuration",
      description: "Configuration for conditional product discounting based on cart total",
      access: {
        storefront: MetaobjectStorefrontAccess.PublicRead
      },
      capabilities: {
        publishable: { enabled: true },
        translatable: { enabled: false }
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
          description: "Whether the products discounter is active",
          required: true,
          type: "boolean"
        },
        {
          key: "variant_id",
          name: "Variant ID",
          description: "Product variant GID to offer and discount (e.g., gid://shopify/ProductVariant/123)",
          required: false,
          type: "single_line_text_field"
        },
        {
          key: "min_cart_total",
          name: "Minimum Cart Total",
          description: "Minimum cart total to trigger the discount (e.g., 150)",
          required: false,
          type: "single_line_text_field"
        },
        {
          key: "discounted_price",
          name: "Discounted Price",
          description: "Target price after discount (e.g., 95)",
          required: false,
          type: "single_line_text_field"
        },
        {
          key: "original_price",
          name: "Original Price",
          description: "Original price to show as strikethrough in checkout UI (e.g., 129)",
          required: false,
          type: "single_line_text_field"
        }
      ]
    };

    const createResponse = await GraphQL.execute<CreateMetaobjectDefinitionMutation>(
      admin, CREATE_METAOBJECT_DEFINITION, { variables: { definition: metaobjectDefinitionInput } }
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
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

async function ensureMetafieldDefinition(admin: any) {
  try {
    const metaobjectResult = await ensureMetaobjectDefinition(admin);
    if (!metaobjectResult.success) {
      return { success: false, error: metaobjectResult.error };
    }

    const definitionResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(
      admin, GET_METAFIELD_DEFINITION_BY_KEY, {
      variables: { namespace: METAFIELD_NAMESPACE, key: METAFIELD_KEY, ownerType: MetafieldOwnerType.Shop }
    }
    );

    const existingDefinition = definitionResponse?.metafieldDefinitions?.edges?.[0]?.node;

    if (existingDefinition && existingDefinition.type?.name !== 'metaobject_reference') {
      await GraphQL.execute<DeleteMetafieldDefinitionMutation>(
        admin, DELETE_METAFIELD_DEFINITION, {
        variables: { id: existingDefinition.id, deleteAllAssociatedMetafields: true }
      }
      );
    }

    if (!existingDefinition || existingDefinition.type?.name !== 'metaobject_reference') {
      const createResponse = await GraphQL.execute<CreateMetafieldDefinitionMutation>(
        admin, CREATE_METAFIELD_DEFINITION, {
        variables: {
          definition: {
            namespace: METAFIELD_NAMESPACE,
            key: METAFIELD_KEY,
            name: "Products Discounter Configuration",
            description: "Reference to products discounter configuration metaobject",
            ownerType: MetafieldOwnerType.Shop,
            type: "metaobject_reference",
            validations: [{ name: "metaobject_definition_id", value: metaobjectResult.definitionId }],
            access: { admin: MetafieldAdminAccessInput.MerchantReadWrite }
          }
        }
      }
      );

      const userErrors = createResponse?.metafieldDefinitionCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        return { success: false, error: userErrors.map(e => e.message).join(', ') };
      }
    }

    const jsonDefinitionResponse = await GraphQL.execute<GetMetafieldDefinitionByKeyQuery>(
      admin, GET_METAFIELD_DEFINITION_BY_KEY, {
      variables: { namespace: METAFIELD_NAMESPACE, key: METAFIELD_KEY_JSON, ownerType: MetafieldOwnerType.Shop }
    }
    );

    const existingJsonDefinition = jsonDefinitionResponse?.metafieldDefinitions?.edges?.[0]?.node;

    if (!existingJsonDefinition || existingJsonDefinition.type?.name !== 'json') {
      const createJsonResponse = await GraphQL.execute<CreateMetafieldDefinitionMutation>(
        admin, CREATE_METAFIELD_DEFINITION, {
        variables: {
          definition: {
            namespace: METAFIELD_NAMESPACE,
            key: METAFIELD_KEY_JSON,
            name: "Products Discounter Configuration (JSON)",
            description: "JSON backup of products discounter configuration data",
            ownerType: MetafieldOwnerType.Shop,
            type: "json",
            access: { admin: MetafieldAdminAccessInput.MerchantReadWrite }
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
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

function buildJsonConfigFromFields(fields: Array<{ key: string; value: string | null }>, metaobjectId: string, handle: string) {
  const getValue = (key: string) => fields.find(f => f.key === key)?.value || '';
  return {
    enabled: getValue('enabled') === 'true',
    variantId: getValue('variant_id'),
    minCartTotal: parseFloat(getValue('min_cart_total')) || 0,
    discountedPrice: parseFloat(getValue('discounted_price')) || 0,
    originalPrice: parseFloat(getValue('original_price')) || 0,
    metaobjectHandle: handle,
    metaobjectId,
    lastUpdated: new Date().toISOString(),
  };
}

async function linkMetaobjectToShop(admin: any, metaobjectId: string, metaobjectHandle: string, fields: Array<{ key: string; value: string | null }>) {
  try {
    const shopId = await getShopId(admin);
    const jsonConfig = buildJsonConfigFromFields(fields, metaobjectId, metaobjectHandle);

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

    return { success: true, jsonConfig };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

const actionHandlers: ActionProcessor = {
  setup_definitions: async ({ admin }) => {
    try {
      const definitionResult = await ensureMetafieldDefinition(admin);
      if (!definitionResult.success) {
        return createErrorResponse(`Failed to setup definitions: ${definitionResult.error}`);
      }

      return createSuccessResponse(
        {},
        'Definitions created successfully. You can now create entries in Shopify Admin and link one below.'
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },

  link_metaobject: async ({ admin, input }) => {
    try {
      const { metaobjectId } = input;
      if (!metaobjectId) {
        return createErrorResponse("No metaobject entry selected");
      }

      const definitionResult = await ensureMetafieldDefinition(admin);
      if (!definitionResult.success) {
        return createErrorResponse(`Failed to ensure definitions: ${definitionResult.error}`);
      }

      const metaobjectsResponse = await GraphQL.execute<GetMetaobjectsByTypeQuery>(
        admin, GET_METAOBJECTS_BY_TYPE, { variables: { type: METAOBJECT_TYPE, first: 50 } }
      );

      const entry = metaobjectsResponse?.metaobjects?.edges?.find(
        edge => edge.node.id === metaobjectId
      );

      if (!entry) {
        return createErrorResponse("Selected metaobject entry not found");
      }

      const fields = (entry.node.fields || []).map((f: any) => ({ key: f.key as string, value: f.value as string | null }));
      const result = await linkMetaobjectToShop(admin, metaobjectId, entry.node.handle, fields);

      if (!result.success) {
        return createErrorResponse(`Failed to link metaobject: ${result.error}`);
      }

      return createSuccessResponse(
        { metaobjectId, jsonConfig: result.jsonConfig },
        `Linked metaobject entry "${entry.node.handle}" and synced JSON metafield.`
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "products-discounter-setup"
});

export default function ProductsDiscounterSetupPage() {
  const { setupStatus, error } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();

  const isSubmitting = navigation.state === "submitting";

  const [selectedEntryId, setSelectedEntryId] = useState<string>(
    setupStatus.linkedMetaobjectId || ''
  );

  useActionToast(actionData);
  useLoaderToast(
    { error },
    "error",
    { errorMessage: error || "Failed to load setup data. Please refresh the page." }
  );

  const handleSetupDefinitions = () => {
    submit({ action: 'setup_definitions' }, { method: 'POST' });
  };

  const handleLinkMetaobject = () => {
    if (!selectedEntryId) return;
    submit({ action: 'link_metaobject', metaobjectId: selectedEntryId }, { method: 'POST' });
  };

  const allDefinitionsReady = setupStatus.metaobjectDefinitionExists &&
    setupStatus.metafieldDefinitionExists &&
    setupStatus.jsonMetafieldDefinitionExists;

  const getFieldValue = (entry: MetaobjectEntry | null, key: string): string => {
    if (!entry?.fields) return 'N/A';
    return entry.fields.find(f => f.key === key)?.value || 'N/A';
  };

  const entries = (setupStatus.availableEntries || []) as MetaobjectEntry[];

  const entryOptions = [
    { label: '-- Select an entry --', value: '' },
    ...entries.map(e => {
      const title = e.fields.find(f => f.key === 'title')?.value;
      const label = title || e.handle;
      const linked = e.id === setupStatus.linkedMetaobjectId;
      return {
        label: linked ? `${label} (currently linked)` : label,
        value: e.id,
      };
    }),
  ];

  const selectedEntry = entries.find(e => e.id === selectedEntryId) ?? null;
  const isAlreadyLinked = selectedEntryId === setupStatus.linkedMetaobjectId;

  return (
    <Page
      backAction={{ content: "Setup", url: "/app/setup" }}
      title="Products Discounter Setup"
      subtitle="Configure metaobject and metafield definitions for conditional product discounting"
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            <Card>
              <BlockStack gap="400">
                <InlineStack gap="200" align="space-between">
                  <Text as="h2" variant="headingSm">Definition Status</Text>
                  {allDefinitionsReady ? (
                    <Badge tone="success">All Definitions Ready</Badge>
                  ) : (
                    <Badge tone="attention">Setup Required</Badge>
                  )}
                </InlineStack>

                <DescriptionList
                  items={[
                    {
                      term: "Metaobject Definition",
                      description: (
                        <Text as="span" tone={setupStatus.metaobjectDefinitionExists ? "success" : "critical"}>
                          {setupStatus.metaobjectDefinitionExists ? "Created" : "Not created"}
                        </Text>
                      )
                    },
                    {
                      term: "Metaobject Reference Metafield",
                      description: (
                        <Text as="span" tone={setupStatus.metafieldDefinitionExists ? "success" : "critical"}>
                          {setupStatus.metafieldDefinitionExists ? "Created" : "Not created"}
                        </Text>
                      )
                    },
                    {
                      term: "JSON Metafield",
                      description: (
                        <Text as="span" tone={setupStatus.jsonMetafieldDefinitionExists ? "success" : "critical"}>
                          {setupStatus.jsonMetafieldDefinitionExists ? "Created" : "Not created"}
                        </Text>
                      )
                    },
                  ]}
                />

                {!allDefinitionsReady && (
                  <Button
                    variant="primary"
                    loading={isSubmitting && navigation.formData?.get("action") === "setup_definitions"}
                    onClick={handleSetupDefinitions}
                  >
                    Create Definitions
                  </Button>
                )}
              </BlockStack>
            </Card>

            {allDefinitionsReady && (
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingSm">Link Metaobject Entry</Text>
                  <Text as="p" variant="bodyMd" tone="subdued">
                    Select which metaobject entry to use as the active configuration. Create entries from Shopify Admin &gt; Settings &gt; Custom data &gt; Metaobjects &gt; Products Discounter Configuration, then link one here.
                  </Text>

                  {setupStatus.availableEntries.length === 0 ? (
                    <Text as="p" variant="bodyMd" tone="caution">
                      No entries found. Create one in Shopify Admin first, then refresh this page.
                    </Text>
                  ) : (
                    <>
                      <Select
                        label="Metaobject entry"
                        options={entryOptions}
                        value={selectedEntryId}
                        onChange={setSelectedEntryId}
                      />

                      <Button
                        variant="primary"
                        disabled={!selectedEntryId || isAlreadyLinked}
                        loading={isSubmitting && navigation.formData?.get("action") === "link_metaobject"}
                        onClick={handleLinkMetaobject}
                      >
                        {isAlreadyLinked ? 'Already Linked' : 'Link & Sync'}
                      </Button>
                    </>
                  )}
                </BlockStack>
              </Card>
            )}

            {setupStatus.linkedMetaobjectData && (
              <>
                <Divider />
                <Card>
                  <BlockStack gap="400">
                    <InlineStack gap="200" align="space-between">
                      <Text as="h2" variant="headingSm">Linked Configuration</Text>
                      <Badge tone="success">Active</Badge>
                    </InlineStack>
                    <Text as="p" variant="bodyMd" tone="subdued">
                      This is the entry both the checkout UI extension and cart transformer read from. Edit values in Shopify Admin, then re-link here to sync the JSON metafield.
                    </Text>
                    <DescriptionList
                      items={[
                        { term: "Metaobject ID", description: setupStatus.linkedMetaobjectId || 'N/A' },
                        { term: "Handle", description: setupStatus.linkedMetaobjectData.handle },
                        { term: "Enabled", description: getFieldValue(setupStatus.linkedMetaobjectData, "enabled") },
                        { term: "Variant ID", description: getFieldValue(setupStatus.linkedMetaobjectData, "variant_id") },
                        { term: "Min Cart Total", description: `$${getFieldValue(setupStatus.linkedMetaobjectData, "min_cart_total")}` },
                        { term: "Discounted Price", description: `$${getFieldValue(setupStatus.linkedMetaobjectData, "discounted_price")}` },
                        { term: "Original Price (Compare At)", description: `$${getFieldValue(setupStatus.linkedMetaobjectData, "original_price")}` },
                      ]}
                    />
                  </BlockStack>
                </Card>
              </>
            )}

            {selectedEntry && !isAlreadyLinked && (
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingSm">Preview: {selectedEntry.handle}</Text>
                  <DescriptionList
                    items={[
                      { term: "Enabled", description: getFieldValue(selectedEntry, "enabled") },
                      { term: "Variant ID", description: getFieldValue(selectedEntry, "variant_id") },
                      { term: "Min Cart Total", description: `$${getFieldValue(selectedEntry, "min_cart_total")}` },
                      { term: "Discounted Price", description: `$${getFieldValue(selectedEntry, "discounted_price")}` },
                      { term: "Original Price", description: `$${getFieldValue(selectedEntry, "original_price")}` },
                    ]}
                  />
                </BlockStack>
              </Card>
            )}

            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingSm">How It Works</Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodyMd">
                    <strong>1. Create Definitions:</strong> Creates the metaobject type and metafield definitions in Shopify.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>2. Create Entries:</strong> Go to Shopify Admin &gt; Settings &gt; Custom data &gt; Metaobjects &gt; Products Discounter Configuration and create one or more entries with your desired values.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>3. Link:</strong> Select an entry above and click "Link & Sync" to set it as the active configuration. This updates both the metaobject reference and the JSON metafield that the cart transformer reads.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>4. Re-sync:</strong> If you change values in Shopify Admin, come back here and re-link the same entry to sync the JSON metafield.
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
