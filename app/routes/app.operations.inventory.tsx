import { LoaderFunctionArgs, ActionFunctionArgs } from "@remix-run/node";
import { useLoaderData, useActionData, useNavigation, Form } from "@remix-run/react";
import { useEffect, useCallback, useState } from "react";
import {
  Page,
  Layout,
  Card,
  Button,
  Text,
  Banner,
  InlineStack,
  BlockStack,
  TextField,
  Checkbox,
  Select,
  Badge,
  Spinner,
  Box,
  Divider,
  InlineGrid
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { ActionProcessor, createAction } from "../utils/remix-extension.server";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { AdminOperationType } from "../types/Utils";
import { BULK_GET_ALL_INVENTORY_ITEMS, GET_ALL_LOCATIONS } from "../graphql/admin/specialized/inventory";
import { ShopifyBulk } from "../utils/shopify-bulk.server";
import { LatestOperationBanner } from "../components/OperationProgress";
import { GraphQL } from "../utils.server";

interface Location {
  id: string;
  name: string;
  address?: {
    formatted: string;
  };
  fulfillmentService?: {
    id: string;
    serviceName: string;
  };
}

interface LoaderData {
  locations: Location[];
  totalProducts: number;
}

interface ActionData {
  success?: boolean;
  message?: string;
  operationId?: string;
  error?: string;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  try {
    // Get all locations
    const locationsData = await GraphQL.execute(admin, GET_ALL_LOCATIONS);

    const locations: Location[] = locationsData?.locations?.edges?.map((edge: any) => ({
      id: edge.node.id,
      name: edge.node.name,
      address: edge.node.address,
      fulfillmentService: edge.node.fulfillmentService
    })) || [];

    // Get a rough count of products for display purposes
    const productsCountData = await GraphQL.execute(admin, `
      query GetProductsCount {
        products(first: 1) {
          edges {
            node {
              id
            }
          }
          pageInfo {
            hasNextPage
          }
        }
      }
    `);
    const totalProducts = productsCountData?.products?.edges?.length || 0;

    return {
      locations,
      totalProducts
    };
  } catch (error) {
    console.error("Error loading inventory data:", error);
    return {
      locations: [],
      totalProducts: 0
    };
  }
};

const actionHandlers: ActionProcessor = {
  startInventoryOperation: async ({ input, admin, session }: any) => {
    let { locationIds, activate } = input;

    // Parse locationIds if it's a JSON string
    if (typeof locationIds === 'string') {
      try {
        locationIds = JSON.parse(locationIds);
      } catch (error) {
        throw new Error("Invalid location data");
      }
    }

    if (!locationIds || !Array.isArray(locationIds) || locationIds.length === 0) {
      throw new Error("Please select at least one location");
    }

    // Parse activate if it's a string
    if (typeof activate === 'string') {
      activate = activate === 'true';
    }

    if (typeof activate !== "boolean") {
      throw new Error("Please specify whether to activate or deactivate");
    }



    try {
      // Start the bulk operation to get all inventory items
      const operation = await ShopifyBulk.query(
        admin,
        session.shop,
        BULK_GET_ALL_INVENTORY_ITEMS,
        AdminOperationType.INVENTORY_GET_ALL_ITEMS,
        {
          metadata: {
            description: `Get all inventory items for ${activate ? 'activation' : 'deactivation'} at selected locations`,
            locationIds,
            activate
          }
        }
      );

      return {
        success: true,
        message: `Started inventory ${activate ? 'activation' : 'deactivation'} operation`,
        operationId: operation.id
      };
    } catch (error) {
      console.error("Error starting inventory operation:", error);
      throw new Error(`Failed to start inventory operation: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
};

export const action = createAction(actionHandlers, {
  source: "app.operations.inventory"
});

export default function InventoryOperationsPage() {
  const { locations, totalProducts } = useLoaderData<LoaderData>();
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const isLoading = navigation.state === "loading";
  const isSubmitting = navigation.state === "submitting";

  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [activate, setActivate] = useState<boolean>(true);
  const [showOperations, setShowOperations] = useState<boolean>(false);

  // App Bridge loading with proper timing and cleanup
  useAppBridgeLoading(isLoading);

  useActionToast(actionData);

  const handleLocationChange = useCallback((locationId: string, checked: boolean) => {
    setSelectedLocations(prev =>
      checked
        ? [...prev, locationId]
        : prev.filter(id => id !== locationId)
    );
  }, []);

  const handleSelectAll = useCallback((checked: boolean) => {
    setSelectedLocations(checked ? locations.map(loc => loc.id) : []);
  }, [locations]);

  const isAllSelected = selectedLocations.length === locations.length && locations.length > 0;

  return (
    <Page
      title="Inventory Operations"
      subtitle="Activate or deactivate products at specific locations in bulk"
      backAction={{ content: "Operations", url: "/app/operations" }}
    >
      <BlockStack gap="500">
        {!showOperations && (
          <Card>
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="center">
                <Text variant="headingSm" as="h3">
                  Available Operations
                </Text>
                <Button
                  variant="plain"
                  onClick={() => setShowOperations(!showOperations)}
                  icon="ChevronDownIcon"
                >
                  Show Operations
                </Button>
              </InlineStack>

              <BlockStack gap="200">
                <Text as="p" variant="bodySm" tone="subdued">
                  This page supports two types of inventory operations:
                </Text>
                <InlineStack gap="400">
                  <Badge tone="info">Inventory Data Fetching</Badge>
                  <Badge tone="success">Bulk Activation/Deactivation</Badge>
                </InlineStack>
                <Text as="p" variant="bodySm" tone="subdued">
                  Click "Show Operations" above to view the status of recent operations.
                </Text>
              </BlockStack>
            </BlockStack>
          </Card>
        )}

        {showOperations && (
          <BlockStack gap="300">
            <InlineStack align="space-between" blockAlign="center">
              <Text variant="headingSm" as="h3">
                Latest Operations
              </Text>
              <Button
                variant="plain"
                onClick={() => setShowOperations(!showOperations)}
                icon="ChevronUpIcon"
              >
                Hide Operations
              </Button>
            </InlineStack>

            <BlockStack gap="300">
              <LatestOperationBanner
                operationType={AdminOperationType.INVENTORY_GET_ALL_ITEMS}
                returnPath="/app/operations/inventory"
                showDetails={false}
              />
              <LatestOperationBanner
                operationType={AdminOperationType.INVENTORY_BULK_TOGGLE_ACTIVATION}
                returnPath="/app/operations/inventory"
                showDetails={false}
              />
            </BlockStack>
          </BlockStack>
        )}

        <Layout>
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">
                  Bulk Inventory Activation/Deactivation
                </Text>

                <Text as="p" variant="bodyMd" tone="subdued">
                  This operation will activate or deactivate all tracked product variants at the selected locations.
                  Products that are already in the desired state will be skipped.
                </Text>

                <Banner tone="info">
                  <Text as="p" variant="bodyMd">
                    <strong>Important:</strong> This operation affects all products in your store that have inventory tracking enabled.
                    Make sure you have selected the correct locations and operation type before proceeding.
                  </Text>
                </Banner>

                <Form method="post">
                  <BlockStack gap="400">
                    <Card>
                      <BlockStack gap="300">
                        <Text variant="headingSm" as="h3">
                          Operation Type
                        </Text>

                        <InlineStack gap="400">
                          <label>
                            <input
                              type="radio"
                              name="activate"
                              value="true"
                              checked={activate}
                              onChange={() => setActivate(true)}
                              style={{ marginRight: "8px" }}
                            />
                            <Text as="span">Activate inventory at selected locations</Text>
                          </label>
                          <label>
                            <input
                              type="radio"
                              name="activate"
                              value="false"
                              checked={!activate}
                              onChange={() => setActivate(false)}
                              style={{ marginRight: "8px" }}
                            />
                            <Text as="span">Deactivate inventory at selected locations</Text>
                          </label>
                        </InlineStack>
                      </BlockStack>
                    </Card>

                    <Card>
                      <BlockStack gap="300">
                        <InlineStack align="space-between">
                          <Text variant="headingSm" as="h3">
                            Select Locations ({selectedLocations.length} of {locations.length} selected)
                          </Text>
                          <Checkbox
                            label="Select all locations"
                            checked={isAllSelected}
                            onChange={handleSelectAll}
                          />
                        </InlineStack>

                        <Divider />

                        {locations.length === 0 ? (
                          <Banner tone="warning">
                            <Text as="p">No locations found. Please ensure your store has at least one location configured.</Text>
                          </Banner>
                        ) : (
                          <BlockStack gap="200">
                            {locations.map((location) => (
                              <Box key={location.id} padding="200" background="bg-surface-secondary" borderRadius="100">
                                <InlineStack align="space-between">
                                  <BlockStack gap="100">
                                    <Text as="p" variant="bodyMd" fontWeight="medium">
                                      {location.name}
                                    </Text>
                                    {location.address?.formatted && (
                                      <Text as="p" variant="bodySm" tone="subdued">
                                        {location.address.formatted}
                                      </Text>
                                    )}
                                    {location.fulfillmentService && (
                                      <Badge size="small">
                                        {location.fulfillmentService.serviceName}
                                      </Badge>
                                    )}
                                  </BlockStack>
                                  <Checkbox
                                    label=""
                                    checked={selectedLocations.includes(location.id)}
                                    onChange={(checked) => handleLocationChange(location.id, checked)}
                                  />
                                </InlineStack>
                              </Box>
                            ))}
                          </BlockStack>
                        )}
                      </BlockStack>
                    </Card>

                    <input type="hidden" name="action" value="startInventoryOperation" />
                    <input type="hidden" name="locationIds" value={JSON.stringify(selectedLocations)} />
                    <input type="hidden" name="activate" value={activate.toString()} />

                    <InlineStack align="end">
                      <Button
                        submit
                        variant="primary"
                        disabled={isSubmitting || selectedLocations.length === 0}
                        loading={isSubmitting}
                      >
                        {`${activate ? 'Activate' : 'Deactivate'} Inventory at ${selectedLocations.length} Location${selectedLocations.length !== 1 ? 's' : ''}`}
                      </Button>
                    </InlineStack>
                  </BlockStack>
                </Form>

                {actionData?.success && (
                  <Banner tone="success">
                    <Text as="p">{actionData.message}</Text>
                    {actionData.operationId && (
                      <Text as="p" variant="bodySm" tone="subdued">
                        Operation ID: {actionData.operationId}
                      </Text>
                    )}
                  </Banner>
                )}

                {actionData?.error && (
                  <Banner tone="critical">
                    <Text as="p">{actionData.error}</Text>
                  </Banner>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>

          <Layout.Section variant="oneThird">
            <Card>
              <BlockStack gap="300">
                <Text variant="headingSm" as="h3">
                  How it works
                </Text>

                <BlockStack gap="200">
                  <Text as="p" variant="bodySm">
                    1. <strong>Fetch Products:</strong> Get all products with tracked inventory
                  </Text>
                  <Text as="p" variant="bodySm">
                    2. <strong>Process Variants:</strong> Identify all product variants with inventory items
                  </Text>
                  <Text as="p" variant="bodySm">
                    3. <strong>Apply Changes:</strong> Activate or deactivate inventory at selected locations
                  </Text>
                  <Text as="p" variant="bodySm">
                    4. <strong>Complete:</strong> View results and any errors in the operations log
                  </Text>
                </BlockStack>
              </BlockStack>
            </Card>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}