import { Layout, Page, Text, BlockStack, Card, IndexTable, Button, Badge, Banner, ButtonGroup, useBreakpoints, Popover, ActionList, IndexFilters, useSetIndexFiltersMode, InlineStack } from "@shopify/polaris";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { useActionData, useLoaderData, useNavigation, useSubmit, useNavigate, useSearchParams } from "@remix-run/react";
import { LoaderFunctionArgs } from "@remix-run/node";
import { DeleteIcon, PageDownIcon } from "@shopify/polaris-icons";
import React, { useEffect, useState, useCallback } from "react";
import db from "../db.server";
import { AdminOperationType } from "../types/Utils";
import { LatestOperationBanner } from "../components/OperationProgress";
import { EXPORT_PRODUCTS_QUERY } from "../graphql/admin";
import { authenticate } from "../shopify.server";
import { ShopifyBulk } from "../utils.server";
import DateComponent from "../components/Date";

/**
 * Handle React useLayoutEffect SSR warnings with useEffect
 * This follows the recommendation from React team for handling useLayoutEffect in SSR
 */
React.useLayoutEffect = React.useEffect;

export interface BannerInfo {
  success: string | null;
  errors: string[] | null;
}

/**
 * Action handler implementations for export operations
 */
const actionHandlers: ActionProcessor = {
  /**
   * Starts a standard product export operation
   * @param admin - Shopify admin API
   * @param session - Current session
   * @returns ActionResponse with the operation information or error
   */
  startStandardExport: async ({ admin, session }) => {
    try {
      // Start a bulk operation to query all products for standard export
      const operation = await ShopifyBulk.query(
        admin,
        session.shop,
        EXPORT_PRODUCTS_QUERY,
        AdminOperationType.EXPORT_PRODUCT_STANDARD,
        {
          metadata: {
            description: "Standard product export operation"
          }
        }
      );

      return createSuccessResponse(
        operation,
        "Standard export job started. You will be able to download the file once the export is complete."
      );
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Deletes an export file from the database
   * @param input - Object containing the export file ID
   * @returns ActionResponse indicating success or failure
   */
  deleteExport: async ({ input }) => {
    try {
      const { id } = input as { id: string };
      await db.fileExport.delete({
        where: { id }
      });
      return createSuccessResponse(null, "Export file deleted successfully");
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  }
};

/**
 * Loader function for exports page
 * @param param0 - Loader function arguments
 * @returns Page data including export history, pagination info, filters, and shop settings
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const { searchParams } = new URL(request.url);

  // Extract and normalize filter parameters
  const type = searchParams.get('type') || 'all-exports';
  const search = searchParams.get('q') || '';

  // Parse pagination parameters with defaults
  const pageNumber = parseInt(searchParams.get('page') || '1', 10);
  const pageSize = parseInt(searchParams.get('pageSize') || '10', 10);
  const skip = (pageNumber - 1) * pageSize;

  // Build database query conditions
  const where: any = {};

  // Apply type filter if not "all"
  if (type && type !== 'all-exports') {
    where.type = type === 'standard-exports' ? 'standard' : 'awin';
  }

  // Apply search filter if provided
  if (search) {
    where.filename = {
      contains: search,
      mode: 'insensitive',
    };
  }

  // Get total count for pagination
  const totalCount = await db.fileExport.count({ where });

  // Get paginated items
  const items = await db.fileExport.findMany({
    where,
    orderBy: {
      createdAt: "desc",
    },
    skip,
    take: pageSize,
  });

  return {
    historyItems: items,
    pagination: {
      totalCount,
      pageSize,
      currentPage: pageNumber,
      totalPages: Math.ceil(totalCount / pageSize)
    },
    appliedFilters: {
      type,
      search
    },
    appUrl: `${process.env.SHOPIFY_APP_URL}`,
    shop: session.shop,
  };
};

export const action = createAction(actionHandlers, {
  source: "export"
});

// Available views for the table
const views = [
  {
    id: 'all-exports',
    content: 'All exports',
    accessibilityLabel: 'All exports',
    panelID: 'all-exports-panel',
  },
  {
    id: 'standard-exports',
    content: 'Standard exports',
    accessibilityLabel: 'Standard exports',
    panelID: 'standard-exports-panel',
  }
];

export default function ExportComponent() {
  const nav = useNavigation();
  const submit = useSubmit();
  const navigate = useNavigate();
  const actionData = useActionData<typeof action>();
  const loaderData = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const { historyItems, pagination, appliedFilters, appUrl, shop } = loaderData;
  const [bannerInfo, setBannerInfo] = useState<BannerInfo>();
  const isLoading = ["loading", "submitting"].includes(nav.state);
  const smDown = useBreakpoints().smDown;

  // Export action popover state
  const [popoverActive, setPopoverActive] = useState(false);
  const togglePopoverActive = useCallback(() => setPopoverActive((active) => !active), []);

  // Index filters state
  const [selectedTabIndex, setSelectedTabIndex] = useState(() => {
    if (appliedFilters.type === 'standard-exports') return 1;
    if (appliedFilters.type === 'awin-exports') return 2;
    return 0;
  });
  const [queryValue, setQueryValue] = useState(appliedFilters.search || '');
  const [viewType, setViewType] = useState<'all' | 'standard' | 'awin'>(() => {
    if (appliedFilters.type === 'standard-exports') return 'standard';
    if (appliedFilters.type === 'awin-exports') return 'awin';
    return 'all';
  });
  const { mode, setMode } = useSetIndexFiltersMode();

  /**
   * Handles tab change and updates both state and URL
   * @param selectedTab - The index of the selected tab
   */
  const handleTabChange = useCallback((selectedTab: number) => {
    setSelectedTabIndex(selectedTab);

    // Update viewType state to match tab selection
    const newViewType = selectedTab === 0 ? 'all' :
      selectedTab === 1 ? 'standard' : 'awin';
    setViewType(newViewType);

    // Update URL with the new filter type
    const params = new URLSearchParams(searchParams);
    const newType = selectedTab === 0 ? 'all-exports' : 'standard-exports';

    params.set('type', newType);
    params.set('page', '1'); // Reset to page 1 when changing view

    // Use Remix navigation instead of window.location.href
    navigate(`?${params.toString()}`);
  }, [navigate, searchParams]);

  // Store search timeout reference
  const searchTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  /**
   * Updates queryValue state and triggers search after debouncing
   * @param value - The search query entered by user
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
        params.set('q', value);
      } else {
        params.delete('q');
      }
      params.set('page', '1'); // Reset to page 1 when searching

      // Use Remix navigation
      navigate(`?${params.toString()}`);

      // Clear the timeout reference
      searchTimeoutRef.current = null;
    }, 300);
  }, [navigate, searchParams]);

  /**
   * Navigates to the previous page by updating the URL page parameter
   */
  const handlePreviousPage = useCallback(() => {
    if (pagination.currentPage > 1) {
      const params = new URLSearchParams(searchParams);
      params.set('page', (pagination.currentPage - 1).toString());

      // Use Remix navigation
      navigate(`?${params.toString()}`);
    }
  }, [pagination.currentPage, navigate, searchParams]);

  /**
   * Navigates to the next page by updating the URL page parameter
   */
  const handleNextPage = useCallback(() => {
    if (pagination.currentPage < pagination.totalPages) {
      const params = new URLSearchParams(searchParams);
      params.set('page', (pagination.currentPage + 1).toString());

      // Use Remix navigation
      navigate(`?${params.toString()}`);
    }
  }, [pagination.currentPage, pagination.totalPages, navigate, searchParams]);

  /**
   * Clears the search query and updates the URL
   */
  const handleQueryClear = useCallback(() => {
    setQueryValue('');
    const params = new URLSearchParams(searchParams);
    params.delete('q');
    navigate(`?${params.toString()}`);
  }, [navigate, searchParams]);

  /**
   * Clears all filters and resets to default state
   */
  const handleClearAll = useCallback(() => {
    // Reset all filters and navigate to clean URL
    setSelectedTabIndex(0);
    setViewType('all');
    setQueryValue('');
    navigate('?'); // Navigate to page with no params
  }, [navigate]);

  // The initial tab setting is now handled in the useState initializers

  // Define filters for IndexFilters
  const filters: Array<{
    key: string;
    label: string;
    filter: React.ReactNode;
    shortcut?: boolean;
  }> = [];

  // Handle exports
  const handleExport = (exportType: 'standard' | 'awin') => {
    submit(
      {
        action: exportType === 'standard' ? "startStandardExport" : "startAwinExport"
      },
      { replace: true, method: "POST", encType: "application/json" },
    );
    setPopoverActive(false);
  };

  // Handle deletion
  const handleDelete = (id: string) => {
    // Confirm before deleting
    if (confirm("Are you sure you want to delete this export file?")) {
      submit(
        {
          action: "deleteExport",
          id
        },
        { replace: true, method: "POST", encType: "application/json" },
      );
    }
  };

  useEffect(() => {
    if (actionData) {
      setBannerInfo(actionData);
    }
  }, [actionData]);

  // We now update viewType directly within handleTabChange

  const resourceName = {
    singular: 'export',
    plural: 'exports',
  };

  // Generate row markup with error handling
  let rowMarkup: JSX.Element[] = [];
  try {
    rowMarkup = historyItems?.map(
      ({ id, filename, automatic, createdAt, url, type }, index) => (
        <IndexTable.Row
          id={id}
          key={id}
          position={index}
        >
          <IndexTable.Cell>
            <Text variant="bodyMd" fontWeight="bold" as="span">
              {filename}
            </Text>
          </IndexTable.Cell>
          <IndexTable.Cell>
            <Badge tone={type === 'standard' ? "info" : "magic"}>
              {type === 'standard' ? "Standard" : "AWIN"}
            </Badge>
          </IndexTable.Cell>
          <IndexTable.Cell>
            <Badge tone={automatic ? "info" : "success"}>
              {automatic ? "Automatic" : "Manual"}
            </Badge>
          </IndexTable.Cell>
          <IndexTable.Cell>
            <DateComponent date={createdAt} />
          </IndexTable.Cell>
          <IndexTable.Cell>
            <ButtonGroup noWrap>
              <Button icon={PageDownIcon} url={url}>Download</Button>
              <Button
                icon={DeleteIcon}
                tone="critical"
                onClick={() => handleDelete(id)}
                disabled={isLoading}
              >
                Delete
              </Button>
            </ButtonGroup>
          </IndexTable.Cell>
        </IndexTable.Row>
      ),
    );
  } catch (error) {
    console.error("Error generating row markup:", error);
    rowMarkup = [];
  }

  // Build secondary actions based on view type
  const secondaryActions: { content: string; onAction: () => void }[] = [];

  const exportActions = [
    {
      content: 'Start Standard Export',
      onAction: () => handleExport('standard'),
    }
  ];

  // Create an activator button for the popover
  const activator = (
    <Button onClick={togglePopoverActive} disclosure disabled={isLoading}>
      Start Export
    </Button>
  );

  return (
    <Page
      backAction={{ content: "Config", url: "/app/operations" }}
      title="Export"
      primaryAction={
        <Popover
          active={popoverActive}
          activator={activator}
          autofocusTarget="first-node"
          onClose={togglePopoverActive}
        >
          <ActionList
            actionRole="menuitem"
            items={exportActions}
          />
        </Popover>
      }
      secondaryActions={secondaryActions}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="300">
            {/* Latest operations banner for standard export */}
            <LatestOperationBanner
              operationType={AdminOperationType.EXPORT_PRODUCT_STANDARD}
              returnPath="/app/operations/export"
              showDetails={false}
            />

            {bannerInfo?.errors && bannerInfo?.errors?.length > 0 && !isLoading && (
              <Banner tone="warning" title="Something went wrong..">
                {bannerInfo?.errors?.map((error, index) => (
                  <p key={index}>{error}</p>
                ))}
              </Banner>
            )}

            <Card padding="0">
              <IndexFilters
                queryValue={queryValue}
                queryPlaceholder="Search exports"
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
                canCreateNewView={false}
              />
              <IndexTable
                condensed={smDown}
                resourceName={resourceName}
                itemCount={pagination.totalCount}
                selectable={false}
                headings={[
                  { title: 'Filename' },
                  { title: 'Export Type' },
                  { title: 'Source' },
                  { title: 'Date' },
                  { title: 'Actions' },
                ]}
                pagination={{
                  hasNext: pagination.currentPage < pagination.totalPages,
                  hasPrevious: pagination.currentPage > 1,
                  onNext: handleNextPage,
                  onPrevious: handlePreviousPage
                }}
              >
                {rowMarkup}
              </IndexTable>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
