import type { LoaderFunctionArgs } from "@remix-run/node";
import { Layout, Page, Text, BlockStack, Card, IndexTable, Button, Badge, ButtonGroup, useBreakpoints, IndexFilters, useSetIndexFiltersMode, Modal, DropZone, LegacyStack } from "@shopify/polaris";
import { useLoaderData, useNavigate, useNavigation, useSubmit, useActionData, useSearchParams } from "@remix-run/react";
import React, { useState, useCallback, useEffect } from "react";
import { renderShopifyId } from "../utils";
import { authenticate } from "../shopify.server";
import { GET_MENUS, GET_MENUS_PAGINATION, GET_DUPLICATE_MENUS, CREATE_MENU } from "../graphql/admin";
import { GraphQL } from "../utils.server";
import { LoaderSearchParams } from "../types/Utils";
import { ActionProcessor, createAction, createSuccessResponse, createErrorResponse } from "../utils/remix-extension.server";
import { useActionToast } from "../hooks/useActionToast";

/**
 * Extended search parameters for menu pagination
 */
interface ExtendedLoaderSearchParams extends LoaderSearchParams {
  start_cursor?: string;
  end_cursor?: string;
  operation?: 'next' | 'previous';
  query?: string;
}

/**
 * Menu duplication output type
 */
interface DuplicateMenusOutput {
  duplicatedCount: number;
}

/**
 * Menu export output type
 */
interface ExportMenuOutput {
  content: string;
  filename: string;
}

/**
 * Menu import output type
 */
interface ImportMenuOutput {
  importedCount: number;
}

/**
 * Loader function to fetch menus with pagination support
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const requestUrl = new URL(request.url);
  const searchParams = Object.fromEntries(requestUrl.searchParams) as unknown as ExtendedLoaderSearchParams;

  const menusVariables: any = {
    first: 10,
    startCursor: searchParams.start_cursor,
    endCursor: searchParams.end_cursor,
  };

  // Add query parameter if search text is provided
  if (searchParams.query) {
    menusVariables.query = searchParams.query;
  }

  try {
    // Use appropriate query based on pagination direction
    const query = searchParams.operation === 'previous' ? GET_MENUS_PAGINATION : GET_MENUS;

    const menusResponse = await GraphQL.execute(admin, query, { variables: menusVariables });

    return {
      menus: menusResponse?.menus.edges,
      pageInfo: menusResponse?.menus.pageInfo,
      shop: session.shop
    };
  } catch (error) {
    console.error("Failed to fetch menus:", error);
    return {
      menus: [],
      pageInfo: null,
      shop: session.shop,
      error: error instanceof Error ? error.message : String(error)
    };
  }
};

/**
 * Removes ID fields from menu item objects for safe duplication
 * @param obj - The object to process
 * @returns A new object with ID fields removed
 */
function removeId(obj: any): any {
  if (Array.isArray(obj)) {
    return obj.map(removeId);
  } else if (typeof obj === 'object' && obj !== null) {
    const newObj: any = {};
    for (const key in obj) {
      if (key !== 'id') {
        newObj[key] = removeId(obj[key]);
      }
    }
    return newObj;
  }
  return obj;
}

/**
 * Action handler implementations for menu operations
 */
const actionHandlers: ActionProcessor = {
  /**
   * Handles the duplicateMenus action to create copies of selected menus
   * @param admin - Shopify admin API
   * @param input - Object containing the menu IDs to duplicate
   * @returns ActionResponse with the duplication result or error
   */
  duplicateMenus: async ({ admin, input }) => {
    const targetMenus = input.ids as string[];

    // Validate input
    if (!targetMenus?.length) {
      return createErrorResponse('No menus selected');
    }

    try {
      // Fetch detailed menu data for duplication
      const menusVariables = {
        first: targetMenus.length,
        query: targetMenus.map((id) => `id:${renderShopifyId(id).id}`).join(' OR ')
      };

      const menusResponse = await GraphQL.execute(admin, GET_DUPLICATE_MENUS, { variables: menusVariables });

      // Validate response
      if (!menusResponse?.menus?.edges?.length) {
        return createErrorResponse('No menus found to duplicate');
      }

      let duplicatedCount = 0;

      // Create a duplicate for each selected menu
      for (const { node } of menusResponse.menus.edges) {
        const inputItems = node.items;
        const sanitizedItems = removeId(inputItems);

        const menuCreateVariables = {
          title: `Copy of ${node.title}`,
          handle: `copy-of-${node.handle}`,
          items: sanitizedItems
        };

        const createResponse = await GraphQL.execute(admin, CREATE_MENU, { variables: menuCreateVariables });

        // Check for user errors from mutations
        if (createResponse?.menuCreate?.userErrors?.length && createResponse?.menuCreate?.userErrors?.length > 0) {
          console.error("User errors:", createResponse.menuCreate.userErrors);
          throw new Error(createResponse.menuCreate.userErrors[0].message);
        }

        if (createResponse?.menuCreate?.menu?.id) {
          duplicatedCount++;
        }
      }

      return createSuccessResponse(
        { duplicatedCount },
        duplicatedCount === 1
          ? '1 menu duplicated successfully'
          : `${duplicatedCount} menus duplicated successfully`
      );
    } catch (error) {
      console.error("Failed to duplicate menus:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Exports the selected menus as JSON
   * @param admin - Shopify admin API
   * @param input - Object containing the menu IDs to export
   * @returns ActionResponse with the content and filename for download
   */
  exportMenus: async ({ admin, input }) => {
    const targetMenus = input.ids as string[];

    // Validate input
    if (!targetMenus?.length) {
      return createErrorResponse('No menus selected for export');
    }

    try {
      // Fetch detailed menu data for export
      const menusVariables = {
        first: targetMenus.length,
        query: targetMenus.map((id) => `id:${renderShopifyId(id).id}`).join(' OR ')
      };

      const menusResponse = await GraphQL.execute(admin, GET_DUPLICATE_MENUS, { variables: menusVariables });

      // Validate response
      if (!menusResponse?.menus?.edges?.length) {
        return createErrorResponse('No menus found to export');
      }

      // Prepare the menu data for export
      const menusData = menusResponse.menus.edges.map(({ node }: any) => {
        return {
          title: node.title,
          handle: node.handle,
          items: node.items
        };
      });

      // Create a downloadable file
      const filename = `menu-export-${new Date().toISOString().slice(0, 10)}.json`;
      const fileContent = JSON.stringify(menusData, null, 2);

      // For blob and data URLs, we need to return content that can be converted to Blob
      return createSuccessResponse(
        {
          content: fileContent,
          filename
        },
        `${menusData.length} menu${menusData.length > 1 ? 's' : ''} exported successfully`
      );
    } catch (error) {
      console.error("Failed to export menus:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Imports menus from a JSON file
   * @param admin - Shopify admin API
   * @param input - Object containing the menu data to import
   * @returns ActionResponse with the number of menus imported
   */
  importMenus: async ({ admin, input }) => {
    const { menuData } = input as { menuData: any[] };

    // Validate input
    if (!menuData?.length) {
      return createErrorResponse('No menu data provided for import');
    }

    try {
      let importedCount = 0;

      // Import each menu
      for (const menu of menuData) {
        const sanitizedItems = removeId(menu.items || []);

        const menuCreateVariables = {
          title: menu.title,
          handle: menu.handle || `imported-menu-${new Date().getTime()}`,
          items: sanitizedItems
        };

        const createResponse = await GraphQL.execute(admin, CREATE_MENU, { variables: menuCreateVariables });

        // Check for user errors from mutations
        if (createResponse?.menuCreate?.userErrors?.length && createResponse?.menuCreate?.userErrors?.length > 0) {
          console.error("User errors:", createResponse.menuCreate.userErrors);
          throw new Error(createResponse.menuCreate.userErrors[0].message);
        }

        if (createResponse?.menuCreate?.menu?.id) {
          importedCount++;
        }
      }

      return createSuccessResponse(
        { importedCount },
        importedCount === 1
          ? '1 menu imported successfully'
          : `${importedCount} menus imported successfully`
      );
    } catch (error) {
      console.error("Failed to import menus:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  }
};

/**
 * Action handler for the menus page
 */
export const action = createAction(actionHandlers, {
  source: "menus"
});

/**
 * Handle React useLayoutEffect SSR warnings with useEffect
 * This follows the recommendation from React team for handling useLayoutEffect in SSR
 */
React.useLayoutEffect = React.useEffect;

/**
 * Banner information interface
 */
export interface BannerInfo {
  success: string | null;
  errors: string[] | null;
}

// Available views for menu filtering
const views = [
  {
    id: 'all-menus',
    content: 'All menus',
    accessibilityLabel: 'All menus',
    panelID: 'all-menus-panel',
  }
];

/**
 * Main component for the Menus page
 */
export default function MenusPage() {
  // Hooks for navigation and data submission
  const nav = useNavigation();
  const submit = useSubmit();
  const navigate = useNavigate();
  const actionData = useActionData<typeof action>();
  const [searchParams] = useSearchParams();

  // Data from loader
  const loaderData = useLoaderData<typeof loader>();
  const menus = loaderData.menus || [];
  const pageInfo = loaderData.pageInfo || null;
  const loaderError = 'error' in loaderData ? loaderData.error : null;
  const shop = loaderData.shop;

  // Local state
  const [queryValue, setQueryValue] = useState('');
  const [selectedTabIndex, setSelectedTabIndex] = useState(0);
  const [importActive, setImportActive] = useState(false);
  const [importData, setImportData] = useState<any[]>([]);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [exportActive, setExportActive] = useState(false);

  // Refs
  const searchTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  // UI state hooks
  const isLoading = ["loading", "submitting"].includes(nav.state);
  const smDown = useBreakpoints().smDown;
  const { mode, setMode } = useSetIndexFiltersMode();

  // Handle action data and loader errors with toast notifications
  useActionToast<any>(
    loaderError ? { success: false, error: loaderError } : null,
    { showSuccessToast: false }
  );

  // Handle action responses with toast notifications
  useActionToast<any>(
    actionData,
    { showSuccessToast: true }
  );

  /**
   * Handles tab change
   */
  const handleTabChange = useCallback((selectedTab: number) => {
    setSelectedTabIndex(selectedTab);
    // Would add more functionality here if we had different menu types
  }, []);

  /**
   * Updates queryValue state and triggers search after debouncing
   */
  const handleQueryChange = useCallback((value: string) => {
    setQueryValue(value);

    // Clear any pending timeout
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    // Set a new timeout for the search
    searchTimeoutRef.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (value) {
        params.set('query', value);
      } else {
        params.delete('query');
      }

      // Use Remix navigation
      navigate(`?${params.toString()}`);

      // Clear the timeout reference
      searchTimeoutRef.current = null;
    }, 300);
  }, [navigate, searchParams]);

  /**
   * Clears the search query
   */
  const handleQueryClear = useCallback(() => {
    setQueryValue('');
    const params = new URLSearchParams(searchParams);
    params.delete('query');
    navigate(`?${params.toString()}`);
  }, [navigate, searchParams]);

  /**
   * Clears all filters
   */
  const handleClearAll = useCallback(() => {
    setSelectedTabIndex(0);
    setQueryValue('');
  }, []);

  /**
   * Handles duplicating a menu
   */
  const handleDuplicate = useCallback((menuId: string) => {
    submit({
      action: 'duplicateMenus',
      ids: [menuId]
    }, {
      replace: true,
      method: "POST",
      encType: "application/json"
    });
  }, [submit]);

  /**
   * Handles exporting a menu
   */
  const handleExport = useCallback((menuId: string) => {
    submit({
      action: 'exportMenus',
      ids: [menuId]
    }, {
      replace: true,
      method: "POST",
      encType: "application/json"
    });
    // The modal will be shown when the action responds successfully in the useEffect
  }, [submit]);

  /**
   * Handles file drop for menu import
   */
  const handleDropZoneDrop = useCallback(
    (_dropFiles: File[], acceptedFiles: File[], _rejectedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        setImportFile(acceptedFiles[0]);

        // Read the file content
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const fileContent = e.target?.result as string;
            const jsonData = JSON.parse(fileContent);
            setImportData(jsonData);
          } catch (error) {
            console.error("Error parsing imported file:", error);
            setImportData([]);
          }
        };
        reader.readAsText(acceptedFiles[0]);
      }
    },
    []
  );

  /**
   * Handles importing menus from uploaded file
   */
  const handleImport = useCallback(() => {
    if (importData.length === 0) {
      return;
    }

    submit({
      action: 'importMenus',
      menuData: importData
    }, {
      replace: true,
      method: "POST",
      encType: "application/json",
    });

    // Close the modal after import
    setImportActive(false);
  }, [submit, importData]);

  /**
   * Handles pagination navigation
   */
  const handlePagination = useCallback((
    startCursor: string | undefined | null,
    endCursor: string | undefined | null,
    operation: 'next' | 'previous' = 'next'
  ) => {
    const params = new URLSearchParams(searchParams);
    params.set('start_cursor', startCursor || '');
    params.set('end_cursor', endCursor || '');
    params.set('operation', operation);

    // Use Remix navigation
    navigate(`?${params.toString()}`);
  }, [navigate, searchParams]);

  // Handle export data when action completes
  useEffect(() => {
    if (actionData) {
      // Show the export modal when export is successful
      if (actionData.success &&
        actionData.data?.content &&
        actionData.data?.filename) {
        setExportActive(true);
      }
    }
  }, [actionData]);

  const resourceName = {
    singular: 'menu',
    plural: 'menus',
  };

  // Generate row markup for the table
  let rowMarkup: JSX.Element[] = [];
  try {
    rowMarkup = menus?.map(
      ({ node }: any, index: number) => (
        <IndexTable.Row
          id={node.id}
          key={node.id}
          position={index}
        >
          <IndexTable.Cell>
            <Text variant="bodyMd" fontWeight="bold" as="span">
              {node.title}
            </Text>
          </IndexTable.Cell>
          <IndexTable.Cell>
            {node.handle}
          </IndexTable.Cell>
          <IndexTable.Cell>
            <Badge tone="info">
              {`${node.itemCount || (node.items && node.items.length) || 0} items`}
            </Badge>
          </IndexTable.Cell>
          <IndexTable.Cell>
            <ButtonGroup noWrap>
              <Button
                onClick={() => handleExport(node.id)}
                disabled={isLoading}
              >
                Export
              </Button>
              <Button
                onClick={() => handleDuplicate(node.id)}
                disabled={isLoading}
              >
                Duplicate
              </Button>
            </ButtonGroup>
          </IndexTable.Cell>
        </IndexTable.Row>
      ),
    ) || [];
  } catch (error) {
    console.error("Error generating row markup:", error);
    rowMarkup = [];
  }

  // Define filters
  const filters: Array<{
    key: string;
    label: string;
    filter: React.ReactNode;
    shortcut?: boolean;
  }> = [];

  return (
    <Page
      backAction={{ content: 'Config', url: '/app/operations' }}
      title="Menus"
      secondaryActions={[
        {
          content: 'Import',
          disabled: isLoading,
          onAction: () => setImportActive(true)
        }
      ]}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="300">

            <Card padding="0">
              <IndexFilters
                queryValue={queryValue}
                queryPlaceholder="Search menus"
                onQueryChange={handleQueryChange}
                onQueryClear={handleQueryClear}
                onClearAll={handleClearAll}
                cancelAction={{
                  onAction: () => { },
                  disabled: false,
                }}
                tabs={views}
                selected={selectedTabIndex}
                onSelect={handleTabChange}
                mode={mode}
                setMode={setMode}
                filters={filters}
              />
              <IndexTable
                condensed={smDown}
                resourceName={resourceName}
                itemCount={menus.length}
                selectable={false}
                headings={[
                  { title: 'Title' },
                  { title: 'Handle' },
                  { title: 'Items' },
                  { title: 'Actions' },
                ]}
                pagination={{
                  hasNext: pageInfo?.hasNextPage,
                  hasPrevious: pageInfo?.hasPreviousPage,
                  onNext: () => handlePagination(pageInfo?.startCursor, pageInfo?.endCursor),
                  onPrevious: () => handlePagination(pageInfo?.startCursor, pageInfo?.endCursor, 'previous')
                }}
              >
                {rowMarkup}
              </IndexTable>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>

      {/* Import Modal */}
      <Modal
        open={importActive}
        onClose={() => setImportActive(false)}
        title="Import Menus"
        primaryAction={{
          content: 'Import',
          onAction: handleImport,
          disabled: !importFile || importData.length === 0
        }}
        secondaryActions={[
          {
            content: 'Cancel',
            onAction: () => setImportActive(false)
          }
        ]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <Text as="p">
              Upload a JSON file containing menu data. The file should be an array of menu objects with title, handle, and items.
            </Text>

            <DropZone
              accept="application/json"
              type="file"
              onDrop={handleDropZoneDrop}
              variableHeight
            >
              {!importFile && <DropZone.FileUpload actionHint="or drop files to upload" />}
              {importFile && (
                <LegacyStack vertical>
                  <LegacyStack alignment="center">
                    <div>
                      {importFile.name} ({Math.round(importFile.size / 1024)} KB)
                    </div>
                  </LegacyStack>
                </LegacyStack>
              )}
            </DropZone>

            {importData.length > 0 && (
              <Text as="p">
                Found {importData.length} menu{importData.length !== 1 ? 's' : ''} in the uploaded file.
              </Text>
            )}
          </BlockStack>
        </Modal.Section>
      </Modal>

      {/* Export Modal */}
      <Modal
        open={exportActive}
        onClose={() => setExportActive(false)}
        title="Export Successful"
        primaryAction={{
          content: 'Download',
          onAction: () => {
            if (actionData?.success && actionData?.data?.content && actionData?.data?.filename) {
              // Create a blob from the content
              const blob = new Blob([actionData.data.content], { type: 'application/json' });

              // Create a URL for the blob
              const url = URL.createObjectURL(blob);

              // Create an anchor element and trigger download
              const a = document.createElement('a');
              a.href = url;
              a.download = actionData.data.filename;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);

              // Revoke the URL to free up memory
              URL.revokeObjectURL(url);

              setExportActive(false);
            }
          }
        }}
        secondaryActions={[
          {
            content: 'Close',
            onAction: () => setExportActive(false)
          }
        ]}
      >
        <Modal.Section>
          <Text as="p">
            Your menus have been exported successfully. Click the Download button to save the file.
          </Text>
        </Modal.Section>
      </Modal>
    </Page>
  );
}