import { LoaderFunctionArgs, ActionFunctionArgs } from "@remix-run/node";
import { useLoaderData, useActionData, useNavigation, useNavigate, useSubmit, useSearchParams } from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  Badge,
  IndexTable,
  InlineStack,
  Box,
  Select,
  TextField,
  IndexFilters,
  IndexFiltersMode,
  Modal,
  TextContainer,
  Pagination,
  EmptyState,
  useIndexResourceState,
  Tabs,
  Tooltip,
} from "@shopify/polaris";
import {
  ClipboardIcon,
} from "@shopify/polaris-icons";
import { authenticate } from "~/shopify.server";
import translationService from "~/services/translation.server";
import { GET_SHOP_LOCALES } from "~/graphql/admin/common";
import { GraphQL } from "~/utils.server";
import type { GetShopLocalesQuery } from "../types/codegen/admin/admin.generated";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { useState, useCallback } from "react";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { useEffect } from "react";
import {
  TRANSLATABLE_RESOURCE_TYPE_LABELS,
} from "../constants/translatable-resource-types";
import { TranslatableResourceType, LocalizableContentType } from "../types/codegen/admin/admin.types";
import { AdminOperationStatus } from "@prisma/client";

// Content type labels for better UX
const LOCALIZABLE_CONTENT_TYPE_LABELS: Record<LocalizableContentType, string> = {
  [LocalizableContentType.Html]: 'HTML',
  [LocalizableContentType.RichTextField]: 'Rich Text',
  [LocalizableContentType.MultiLineTextField]: 'Multi-line Text',
  [LocalizableContentType.SingleLineTextField]: 'Single-line Text',
  [LocalizableContentType.String]: 'String',
  [LocalizableContentType.InlineRichText]: 'Inline Rich Text',
  [LocalizableContentType.ListSingleLineTextField]: 'List of Single-line Text',
  [LocalizableContentType.ListMultiLineTextField]: 'List of Multi-line Text',
  [LocalizableContentType.FileReference]: 'File Reference',
  [LocalizableContentType.ListFileReference]: 'List of File References',
  [LocalizableContentType.Link]: 'Link',
  [LocalizableContentType.ListLink]: 'List of Links',
  [LocalizableContentType.Url]: 'URL',
  [LocalizableContentType.ListUrl]: 'List of URLs',
  [LocalizableContentType.Uri]: 'URI',
  [LocalizableContentType.Json]: 'JSON',
  [LocalizableContentType.JsonString]: 'JSON String',
};

interface LoaderData {
  shopLocales: GetShopLocalesQuery['shopLocales'];
  translationEntries: {
    id: string;
    locale: string;
    key: string;
    value: string | null;
    originalValue: string | null;
    translatedValue: string | null;
    shouldTranslate: boolean;
    isTranslated: boolean;
    isOutdated: boolean;
    isRegistered: boolean;
    registrationAttempts: number;
    lastRegistrationError: string | null;
    contentType: string | null;
    resourceType: string;
    resourceId: string;
    createdAt: string;
    updatedAt: string;
  }[];
  filters: {
    locale?: string;
    resourceType?: string;
    translationStatus?: string;
    contentType?: string;
    search?: string;
    tab?: string;
  };
  pagination: {
    totalCount: number;
    pageSize: number;
    currentPage: number;
    totalPages: number;
  };
  tabCounts: {
    all: number;
    needs_translation: number;
    translated: number;
    outdated: number;
  };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);

  // Parse filters from URL params
  const urlFilters = {
    locale: url.searchParams.get('locale') || undefined,
    resourceType: url.searchParams.get('resourceType') || undefined,
    translationStatus: url.searchParams.get('translationStatus') || undefined,
    contentType: url.searchParams.get('contentType') || undefined,
    search: url.searchParams.get('search') || undefined,
    tab: url.searchParams.get('tab') || 'all', // Add tab filter
  };

  // Parse pagination parameters
  const pageNumber = parseInt(url.searchParams.get('page') || '1', 10);
  const pageSize = parseInt(url.searchParams.get('pageSize') || '50', 10);

  // Fetch shop locales
  const shopLocalesResponse = await GraphQL.execute<GetShopLocalesQuery>(admin, GET_SHOP_LOCALES, {
    variables: { published: true },
  });

  const shopLocales = shopLocalesResponse?.shopLocales || [];

  // Map tab to translationStatus for backend filtering
  let effectiveTranslationStatus = urlFilters.translationStatus;
  if (urlFilters.tab && urlFilters.tab !== 'all' && !urlFilters.translationStatus) {
    effectiveTranslationStatus = urlFilters.tab;
  }

  // Get primary locale to exclude it by default when no locale filter is specified
  const primaryLocale = shopLocales.find(locale => locale.primary)?.locale;

  // Fetch translation entries with filters
  const entriesResult = await translationService.getTranslationEntries(session.shop, {
    locale: urlFilters.locale,
    resourceType: urlFilters.resourceType as TranslatableResourceType,
    translationStatus: effectiveTranslationStatus,
    contentType: urlFilters.contentType,
    search: urlFilters.search,
    page: pageNumber,
    limit: pageSize,
    excludePrimaryLocale: !urlFilters.locale,
    primaryLocale: primaryLocale,
  });

  // Get counts for all tabs
  const tabCounts = await translationService.getTranslationTabCounts(
    session.shop,
    true, // excludePrimaryLocale
    primaryLocale
  );

  // Calculate pagination info
  const totalPages = Math.max(1, Math.ceil(entriesResult.total / pageSize));

  return {
    shopLocales,
    translationEntries: entriesResult.entries,
    filters: urlFilters,
    pagination: {
      totalCount: entriesResult.total,
      pageSize,
      currentPage: pageNumber,
      totalPages,
    },
    tabCounts,
  };
};

interface BulkUpdateInput {
  entryIds: string;
  operation: 'mark_translatable' | 'mark_untranslatable' | 'approve_translation' | 'reset_translation' | 'reset_to_default' | 'mark_outdated' | 'mark_current';
}

interface UpdateEntryInput {
  entryId: string;
  translatedValue?: string;
  shouldTranslate?: boolean;
}

const actionHandlers: ActionProcessor = {
  bulkUpdate: async ({ session, input }) => {
    const { entryIds, operation } = input as BulkUpdateInput;
    const ids = entryIds.split(',');

    try {
      let result;

      if (operation === 'reset_to_default') {
        result = await translationService.resetToDefaultTranslatableStatus(session.shop, ids);
      } else {
        result = await translationService.bulkUpdateEntries(session.shop, {
          entryIds: ids,
          operation,
        });
      }

      if (result.success) {
        return createSuccessResponse(
          { updatedCount: result.updatedCount },
          result.message || `Successfully updated ${result.updatedCount} translation entries.`
        );
      } else {
        return createErrorResponse(result.message);
      }
    } catch (error) {
      console.error("Bulk update error:", error);
      return createErrorResponse(
        `Failed to update entries: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  retryRegistration: async ({ session, admin, input }) => {
    try {
      const { forceAll } = input as { forceAll?: boolean };

      // Create a new operation for retry registration
      const { default: adminOperationsService } = await import("../services/admin-operations.server");
      const operation = await adminOperationsService.createOperation({
        shop: session.shop,
        type: forceAll ? 'TRANSLATION_FORCE_REGISTER_ALL' : 'TRANSLATION_RETRY_REGISTRATION',
        name: forceAll ? 'Force Register All Translations' : 'Retry Failed Registrations',
        status: AdminOperationStatus.RUNNING
      });

      // Start the retry registration process
      await translationService.retryFailedRegistrations(
        admin,
        session.shop,
        operation.id,
        { forceAll: forceAll || false }
      );

      return createSuccessResponse(
        { operationId: operation.id },
        forceAll
          ? 'Force registration operation started successfully'
          : 'Retry registration operation started successfully'
      );
    } catch (error) {
      console.error("Retry registration error:", error);
      return createErrorResponse(
        `Failed to start retry registration: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  updateEntry: async ({ session, admin, input }) => {
    const rawInput = input as any;

    // Properly parse form data - convert string booleans to actual booleans
    const parsedInput: UpdateEntryInput = {
      entryId: rawInput.entryId,
      translatedValue: rawInput.translatedValue,
      shouldTranslate: rawInput.shouldTranslate === 'true' || rawInput.shouldTranslate === true,
    };

    try {
      const result = await translationService.updateTranslationEntry(session.shop, parsedInput.entryId, {
        translatedValue: parsedInput.translatedValue,
        shouldTranslate: parsedInput.shouldTranslate,
      }, admin);

      if (result.success) {
        return createSuccessResponse(
          { entryId: parsedInput.entryId },
          "Translation entry updated successfully."
        );
      } else {
        return createErrorResponse(result.message);
      }
    } catch (error) {
      console.error("Update entry error:", error);
      return createErrorResponse(
        `Failed to update entry: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "translations-manage",
});

export default function ManageTranslations() {
  const { shopLocales, translationEntries, filters, pagination, tabCounts } = useLoaderData<LoaderData>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const submit = useSubmit();
  const [searchParams] = useSearchParams();

  // Get primary locale to exclude from selection
  const primaryLocale = shopLocales.find(locale => locale.primary)?.locale;

  // State for filters - exclude primary locale from selection
  const [selectedLocale, setSelectedLocale] = useState(() => {
    const urlLocale = filters.locale || '';
    // If the URL locale is the primary locale, reset to empty (All Locales)
    return urlLocale === primaryLocale ? '' : urlLocale;
  });
  const [selectedResourceType, setSelectedResourceType] = useState(filters.resourceType || '');
  const [selectedTranslationStatus, setSelectedTranslationStatus] = useState(filters.translationStatus || '');
  const [selectedContentType, setSelectedContentType] = useState(filters.contentType || '');
  const [searchValue, setSearchValue] = useState(filters.search || '');
  // Get selected tab from URL filters
  const selectedTabId = filters.tab || 'all';
  const selectedTab = ['all', 'needs_translation', 'translated', 'outdated'].indexOf(selectedTabId);

  // Pagination state
  const currentPage = pagination.currentPage;
  const totalPages = pagination.totalPages;

  // State management
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkOperation, setBulkOperation] = useState<string>('');
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  // Derived state
  const currentTabEntries = translationEntries;
  const isSubmitting = navigation.state === "submitting";
  const isLoading = navigation.state === "loading";

  // Configuration
  const tabs = [
    { id: 'all', content: 'All Translations', badge: tabCounts.all.toString() },
    { id: 'needs_translation', content: 'Needs Translation', badge: tabCounts.needs_translation.toString() },
    { id: 'translated', content: 'Translated', badge: tabCounts.translated.toString() },
    { id: 'outdated', content: 'Outdated', badge: tabCounts.outdated.toString() },
  ];

  // Index resource state for selection
  const resourceIDResolver = (entry: typeof translationEntries[0]) => entry.id;
  const {
    selectedResources,
    allResourcesSelected,
    handleSelectionChange,
  } = useIndexResourceState(currentTabEntries, { resourceIDResolver });

  // Use action toast for success/error messages
  useActionToast(actionData);

  // Clean up URL if it contains primary locale filter
  useEffect(() => {
    if (filters.locale === primaryLocale) {
      const params = new URLSearchParams(searchParams);
      params.delete('locale');
      params.delete('page'); // Reset to first page
      navigate(`?${params.toString()}`, { replace: true });
    }
  }, [filters.locale, primaryLocale, navigate, searchParams]);

  // Filter options
  const localeOptions = [
    { label: 'All Locales', value: '' },
    ...shopLocales
      .filter(locale => !locale.primary)
      .map(locale => ({
        label: `${locale.name} (${locale.locale})`,
        value: locale.locale,
      })),
  ];

  const resourceTypeOptions = [
    { label: 'All Resource Types', value: '' },
    ...Object.entries(TRANSLATABLE_RESOURCE_TYPE_LABELS).map(([key, label]) => ({
      label,
      value: key,
    })),
  ];

  const translationStatusOptions = [
    { label: 'All Statuses', value: '' },
    { label: 'Needs Translation', value: 'needs_translation' },
    { label: 'Translated', value: 'translated' },
    { label: 'Not Translatable', value: 'not_translatable' },
    { label: 'Outdated Translations', value: 'outdated' },
  ];

  const contentTypeOptions = [
    { label: 'All Content Types', value: '' },
    ...Object.entries(LOCALIZABLE_CONTENT_TYPE_LABELS).map(([key, label]) => ({
      label,
      value: key,
    })),
  ];

  const bulkOperationOptions = [
    { label: '— Translation Status —', value: '', disabled: true },
    { label: 'Mark as Translatable', value: 'mark_translatable' },
    { label: 'Mark as Not Translatable', value: 'mark_untranslatable' },
    { label: 'Reset to Default Status', value: 'reset_to_default' },
    { label: '— Translation Actions —', value: '', disabled: true },
    { label: 'Approve Translation', value: 'approve_translation' },
    { label: 'Reset Translation', value: 'reset_translation' },
    { label: '— Content Status —', value: '', disabled: true },
    { label: 'Mark as Outdated', value: 'mark_outdated' },
    { label: 'Mark as Current', value: 'mark_current' },
  ];

  // Apply filters with debouncing
  const handleFiltersChange = useCallback(() => {
    const params = new URLSearchParams();
    if (selectedLocale) params.set('locale', selectedLocale);
    if (selectedResourceType) params.set('resourceType', selectedResourceType);
    if (selectedTranslationStatus) params.set('translationStatus', selectedTranslationStatus);
    if (selectedContentType) params.set('contentType', selectedContentType);
    if (searchValue) params.set('search', searchValue);
    params.set('page', '1');
    navigate(`?${params.toString()}`);
  }, [selectedLocale, selectedResourceType, selectedTranslationStatus, selectedContentType, searchValue, navigate]);

  // Auto-apply filters when they change (debounced)
  useEffect(() => {
    const timeoutId = setTimeout(handleFiltersChange, 300);
    return () => clearTimeout(timeoutId);
  }, [selectedLocale, selectedResourceType, selectedTranslationStatus, selectedContentType, searchValue, handleFiltersChange]);

  // App Bridge loading with proper timing and cleanup
  useAppBridgeLoading(isLoading);

  const handleClearFilters = useCallback(() => {
    setSelectedLocale('');
    setSelectedResourceType('');
    setSelectedTranslationStatus('');
    setSelectedContentType('');
    setSearchValue('');
    navigate('/app/operations/translations/manage');
  }, [navigate]);

  // Pagination handlers
  const handlePageChange = useCallback((page: number) => {
    const params = new URLSearchParams(searchParams);
    params.set('page', page.toString());
    navigate(`?${params.toString()}`);
  }, [navigate, searchParams]);

  const handlePreviousPage = useCallback(() => {
    if (currentPage > 1) {
      handlePageChange(currentPage - 1);
    }
  }, [currentPage, handlePageChange]);

  const handleNextPage = useCallback(() => {
    if (currentPage < totalPages) {
      handlePageChange(currentPage + 1);
    }
  }, [currentPage, totalPages, handlePageChange]);

  // Filters for IndexFilters
  const indexFilters = [
    {
      key: 'locale',
      label: 'Locale',
      filter: (
        <Select
          label="Locale"
          labelHidden
          options={localeOptions}
          value={selectedLocale}
          onChange={setSelectedLocale}
        />
      ),
      shortcut: true,
    },
    {
      key: 'resourceType',
      label: 'Resource Type',
      filter: (
        <Select
          label="Resource Type"
          labelHidden
          options={resourceTypeOptions}
          value={selectedResourceType}
          onChange={setSelectedResourceType}
        />
      ),
      shortcut: true,
    },
    {
      key: 'translationStatus',
      label: 'Translation Status',
      filter: (
        <Select
          label="Translation Status"
          labelHidden
          options={translationStatusOptions}
          value={selectedTranslationStatus}
          onChange={setSelectedTranslationStatus}
        />
      ),
      shortcut: true,
    },
    {
      key: 'contentType',
      label: 'Content Type',
      filter: (
        <Select
          label="Content Type"
          labelHidden
          options={contentTypeOptions}
          value={selectedContentType}
          onChange={setSelectedContentType}
        />
      ),
      shortcut: false, // Not a shortcut to avoid cluttering
    },
  ];

  const appliedFilters = [];
  if (selectedLocale) {
    const localeLabel = localeOptions.find(option => option.value === selectedLocale)?.label || selectedLocale;
    appliedFilters.push({
      key: 'locale',
      label: `Locale: ${localeLabel}`,
      onRemove: () => setSelectedLocale(''),
    });
  }
  if (selectedResourceType) {
    const typeLabel = resourceTypeOptions.find(option => option.value === selectedResourceType)?.label || selectedResourceType;
    appliedFilters.push({
      key: 'resourceType',
      label: `Resource Type: ${typeLabel}`,
      onRemove: () => setSelectedResourceType(''),
    });
  }
  if (selectedTranslationStatus) {
    const statusLabel = translationStatusOptions.find(option => option.value === selectedTranslationStatus)?.label || selectedTranslationStatus;
    appliedFilters.push({
      key: 'translationStatus',
      label: `Status: ${statusLabel}`,
      onRemove: () => setSelectedTranslationStatus(''),
    });
  }
  if (selectedContentType) {
    const contentTypeLabel = contentTypeOptions.find(option => option.value === selectedContentType)?.label || selectedContentType;
    appliedFilters.push({
      key: 'contentType',
      label: `Content Type: ${contentTypeLabel}`,
      onRemove: () => setSelectedContentType(''),
    });
  }

  const handleBulkOperation = useCallback(() => {
    if (selectedResources.length === 0 || !bulkOperation) return;
    setShowBulkModal(true);
  }, [selectedResources.length, bulkOperation]);

  // Entry editing handlers
  const startEditing = useCallback((entry: typeof translationEntries[0]) => {
    setEditingEntry(entry.id);
    setEditValue(entry.translatedValue || entry.originalValue || '');
  }, []);

  const cancelEditing = useCallback(() => {
    setEditingEntry(null);
    setEditValue('');
  }, []);

  // Copy to clipboard handler
  const copyToClipboard = useCallback((text: string) => {
    try {
      navigator.clipboard.writeText(text).then(() => {
        if (typeof window !== 'undefined' && window.shopify?.toast) {
          window.shopify.toast.show('Key copied to clipboard', { isError: false });
        }
      }).catch((err) => {
        console.error('Failed to copy text: ', err);
        if (typeof window !== 'undefined' && window.shopify?.toast) {
          window.shopify.toast.show('Failed to copy key', { isError: true });
        }
      });
    } catch (error) {
      console.error('Clipboard API error: ', error);
      if (typeof window !== 'undefined' && window.shopify?.toast) {
        window.shopify.toast.show('Copy to clipboard failed', { isError: true });
      }
    }
  }, []);

  // Prepare table rows for IndexTable
  const rowMarkup = currentTabEntries.map((entry, index) => {
    const isEditing = editingEntry === entry.id;

    return (
      <IndexTable.Row
        id={entry.id}
        key={entry.id}
        selected={selectedResources.includes(entry.id)}
        position={index}
      >
        <IndexTable.Cell>
          <Badge tone={entry.shouldTranslate ? "success" : "attention"}>
            {entry.shouldTranslate ? "Translatable" : "Not Translatable"}
          </Badge>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" fontWeight="semibold">
            {entry.locale.toUpperCase()}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell className="Polaris-IndexTable__TableCell--hidden-small">
          <Text as="span" variant="bodyMd">
            {TRANSLATABLE_RESOURCE_TYPE_LABELS[entry.resourceType as TranslatableResourceType] || entry.resourceType}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell className="Polaris-IndexTable__TableCell--hidden-small">
          <Text as="span" variant="bodyMd">
            {entry.contentType ? (LOCALIZABLE_CONTENT_TYPE_LABELS[entry.contentType as LocalizableContentType] || entry.contentType) : '-'}
          </Text>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <InlineStack gap="200" blockAlign="center" wrap={false}>
            <Box maxWidth="200px">
              <Tooltip content={entry.key} preferredPosition="above">
                <Text as="span" variant="bodyMd" truncate>
                  {entry.key}
                </Text>
              </Tooltip>
            </Box>
            <Button
              size="micro"
              variant="plain"
              onClick={() => copyToClipboard(entry.key)}
              accessibilityLabel={`Copy key ${entry.key}`}
              icon={ClipboardIcon}
            />
          </InlineStack>
        </IndexTable.Cell>
        <IndexTable.Cell className="Polaris-IndexTable__TableCell--hidden-small">
          <Box maxWidth="250px">
            <Text as="span" variant="bodyMd" truncate tone="subdued">
              {entry.originalValue || '-'}
            </Text>
          </Box>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Box maxWidth="250px">
            {isEditing ? (
              <TextField
                label=""
                labelHidden
                value={editValue}
                onChange={setEditValue}
                autoComplete="off"
                size="slim"
              />
            ) : (
              <Text as="span" variant="bodyMd" truncate>
                {entry.translatedValue || <Text as="span" tone="subdued">-</Text>}
              </Text>
            )}
          </Box>
        </IndexTable.Cell>
        <IndexTable.Cell className="Polaris-IndexTable__TableCell--hidden-small">
          <InlineStack gap="100">
            <Badge tone={entry.isTranslated ? "success" : "info"}>
              {entry.isTranslated ? "Translated" : "Pending"}
            </Badge>
            {entry.isOutdated && (
              <Badge tone="warning">
                Outdated
              </Badge>
            )}
          </InlineStack>
        </IndexTable.Cell>
        <IndexTable.Cell className="Polaris-IndexTable__TableCell--hidden-small">
          <InlineStack gap="100">
            {entry.isTranslated ? (
              <Badge tone={entry.isRegistered ? "success" : "critical"}>
                {entry.isRegistered ? "Registered" : "Not Registered"}
              </Badge>
            ) : (
              <Badge tone="info">
                N/A
              </Badge>
            )}
            {entry.isTranslated && !entry.isRegistered && entry.registrationAttempts > 0 && (
              <Badge tone="warning">
                {`${entry.registrationAttempts} attempts`}
              </Badge>
            )}
          </InlineStack>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <InlineStack gap="200" wrap={false}>
            {isEditing ? (
              <>
                <Button
                  size="micro"
                  variant="primary"
                  onClick={() => {
                    const formData = new FormData();
                    formData.append("action", "updateEntry");
                    formData.append("entryId", entry.id);
                    formData.append("translatedValue", editValue);

                    submit(formData, { method: "post" });
                    cancelEditing();
                  }}
                  loading={isSubmitting}
                >
                  Save
                </Button>
                <Button size="micro" onClick={cancelEditing}>
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <Button size="micro" onClick={() => startEditing(entry)}>
                  Edit
                </Button>
                <Button
                  size="micro"
                  tone={entry.shouldTranslate ? 'critical' : 'success'}
                  onClick={() => {
                    const formData = new FormData();
                    formData.append("action", "updateEntry");
                    formData.append("entryId", entry.id);
                    formData.append("shouldTranslate", (!entry.shouldTranslate).toString());

                    submit(formData, { method: "post" });
                  }}
                  loading={isSubmitting}
                >
                  {entry.shouldTranslate ? 'Disable' : 'Enable'}
                </Button>
              </>
            )}
          </InlineStack>
        </IndexTable.Cell>
      </IndexTable.Row>
    );
  });


  // Empty state component
  const emptyStateMarkup = (
    <EmptyState
      heading="No translation entries found"
      image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
      action={{
        content: 'Clear filters',
        onAction: () => {
          setSelectedLocale('');
          setSelectedResourceType('');
          setSelectedTranslationStatus('');
          setSelectedContentType('');
          setSearchValue('');
        },
      }}
    >
      <Text as="p">
        {appliedFilters.length > 0
          ? "Try adjusting your search or filter to find what you're looking for."
          : "Translation entries will appear here once you start managing your store's translations."}
      </Text>
      {appliedFilters.length === 0 && (
        <Text as="p" tone="subdued">
          Use the filters above to search for specific translations by locale, resource type, or translation status.
        </Text>
      )}
    </EmptyState>
  );

  // Bulk actions
  const promotedBulkActions = [
    {
      content: 'Mark as Translatable',
      onAction: () => {
        setBulkOperation('mark_translatable');
        handleBulkOperation();
      },
    },
    {
      content: 'Mark as Not Translatable',
      onAction: () => {
        setBulkOperation('mark_untranslatable');
        handleBulkOperation();
      },
    },
  ];

  const bulkActions = [
    {
      content: 'Reset to Default Status',
      onAction: () => {
        setBulkOperation('reset_to_default');
        handleBulkOperation();
      },
    },
    {
      content: 'Approve Translation',
      onAction: () => {
        setBulkOperation('approve_translation');
        handleBulkOperation();
      },
    },
    {
      content: 'Reset Translation',
      onAction: () => {
        setBulkOperation('reset_translation');
        handleBulkOperation();
      },
    },
    {
      content: 'Mark as Outdated',
      onAction: () => {
        setBulkOperation('mark_outdated');
        handleBulkOperation();
      },
    },
    {
      content: 'Mark as Current',
      onAction: () => {
        setBulkOperation('mark_current');
        handleBulkOperation();
      },
    },
  ];

  return (
    <Page
      fullWidth
      backAction={{ url: "/app/operations/translations" }}
      title="Manage Translations"
      subtitle={`${pagination.totalCount} translation entries${totalPages > 1 ? ` • Page ${currentPage} of ${totalPages}` : ''}`}
      secondaryActions={[
        {
          content: 'Refresh Data',
          onAction: () => {
            navigate(window.location.pathname + window.location.search);
          },
        },
        {
          content: 'Retry Failed Registrations',
          onAction: () => {
            const formData = new FormData();
            formData.append('action', 'retryRegistration');
            formData.append('forceAll', 'false');
            submit(formData, { method: 'POST' });
          },
          loading: isSubmitting && navigation.formData?.get('action') === 'retryRegistration',
        },
        {
          content: 'Force Register All',
          onAction: () => {
            const formData = new FormData();
            formData.append('action', 'retryRegistration');
            formData.append('forceAll', 'true');
            submit(formData, { method: 'POST' });
          },
          loading: isSubmitting && navigation.formData?.get('action') === 'retryRegistration',
        },
      ]}
    >
      <Layout>
        <Layout.Section>
          <Card>
            <Tabs
              tabs={tabs}
              selected={selectedTab}
              onSelect={(tabIndex) => {
                const tabId = ['all', 'needs_translation', 'translated', 'outdated'][tabIndex];
                const params = new URLSearchParams(searchParams);
                params.set('tab', tabId);
                params.delete('page'); // Reset to first page when changing tabs
                navigate(`?${params.toString()}`);
              }}
            />

            <IndexFilters
              queryValue={searchValue}
              queryPlaceholder="Search by key or value..."
              onQueryChange={setSearchValue}
              onQueryClear={() => setSearchValue('')}
              filters={indexFilters}
              appliedFilters={appliedFilters}
              onClearAll={() => {
                setSelectedLocale('');
                setSelectedResourceType('');
                setSelectedTranslationStatus('');
                setSelectedContentType('');
                setSearchValue('');
                // Keep the current tab but clear other filters
                const params = new URLSearchParams();
                if (filters.tab && filters.tab !== 'all') {
                  params.set('tab', filters.tab);
                }
                navigate(`?${params.toString()}`);
              }}
              mode={IndexFiltersMode.Filtering}
              setMode={() => { }}
              selected={0}
              tabs={[]}
              canCreateNewView={false}
            />

            {translationEntries.length === 0 ? (
              emptyStateMarkup
            ) : (
              <IndexTable
                resourceName={{
                  singular: 'translation entry',
                  plural: 'translation entries',
                }}
                itemCount={currentTabEntries.length}
                selectedItemsCount={allResourcesSelected ? 'All' : selectedResources.length}
                onSelectionChange={handleSelectionChange}
                headings={[
                  { title: 'Status' },
                  { title: 'Locale' },
                  { title: 'Resource Type' },
                  { title: 'Content Type' },
                  { title: 'Key' },
                  { title: 'Original Value' },
                  { title: 'Translated Value' },
                  { title: 'Translation Status' },
                  { title: 'Registration Status' },
                  { title: 'Actions' },
                ]}
                promotedBulkActions={promotedBulkActions}
                bulkActions={bulkActions}
                loading={isSubmitting}
              >
                {rowMarkup}
              </IndexTable>
            )}

            {totalPages > 1 && (
              <Box padding="400">
                <InlineStack align="center">
                  <Pagination
                    hasPrevious={currentPage > 1}
                    onPrevious={handlePreviousPage}
                    hasNext={currentPage < totalPages}
                    onNext={handleNextPage}
                    label={`Page ${currentPage} of ${totalPages} (${pagination.totalCount} total entries)`}
                  />
                </InlineStack>
              </Box>
            )}
          </Card>
        </Layout.Section>
      </Layout>

      {/* Bulk Operation Confirmation Modal */}
      <Modal
        open={showBulkModal}
        onClose={() => setShowBulkModal(false)}
        title="Confirm Bulk Operation"
        primaryAction={{
          content: "Confirm",
          onAction: () => {
            const formData = new FormData();
            formData.append("action", "bulkUpdate");
            formData.append("entryIds", selectedResources.join(','));
            formData.append("operation", bulkOperation);

            submit(formData, { method: "post" });
            setShowBulkModal(false);
          },
          loading: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setShowBulkModal(false),
          },
        ]}
      >
        <Modal.Section>
          <TextContainer>
            <Text as="p">
              Are you sure you want to apply the operation "{bulkOperationOptions.find(op => op.value === bulkOperation)?.label}"
              to {selectedResources.length} selected translation entries?
            </Text>
            <Text as="p" tone="subdued">
              This action cannot be undone.
            </Text>
          </TextContainer>
        </Modal.Section>
      </Modal>
    </Page>
  );
}
