import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useActionData, useNavigation, useSubmit, useNavigate, useSearchParams } from "@remix-run/react";
import {
  Page,
  Layout,
  LegacyCard,
  Text,
  Button,
  Badge,
  InlineStack,
  Box,
  Banner,
  BlockStack,
  Checkbox,
  Modal,
  TextContainer,
  ProgressBar,
} from "@shopify/polaris";
import { authenticate } from "~/shopify.server";
import translationService from "~/services/translation.server";
import adminOperationsService from "~/services/admin-operations.server";
import type { AdminOperation } from "@prisma/client";
import { GET_SHOP_LOCALES } from "~/graphql/admin/common";
import { GraphQL } from "~/utils.server";
import type { GetShopLocalesQuery } from "../types/codegen/admin/admin.generated";
import type { ActionProcessor } from "../utils/remix-extension.server";
import { createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { useState, useCallback, useEffect } from "react";
import { useActionToast } from "../hooks/useActionToast";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import {
  TRANSLATABLE_RESOURCE_TYPE_LABELS,
  COMMON_RESOURCE_TYPES,
  ADVANCED_RESOURCE_TYPES,
  PLANNED_RESOURCE_TYPES,
  SUPPORTED_RESOURCE_TYPES,
  UNSUPPORTED_RESOURCE_TYPES,
  isResourceTypeSupported,
  getResourceTypeHint
} from "../constants/translatable-resource-types";
import type { TranslatableResourceType } from "../types/codegen/admin/admin.types";
import { AdminOperationType } from "../types/Utils";

interface ShopLocale {
  locale: string;
  name: string;
  primary: boolean;
  published: boolean;
}

interface LoaderData {
  shopLocales: ShopLocale[];
  translationStats: {
    totalResources: number;
    totalEntries: number;
    translatedEntries: number;
    localeStats: Record<string, {
      totalEntries: number;
      translatedEntries: number;
      registeredEntries: number;
      progress: number;
      registrationProgress: number;
    }>;
  };
  runningOperations: {
    hasSyncOperations: boolean;
    hasTranslationOperations: boolean;
    syncOperations: AdminOperation[];
    translationOperations: AdminOperation[];
  };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);

  try {
    const response = await GraphQL.execute<GetShopLocalesQuery>(admin, GET_SHOP_LOCALES);
    const shopLocales = response?.shopLocales || [];
    const translationStats = await translationService.getTranslationStats(session.shop);

    // Check for running operations - include ALL translation operation types
    const syncOperations = await adminOperationsService.getRunningOperations(
      session.shop,
      [AdminOperationType.TRANSLATION_SYNC_RESOURCES]
    );
    const translationOperations = await adminOperationsService.getRunningOperations(
      session.shop,
      [
        AdminOperationType.TRANSLATION_CREATE_ENTRIES,
        AdminOperationType.TRANSLATION_RETRY_REGISTRATION,
        AdminOperationType.TRANSLATION_FORCE_REGISTER_ALL
      ]
    );

    const loaderData: LoaderData = {
      shopLocales,
      translationStats,
      runningOperations: {
        hasSyncOperations: syncOperations.length > 0,
        hasTranslationOperations: translationOperations.length > 0,
        syncOperations,
        translationOperations,
      },
    };

    return loaderData;
  } catch (error) {
    console.error('Error loading translation data:', error);
    return {
      shopLocales: [],
      translationStats: {
        totalResources: 0,
        totalEntries: 0,
        translatedEntries: 0,
        localeStats: {},
      },
      runningOperations: {
        hasSyncOperations: false,
        hasTranslationOperations: false,
        syncOperations: [],
        translationOperations: [],
      },
    };
  }
};

interface StartTranslationSyncInput {
  selectedLocale: string;
  selectedResourceTypes: string;
  markExistingAsOutdated?: string;
}

interface SyncAllLocalesInput {
  selectedResourceTypes: string;
  markExistingAsOutdated?: string;
}

interface TranslateAllLocalesInput {
  selectedResourceTypes: string;
  selectedLocales?: string;
}

interface GetResourceStatusInput {
  locale: string;
}

interface StartSelectiveTranslationInput {
  locale: string;
  resourceTypes: string;
}

interface RegisterLocalTranslationsInput {
  locale: string;
  resourceTypes?: string;
  forceAll?: boolean;
}

interface CancelOperationInput {
  operationId: string;
  reason?: string;
}

interface DeleteTranslationDataByLocaleInput {
  locale: string;
  resourceTypes?: string;
}

interface RegisterAllLocalesInput {
  forceAll?: boolean;
}

interface DeleteAllLocalesDataInput {
  selectedResourceTypes?: string;
}

const actionHandlers: ActionProcessor = {
  // 1. RESOURCE DISCOVERY
  getResourceTypesStatus: async ({ session, input }) => {
    const { locale, locales, requestId } = input as GetResourceStatusInput & { locales?: string; requestId?: string };

    // Handle both single locale and multiple locales
    const targetLocales = locales ? locales.split(',') : locale ? [locale] : [];

    if (targetLocales.length === 0) {
      return createErrorResponse("Locale or locales are required to get resource status.");
    }

    try {
      // If multiple locales, aggregate results
      if (targetLocales.length > 1) {
        const results = await Promise.all(
          targetLocales.map(loc =>
            translationService.getResourceTypeTranslationStatus(session.shop, loc)
          )
        );

        // Aggregate results across all locales
        const aggregatedStatus = new Map<string, {
          resourceType: string;
          totalResources: number;
          totalEntries: number;
          translatedEntries: number;
          untranslatedEntries: number;
          canTranslate: boolean;
        }>();

        results.forEach((resourceTypes) => {
          resourceTypes.forEach((rt) => {
            const existing = aggregatedStatus.get(rt.resourceType);
            if (existing) {
              // For bulk operations, track the maximum resources (not sum)
              existing.totalResources = Math.max(existing.totalResources, rt.totalResources);
              existing.totalEntries += rt.totalEntries;
              existing.translatedEntries += rt.translatedEntries;
              existing.untranslatedEntries += rt.untranslatedEntries;
              existing.canTranslate = existing.canTranslate || rt.canTranslate;
            } else {
              aggregatedStatus.set(rt.resourceType, {
                resourceType: rt.resourceType,
                totalResources: rt.totalResources,
                totalEntries: rt.totalEntries,
                translatedEntries: rt.translatedEntries,
                untranslatedEntries: rt.untranslatedEntries,
                canTranslate: rt.canTranslate,
              });
            }
          });
        });

        const statusArray = Array.from(aggregatedStatus.values()).map(status => ({
          ...status,
          progress: status.totalEntries > 0 ? Math.floor((status.translatedEntries / status.totalEntries) * 100) : 0
        }));

        return createSuccessResponse(
          { resourceTypes: statusArray, requestId },
          `Found ${statusArray.length} resource types across ${targetLocales.length} locales.`
        );
      } else {
        // Single locale
        const resourceTypes = await translationService.getResourceTypeTranslationStatus(session.shop, targetLocales[0]);

        return createSuccessResponse(
          { resourceTypes, requestId },
          `Found ${resourceTypes.length} translatable resource types for locale ${targetLocales[0]}.`
        );
      }
    } catch (error) {
      return createErrorResponse(
        `Failed to get resource status: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  // 2. CONTENT OPERATIONS (in workflow order)
  syncAllLocales: async ({ admin, session, input }) => {
    const { selectedResourceTypes, markExistingAsOutdated } = input as SyncAllLocalesInput;
    const resourceTypes = selectedResourceTypes ? selectedResourceTypes.split(',') as TranslatableResourceType[] : COMMON_RESOURCE_TYPES;
    const markAsOutdated = markExistingAsOutdated === 'true';

    try {
      // Check if there are any running sync operations
      const hasRunningSyncOperations = await adminOperationsService.hasRunningOperations(
        session.shop,
        [AdminOperationType.TRANSLATION_SYNC_RESOURCES]
      );

      if (hasRunningSyncOperations) {
        return createErrorResponse(
          "A translation sync operation is already running. Please wait for it to complete before starting a new one."
        );
      }

      // Start single bulk operation for syncing translatable resources for ALL locales
      const result = await translationService.syncAllResourceTypes(
        admin,
        session.shop,
        resourceTypes,
        markAsOutdated,
        undefined // undefined = sync all non-primary locales
      );

      return createSuccessResponse(
        {
          operationId: result.operationId,
          totalResourceTypes: result.totalResourceTypes,
          resourceTypes: resourceTypes
        },
        `Translation sync started successfully for ALL locales! Processing ${result.totalResourceTypes} resource types sequentially (${resourceTypes.join(', ')}). Check the Operations Status page to monitor progress.`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to start translation sync for all locales: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  translateAllLocales: async ({ admin, session, input }) => {
    const { selectedResourceTypes, selectedLocales } = input as TranslateAllLocalesInput;
    const resourceTypes = selectedResourceTypes ? selectedResourceTypes.split(',') as TranslatableResourceType[] : COMMON_RESOURCE_TYPES;
    const targetLocales = selectedLocales ? selectedLocales.split(',') : undefined;

    try {
      // Check if there are any running translation operations
      const hasRunningTranslationOperations = await adminOperationsService.hasRunningOperations(
        session.shop,
        [AdminOperationType.TRANSLATION_CREATE_ENTRIES]
      );

      if (hasRunningTranslationOperations) {
        return createErrorResponse(
          "A translation operation is already running. Please wait for it to complete before starting a new one."
        );
      }

      // Start translation for selected resource types across selected or all locales
      const result = await translationService.translateResourceTypes(
        admin,
        session.shop,
        resourceTypes,
        targetLocales, // pass selected locales or undefined for all
        undefined // Let service use dynamic batch sizing
      );

      const localeDescription = targetLocales ? `${targetLocales.length} selected locales` : 'ALL locales';
      return createSuccessResponse(
        { operationId: result.operationId },
        `Translation started for ${resourceTypes.length} selected resource types across ${localeDescription}! Check the Operations Status page to monitor progress.`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to start translation: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  syncResourceTypes: async ({ admin, session, input }) => {
    const { selectedLocale, selectedResourceTypes, markExistingAsOutdated } = input as StartTranslationSyncInput;
    const resourceTypes = selectedResourceTypes ? selectedResourceTypes.split(',') as TranslatableResourceType[] : COMMON_RESOURCE_TYPES;
    const markAsOutdated = markExistingAsOutdated === 'true';

    try {
      // Check if there are any running sync operations
      const hasRunningSyncOperations = await adminOperationsService.hasRunningOperations(
        session.shop,
        [AdminOperationType.TRANSLATION_SYNC_RESOURCES]
      );

      if (hasRunningSyncOperations) {
        return createErrorResponse(
          "A translation sync operation is already running. Please wait for it to complete before starting a new one."
        );
      }

      // Start single bulk operation for syncing translatable resources
      const result = await translationService.syncAllResourceTypes(
        admin,
        session.shop,
        resourceTypes,
        markAsOutdated,
        selectedLocale
      );

      return createSuccessResponse(
        {
          operationId: result.operationId,
          totalResourceTypes: result.totalResourceTypes,
          resourceTypes: resourceTypes
        },
        `Translation sync started successfully for ${selectedLocale}! Processing ${result.totalResourceTypes} resource types sequentially (${resourceTypes.join(', ')}). Check the Operations Status page to monitor progress.`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to start translation sync: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  translateResourceTypes: async ({ admin, session, input }) => {
    const { locale, resourceTypes } = input as StartSelectiveTranslationInput;
    const resourceTypeArray = resourceTypes ? resourceTypes.split(',') as TranslatableResourceType[] : [];

    if (!locale) {
      return createErrorResponse("Locale is required for translation.");
    }

    if (resourceTypeArray.length === 0) {
      return createErrorResponse("Please select at least one resource type to translate.");
    }

    try {
      // Check if there are any running translation operations
      const hasRunningTranslationOperations = await adminOperationsService.hasRunningOperations(
        session.shop,
        [AdminOperationType.TRANSLATION_CREATE_ENTRIES]
      );

      if (hasRunningTranslationOperations) {
        return createErrorResponse(
          "A translation operation is already running. Please wait for it to complete before starting a new one."
        );
      }

      const result = await translationService.translateResourceTypes(
        admin,
        session.shop,
        resourceTypeArray,
        locale, // targetLocale
        undefined // Let service use dynamic batch sizing
      );

      return createSuccessResponse(
        { operationId: result.operationId },
        `Translation started for ${resourceTypeArray.length} selected resource types in ${locale}! Check the Operations Status page to monitor progress.`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to start selective translation: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  registerTranslations: async ({ admin, session, input }) => {
    const { locale, forceAll } = input as RegisterLocalTranslationsInput;

    if (!locale) {
      return createErrorResponse("Locale is required for registration.");
    }

    try {
      // Check if there are any running retry registration operations
      const hasRunningRetryOperations = await adminOperationsService.hasRunningOperations(
        session.shop,
        [AdminOperationType.TRANSLATION_RETRY_REGISTRATION, AdminOperationType.TRANSLATION_FORCE_REGISTER_ALL]
      );

      if (hasRunningRetryOperations) {
        return createErrorResponse(
          "A retry registration operation is already running. Please wait for it to complete before starting a new one."
        );
      }

      // Create operation for retry registration
      const operation = await adminOperationsService.createOperation({
        shop: session.shop,
        type: forceAll ? AdminOperationType.TRANSLATION_FORCE_REGISTER_ALL : AdminOperationType.TRANSLATION_RETRY_REGISTRATION,
        name: forceAll ? `Force Register All for ${locale}` : `Retry Registration for ${locale}`,
        status: 'RUNNING'
      });

      // Start the retry registration process for the specific locale
      await translationService.retryFailedRegistrationsForLocale(
        admin,
        session.shop,
        locale,
        operation.id,
        { forceAll: forceAll || false }
      );

      return createSuccessResponse(
        { operationId: operation.id },
        forceAll
          ? `Force registration operation started successfully for ${locale}. This will register all translated content with Shopify. You can monitor the progress in the operations list.`
          : `Retry registration operation started successfully for ${locale}. This will retry failed registrations. You can monitor the progress in the operations list.`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to start local translation registration: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  // 2.5. BULK REGISTRATION OPERATIONS
  registerAllLocales: async ({ admin, session, input }) => {
    const { forceAll } = input as RegisterAllLocalesInput;

    try {
      // Check if there are any running retry registration operations
      const hasRunningRetryOperations = await adminOperationsService.hasRunningOperations(
        session.shop,
        [AdminOperationType.TRANSLATION_RETRY_REGISTRATION, AdminOperationType.TRANSLATION_FORCE_REGISTER_ALL]
      );

      if (hasRunningRetryOperations) {
        return createErrorResponse(
          "A retry registration operation is already running. Please wait for it to complete before starting a new one."
        );
      }

      // Create operation for bulk retry registration
      const operation = await adminOperationsService.createOperation({
        shop: session.shop,
        type: forceAll ? AdminOperationType.TRANSLATION_FORCE_REGISTER_ALL : AdminOperationType.TRANSLATION_RETRY_REGISTRATION,
        name: forceAll ? 'Force Register All Translations' : 'Retry Failed Registrations',
        status: 'RUNNING'
      });

      // Start the bulk retry registration process
      await translationService.retryFailedRegistrations(
        admin,
        session.shop,
        operation.id,
        { forceAll: forceAll || false }
      );

      return createSuccessResponse(
        { operationId: operation.id },
        forceAll
          ? 'Force registration operation started successfully for all locales. This will register all translated content with Shopify. You can monitor the progress in the operations list.'
          : 'Retry registration operation started successfully for all locales. This will retry failed registrations. You can monitor the progress in the operations list.'
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to start bulk registration: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  // 3. DATA MANAGEMENT
  deleteLanguageData: async ({ session, input }) => {
    const { locale, resourceTypes } = input as DeleteTranslationDataByLocaleInput;

    if (!locale) {
      return createErrorResponse("Locale is required for deletion.");
    }

    const selectedResourceTypes = resourceTypes ? resourceTypes.split(',') as TranslatableResourceType[] : [];

    try {
      const result = await translationService.deleteLanguageData(
        session.shop,
        locale,
        selectedResourceTypes.length > 0 ? selectedResourceTypes : undefined
      );

      return createSuccessResponse(
        {
          deletedResources: result.deletedResources,
          deletedEntries: result.deletedEntries,
          locale: locale,
          resourceTypes: selectedResourceTypes
        },
        `Successfully deleted ${result.deletedResources} resources and ${result.deletedEntries} translation entries for ${locale}${selectedResourceTypes.length > 0 ? ` (${selectedResourceTypes.length} resource types)` : ' (all resource types)'}.`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to delete translation data for ${locale}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  deleteAllLocalesData: async ({ admin, session, input }) => {
    const { selectedResourceTypes } = input as DeleteAllLocalesDataInput;
    const resourceTypes = selectedResourceTypes ? selectedResourceTypes.split(',') as TranslatableResourceType[] : [];

    try {
      // Get all non-primary locales
      const response = await GraphQL.execute<GetShopLocalesQuery>(admin, GET_SHOP_LOCALES);
      const shopLocales = response?.shopLocales || [];
      const nonPrimaryLocales = shopLocales.filter(locale => !locale.primary);

      if (nonPrimaryLocales.length === 0) {
        return createErrorResponse("No non-primary locales found to delete data for.");
      }

      let totalDeletedResources = 0;
      let totalDeletedEntries = 0;
      const deletedLocales: string[] = [];

      // Delete data for each non-primary locale
      for (const locale of nonPrimaryLocales) {
        try {
          const result = await translationService.deleteLanguageData(
            session.shop,
            locale.locale,
            resourceTypes.length > 0 ? resourceTypes : undefined
          );

          totalDeletedResources += result.deletedResources;
          totalDeletedEntries += result.deletedEntries;
          deletedLocales.push(locale.locale);
        } catch (error) {
          console.error(`Failed to delete data for locale ${locale.locale}:`, error);
          // Continue with other locales even if one fails
        }
      }

      if (deletedLocales.length === 0) {
        return createErrorResponse("Failed to delete translation data for any locale.");
      }

      return createSuccessResponse(
        {
          deletedResources: totalDeletedResources,
          deletedEntries: totalDeletedEntries,
          deletedLocales: deletedLocales,
          totalLocales: nonPrimaryLocales.length,
          resourceTypes: resourceTypes
        },
        `Successfully deleted ${totalDeletedResources} resources and ${totalDeletedEntries} translation entries across ${deletedLocales.length} locale(s)${resourceTypes.length > 0 ? ` for ${resourceTypes.length} resource type(s)` : ' for all resource types'}.`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to delete translation data for all locales: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  // 4. OPERATION MANAGEMENT
  cancelOperation: async ({ session: _session, input }) => {
    const { operationId, reason } = input as CancelOperationInput;

    if (!operationId) {
      return createErrorResponse("Operation ID is required for cancellation.");
    }

    try {
      const cancelledOperation = await adminOperationsService.cancelOperation(
        operationId,
        reason || "Cancelled by user"
      );

      return createSuccessResponse(
        { operationId: cancelledOperation.id },
        `Operation ${operationId} has been cancelled successfully. The process will stop at the next checkpoint.`
      );
    } catch (error) {
      return createErrorResponse(
        `Failed to cancel operation: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },
};

export const action = createAction(actionHandlers, {
  source: "translations-operations",
});

interface ResourceTypeSelectorProps {
  selectedResourceTypes: TranslatableResourceType[];
  onSelectionChange: (types: TranslatableResourceType[]) => void;
  showAdvanced: boolean;
  onToggleAdvanced: (show: boolean) => void;
  disabled?: boolean;
}

function ResourceTypeSelector({
  selectedResourceTypes,
  onSelectionChange,
  showAdvanced,
  onToggleAdvanced,
  disabled = false,
}: ResourceTypeSelectorProps) {
  const handleTypeToggle = useCallback((type: TranslatableResourceType) => {
    // Only allow toggling supported resource types
    if (!isResourceTypeSupported(type)) {
      return;
    }

    if (selectedResourceTypes.includes(type)) {
      onSelectionChange(selectedResourceTypes.filter(t => t !== type));
    } else {
      onSelectionChange([...selectedResourceTypes, type]);
    }
  }, [selectedResourceTypes, onSelectionChange]);

  const handleSelectAll = useCallback((types: TranslatableResourceType[]) => {
    // Only select supported types
    const supportedTypes = types.filter(type => isResourceTypeSupported(type));
    const newSelection = [...new Set([...selectedResourceTypes, ...supportedTypes])];
    onSelectionChange(newSelection);
  }, [selectedResourceTypes, onSelectionChange]);

  const handleDeselectAll = useCallback((types: TranslatableResourceType[]) => {
    // Only deselect supported types (unsupported ones shouldn't be selected anyway)
    const supportedTypes = types.filter(type => isResourceTypeSupported(type));
    onSelectionChange(selectedResourceTypes.filter(type => !supportedTypes.includes(type)));
  }, [selectedResourceTypes, onSelectionChange]);

  return (
    <BlockStack gap="300">
      <Text variant="headingSm" as="h3">
        Resource Types to Sync
      </Text>

      <Text as="p" tone="subdued">
        Choose which types of content to sync for translation. Only fully tested and supported resource types are available for selection. Additional types will be enabled as they are tested and verified.
      </Text>

      {/* Common Resource Types */}
      <Box>
        <InlineStack gap="200" align="space-between">
          <Text variant="bodyMd" as="h4">
            Common Content Types
          </Text>
          <InlineStack gap="100">
            <Button
              variant="plain"
              size="micro"
              disabled={disabled}
              onClick={() => handleSelectAll(COMMON_RESOURCE_TYPES)}
            >
              Select All
            </Button>
            <Button
              variant="plain"
              size="micro"
              disabled={disabled}
              onClick={() => handleDeselectAll(COMMON_RESOURCE_TYPES)}
            >
              Deselect All
            </Button>
          </InlineStack>
        </InlineStack>

        <Box paddingBlockStart="200">
          <InlineStack gap="200" wrap>
            {COMMON_RESOURCE_TYPES.map(type => {
              const isSupported = isResourceTypeSupported(type);
              const hint = getResourceTypeHint(type);
              const label = isSupported
                ? TRANSLATABLE_RESOURCE_TYPE_LABELS[type]
                : `${TRANSLATABLE_RESOURCE_TYPE_LABELS[type]} (${hint})`;

              return (
                <Checkbox
                  key={type}
                  label={label}
                  checked={selectedResourceTypes.includes(type)}
                  onChange={() => handleTypeToggle(type)}
                  disabled={disabled || !isSupported}
                />
              );
            })}
          </InlineStack>
        </Box>
      </Box>

      {/* Additional Resource Types */}
      <Box>
        <Button
          variant="plain"
          disclosure={showAdvanced ? "up" : "down"}
          onClick={() => onToggleAdvanced(!showAdvanced)}
          disabled={disabled}
        >
          Additional Types ({UNSUPPORTED_RESOURCE_TYPES.length.toString()} types)
        </Button>

        {showAdvanced && (
          <Box paddingBlockStart="200">
            <BlockStack gap="400">
              {/* Planned Types */}
              {PLANNED_RESOURCE_TYPES.length > 0 && (
                <Box>
                  <Text variant="bodyMd" as="h5" fontWeight="medium">
                    Planned Features
                  </Text>
                  <Box paddingBlockStart="100">
                    <InlineStack gap="200" wrap>
                      {PLANNED_RESOURCE_TYPES.map(type => {
                        const hint = getResourceTypeHint(type);
                        const label = `${TRANSLATABLE_RESOURCE_TYPE_LABELS[type]} (${hint})`;

                        return (
                          <Checkbox
                            key={type}
                            label={label}
                            checked={selectedResourceTypes.includes(type)}
                            onChange={() => handleTypeToggle(type)}
                            disabled={disabled || !isResourceTypeSupported(type)}
                          />
                        );
                      })}
                    </InlineStack>
                  </Box>
                </Box>
              )}

              {/* Advanced Types */}
              {ADVANCED_RESOURCE_TYPES.length > 0 && (
                <Box>
                  <Text variant="bodyMd" as="h5" fontWeight="medium">
                    Advanced & Technical Types
                  </Text>
                  <Box paddingBlockStart="100">
                    <InlineStack gap="200" wrap>
                      {ADVANCED_RESOURCE_TYPES.map(type => {
                        const hint = getResourceTypeHint(type);
                        const label = `${TRANSLATABLE_RESOURCE_TYPE_LABELS[type]} (${hint})`;

                        return (
                          <Checkbox
                            key={type}
                            label={label}
                            checked={selectedResourceTypes.includes(type)}
                            onChange={() => handleTypeToggle(type)}
                            disabled={disabled || !isResourceTypeSupported(type)}
                          />
                        );
                      })}
                    </InlineStack>
                  </Box>
                </Box>
              )}
            </BlockStack>
          </Box>
        )}
      </Box>

      <Box paddingBlockStart="200">
        <Banner tone="info">
          <Text as="p">
            <strong>Selected:</strong> {selectedResourceTypes.length} supported resource types will be synced.
            {selectedResourceTypes.length === 0 && " Please select at least one supported resource type."}
            <br />
            <strong>Currently supported:</strong> {SUPPORTED_RESOURCE_TYPES.length} resource types including Products, Collections, Pages, Articles, Blogs, and more.
            <br />
            <strong>Additional types:</strong> {PLANNED_RESOURCE_TYPES.length} planned features and {ADVANCED_RESOURCE_TYPES.length} advanced types requiring custom configuration.
          </Text>
        </Banner>
      </Box>
    </BlockStack>
  );
}

export default function TranslationsOperations() {
  const { shopLocales, translationStats, runningOperations } = useLoaderData<LoaderData>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const submit = useSubmit();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // New language-first state management
  const [selectedLanguage, setSelectedLanguage] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [markExistingAsOutdated, setMarkExistingAsOutdated] = useState(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [showSyncAllModal, setShowSyncAllModal] = useState(false);
  const [syncAllResourceTypes, setSyncAllResourceTypes] = useState<TranslatableResourceType[]>([]);
  const [syncAllMarkAsOutdated, setSyncAllMarkAsOutdated] = useState(false);
  const [showTranslateAllModal, setShowTranslateAllModal] = useState(false);
  const [translateAllResourceTypes, setTranslateAllResourceTypes] = useState<TranslatableResourceType[]>([]);
  const [translateAllSelectedLocales, setTranslateAllSelectedLocales] = useState<string[]>([]);
  const [translateAllResourceStatus, setTranslateAllResourceStatus] = useState<Array<{
    resourceType: string;
    totalResources: number;
    totalEntries: number;
    translatedEntries: number;
    untranslatedEntries: number;
    progress: number;
    canTranslate: boolean;
  }>>([]);
  const [loadingTranslateAllResourceTypes, setLoadingTranslateAllResourceTypes] = useState(false);
  const [showRegisterAllModal, setShowRegisterAllModal] = useState(false);
  const [registerAllForceAll, setRegisterAllForceAll] = useState(false);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deleteAllResourceTypes, setDeleteAllResourceTypes] = useState<TranslatableResourceType[]>([]);
  const [deleteAllShowAdvanced, setDeleteAllShowAdvanced] = useState(false);
  const [resourceTypeStatus, setResourceTypeStatus] = useState<Array<{
    resourceType: string;
    totalResources: number;
    totalEntries: number;
    translatedEntries: number;
    untranslatedEntries: number;
    progress: number;
    canTranslate: boolean;
  }>>([]);
  const [selectedResourceTypes, setSelectedResourceTypes] = useState<TranslatableResourceType[]>([]);
  const [loadingResourceTypes, setLoadingResourceTypes] = useState(false);

  // Individual action modals
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [showTranslateModal, setShowTranslateModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerForceAll, setRegisterForceAll] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [currentActionLocale, setCurrentActionLocale] = useState<string>('');

  // Track if we're waiting for bulk translate resource status
  const [isFetchingBulkTranslateStatus, setIsFetchingBulkTranslateStatus] = useState(false);
  // Track the request ID to prevent stale responses
  const [bulkTranslateRequestId, setBulkTranslateRequestId] = useState<string>('');

  const isLoading = navigation.state === "loading";
  const isSubmitting = navigation.state === "submitting";

  // Use action toast for success/error messages
  useActionToast(actionData);

  // App Bridge loading with proper timing and cleanup
  useAppBridgeLoading(isLoading);

  // Reset loading state when action completes
  useEffect(() => {
    if (actionData && !isSubmitting) {
      setLoadingAction(null);

      // Handle resource status response
      if (actionData.success && actionData.data?.resourceTypes) {
        // Check if this response matches our current bulk translate request
        const responseRequestId = actionData.data?.requestId;

        // If we have a requestId in the response, check if it matches the current bulk request
        if (responseRequestId && responseRequestId === bulkTranslateRequestId && showTranslateAllModal) {
          // This is the response for the current bulk translate modal request
          setTranslateAllResourceStatus(actionData.data.resourceTypes);
          setLoadingTranslateAllResourceTypes(false);
          setIsFetchingBulkTranslateStatus(false);
        } else if (!responseRequestId && !isFetchingBulkTranslateStatus) {
          // Single locale modal response (no requestId means it's not from bulk modal)
          setResourceTypeStatus(actionData.data.resourceTypes);
          setLoadingResourceTypes(false);
        }
        // Ignore responses that don't match current request (stale responses)
      } else if (actionData.action === 'getResourceTypesStatus') {
        // Handle error cases - only reset if it's for the current request
        const responseRequestId = actionData.data?.requestId;
        if (responseRequestId === bulkTranslateRequestId || !responseRequestId) {
          setLoadingResourceTypes(false);
          setLoadingTranslateAllResourceTypes(false);
          setIsFetchingBulkTranslateStatus(false);
        }
      }
    }
  }, [actionData, isSubmitting, isFetchingBulkTranslateStatus, showTranslateAllModal, bulkTranslateRequestId]);

  const primaryLocale = shopLocales.find(locale => locale.primary);
  const translatableLocales = shopLocales.filter(locale => !locale.primary);

  // New language-first handlers
  const handleLanguageSelect = useCallback((locale: string) => {
    setSelectedLanguage(locale);
  }, []);

  const handleLanguageAction = useCallback(async (action: 'sync' | 'translate' | 'register' | 'delete', locale: string) => {
    setCurrentActionLocale(locale);
    setLoadingAction(`${action}-${locale}`);

    if (action === 'sync') {
      // For sync, show dedicated sync modal
      setSelectedResourceTypes(SUPPORTED_RESOURCE_TYPES);
      setLoadingResourceTypes(true);
      setShowSyncModal(true);

      // Fetch current resource status
      const formData = new FormData();
      formData.append('action', 'getResourceTypesStatus');
      formData.append('locale', locale);

      try {
        submit(formData, { method: 'POST' });
      } catch (error) {
        setLoadingResourceTypes(false);
        setLoadingAction(null);
      }
    } else if (action === 'translate') {
      // For translate, show dedicated translate modal
      setSelectedResourceTypes([]);
      setLoadingResourceTypes(true);
      setShowTranslateModal(true);

      // Fetch resource type status for translation
      const formData = new FormData();
      formData.append('action', 'getResourceTypesStatus');
      formData.append('locale', locale);

      try {
        submit(formData, { method: 'POST' });
      } catch (error) {
        setLoadingResourceTypes(false);
        setLoadingAction(null);
      }
    } else if (action === 'register') {
      // For register, show confirmation modal
      setShowRegisterModal(true);
    } else if (action === 'delete') {
      // For delete, show confirmation modal with resource types
      setSelectedResourceTypes([]);
      setLoadingResourceTypes(true);
      setShowDeleteModal(true);

      // Fetch current resource status to show what will be deleted
      const formData = new FormData();
      formData.append('action', 'getResourceTypesStatus');
      formData.append('locale', locale);

      try {
        submit(formData, { method: 'POST' });
      } catch (error) {
        setLoadingResourceTypes(false);
        setLoadingAction(null);
      }
    }
  }, [submit]);


  // Individual modal close handlers
  const handleCloseSyncModal = useCallback(() => {
    setShowSyncModal(false);
    setResourceTypeStatus([]);
    setSelectedResourceTypes([]);
    setLoadingResourceTypes(false);
    setCurrentActionLocale('');
    setLoadingAction(null);
  }, []);

  const handleCloseTranslateModal = useCallback(() => {
    setShowTranslateModal(false);
    setResourceTypeStatus([]);
    setSelectedResourceTypes([]);
    setLoadingResourceTypes(false);
    setCurrentActionLocale('');
    setLoadingAction(null);
  }, []);

  const handleCloseRegisterModal = useCallback(() => {
    setShowRegisterModal(false);
    setRegisterForceAll(false);
    setCurrentActionLocale('');
    setLoadingAction(null);
  }, []);

  const handleCloseDeleteModal = useCallback(() => {
    setShowDeleteModal(false);
    setResourceTypeStatus([]);
    setSelectedResourceTypes([]);
    setLoadingResourceTypes(false);
    setCurrentActionLocale('');
    setLoadingAction(null);
  }, []);

  const handleResourceTypeToggle = useCallback((resourceType: TranslatableResourceType) => {
    setSelectedResourceTypes(prev =>
      prev.includes(resourceType)
        ? prev.filter(type => type !== resourceType)
        : [...prev, resourceType]
    );
  }, []);


  // Individual modal handlers
  const _handleSelectAllSync = useCallback(() => {
    setSelectedResourceTypes(SUPPORTED_RESOURCE_TYPES);
  }, []);

  const handleSelectAllTranslate = useCallback(() => {
    const translatableTypes = resourceTypeStatus.filter(r => r.canTranslate).map(r => r.resourceType as TranslatableResourceType);
    setSelectedResourceTypes(translatableTypes);
  }, [resourceTypeStatus]);

  const handleSelectAllDelete = useCallback(() => {
    const allAvailableTypes = resourceTypeStatus.map(r => r.resourceType as TranslatableResourceType);
    setSelectedResourceTypes(allAvailableTypes);
  }, [resourceTypeStatus]);

  const handleDeselectAllResourceTypes = useCallback(() => {
    setSelectedResourceTypes([]);
  }, []);


  // Individual modal confirmation handlers
  const handleConfirmSync = useCallback(() => {
    if (currentActionLocale && selectedResourceTypes.length > 0) {
      const formData = new FormData();
      formData.append('action', 'syncResourceTypes');
      formData.append('selectedLocale', currentActionLocale);
      formData.append('selectedResourceTypes', selectedResourceTypes.join(','));
      formData.append('markExistingAsOutdated', markExistingAsOutdated.toString());

      submit(formData, { method: 'POST' });
      setShowSyncModal(false);
    }
  }, [selectedResourceTypes, currentActionLocale, markExistingAsOutdated, submit]);

  const handleConfirmTranslate = useCallback(() => {
    if (currentActionLocale && selectedResourceTypes.length > 0) {
      const formData = new FormData();
      formData.append('action', 'translateResourceTypes');
      formData.append('locale', currentActionLocale);
      formData.append('resourceTypes', selectedResourceTypes.join(','));

      submit(formData, { method: 'POST' });
      setShowTranslateModal(false);
    }
  }, [selectedResourceTypes, currentActionLocale, submit]);

  const handleConfirmRegister = useCallback(() => {
    if (currentActionLocale) {
      const formData = new FormData();
      formData.append('action', 'registerTranslations');
      formData.append('locale', currentActionLocale);
      formData.append('forceAll', registerForceAll.toString());

      submit(formData, { method: 'POST' });
      setShowRegisterModal(false);
    }
  }, [currentActionLocale, registerForceAll, submit]);

  const handleConfirmDelete = useCallback(() => {
    if (currentActionLocale) {
      const formData = new FormData();
      formData.append('action', 'deleteLanguageData');
      formData.append('locale', currentActionLocale);
      if (selectedResourceTypes.length > 0) {
        formData.append('resourceTypes', selectedResourceTypes.join(','));
      }

      submit(formData, { method: 'POST' });
      setShowDeleteModal(false);
    }
  }, [selectedResourceTypes, currentActionLocale, submit]);




  const handleOpenSyncAllModal = useCallback(() => {
    setSyncAllResourceTypes(SUPPORTED_RESOURCE_TYPES);
    setSyncAllMarkAsOutdated(false);
    setShowSyncAllModal(true);
  }, []);

  const handleCloseSyncAllModal = useCallback(() => {
    setShowSyncAllModal(false);
    setSyncAllResourceTypes([]);
    setSyncAllMarkAsOutdated(false);
  }, []);

  const handleConfirmSyncAll = useCallback(() => {
    if (syncAllResourceTypes.length > 0) {
      submit(
        {
          action: 'syncAllLocales',
          selectedResourceTypes: syncAllResourceTypes.join(','),
          markExistingAsOutdated: syncAllMarkAsOutdated.toString()
        },
        { method: 'post' }
      );
      setShowSyncAllModal(false);
    }
  }, [syncAllResourceTypes, syncAllMarkAsOutdated, submit]);

  const handleOpenTranslateAllModal = useCallback(() => {
    setTranslateAllResourceTypes([]);
    setTranslateAllResourceStatus([]);
    const allLocales = translatableLocales.map(l => l.locale);
    setTranslateAllSelectedLocales(allLocales);
    setShowTranslateAllModal(true);
  }, [translatableLocales]);

  const handleCloseTranslateAllModal = useCallback(() => {
    setShowTranslateAllModal(false);
    setTranslateAllResourceTypes([]);
    setTranslateAllSelectedLocales([]);
    setTranslateAllResourceStatus([]);
    setLoadingTranslateAllResourceTypes(false);
    setIsFetchingBulkTranslateStatus(false);
    setBulkTranslateRequestId('');
  }, []);

  const handleConfirmTranslateAll = useCallback(() => {
    if (translateAllResourceTypes.length > 0 && translateAllSelectedLocales.length > 0) {
      submit(
        {
          action: 'translateAllLocales',
          selectedResourceTypes: translateAllResourceTypes.join(','),
          selectedLocales: translateAllSelectedLocales.join(',')
        },
        { method: 'post' }
      );
      setShowTranslateAllModal(false);
    }
  }, [translateAllResourceTypes, translateAllSelectedLocales, submit]);

  const handleOpenRegisterAllModal = useCallback(() => {
    setRegisterAllForceAll(false);
    setShowRegisterAllModal(true);
  }, []);

  const handleCloseRegisterAllModal = useCallback(() => {
    setShowRegisterAllModal(false);
    setRegisterAllForceAll(false);
  }, []);

  const handleConfirmRegisterAll = useCallback(() => {
    submit(
      {
        action: 'registerAllLocales',
        forceAll: registerAllForceAll.toString()
      },
      { method: 'post' }
    );
    setShowRegisterAllModal(false);
  }, [registerAllForceAll, submit]);

  const handleOpenDeleteAllModal = useCallback(() => {
    setDeleteAllResourceTypes([]);
    setDeleteAllShowAdvanced(false);
    setShowDeleteAllModal(true);
  }, []);

  const handleCloseDeleteAllModal = useCallback(() => {
    setShowDeleteAllModal(false);
    setDeleteAllResourceTypes([]);
    setDeleteAllShowAdvanced(false);
  }, []);

  const handleConfirmDeleteAll = useCallback(() => {
    submit(
      {
        action: 'deleteAllLocalesData',
        selectedResourceTypes: deleteAllResourceTypes.length > 0 ? deleteAllResourceTypes.join(',') : ''
      },
      { method: 'post' }
    );
    setShowDeleteAllModal(false);
  }, [deleteAllResourceTypes, submit]);

  // Helper functions for bulk translate modal resource type selection
  const handleSelectAllTranslatable = useCallback(() => {
    const translatable = translateAllResourceStatus
      .filter(r => r.canTranslate)
      .map(r => r.resourceType as TranslatableResourceType);
    setTranslateAllResourceTypes(translatable);
  }, [translateAllResourceStatus]);

  const handleToggleResourceType = useCallback((resourceType: string) => {
    const rt = resourceType as TranslatableResourceType;
    if (translateAllResourceTypes.includes(rt)) {
      setTranslateAllResourceTypes(translateAllResourceTypes.filter(t => t !== rt));
    } else {
      setTranslateAllResourceTypes([...translateAllResourceTypes, rt]);
    }
  }, [translateAllResourceTypes]);

  // Fetch resource type status for bulk translate modal when locales change
  useEffect(() => {
    if (showTranslateAllModal && translateAllSelectedLocales.length > 0) {
      // Generate a unique request ID for this fetch
      const requestId = `bulk-translate-${Date.now()}-${Math.random()}`;
      setBulkTranslateRequestId(requestId);

      setLoadingTranslateAllResourceTypes(true);
      setTranslateAllResourceStatus([]);
      setIsFetchingBulkTranslateStatus(true);

      // Submit single request with all locales and include request ID
      submit(
        {
          action: 'getResourceTypesStatus',
          locales: translateAllSelectedLocales.join(','),
          requestId: requestId
        },
        { method: 'post' }
      );
    } else if (showTranslateAllModal && translateAllSelectedLocales.length === 0) {
      // Reset status when no locales are selected
      setTranslateAllResourceStatus([]);
      setLoadingTranslateAllResourceTypes(false);
      setIsFetchingBulkTranslateStatus(false);
      setBulkTranslateRequestId('');
    } else if (!showTranslateAllModal) {
      // Reset status when modal closes
      setTranslateAllResourceStatus([]);
      setLoadingTranslateAllResourceTypes(false);
      setIsFetchingBulkTranslateStatus(false);
      setBulkTranslateRequestId('');
    }
  }, [showTranslateAllModal, translateAllSelectedLocales, submit]);

  const handleRefresh = useCallback(() => {
    // Preserve all current URL parameters when refreshing
    const currentParams = new URLSearchParams(searchParams);
    navigate(`?${currentParams.toString()}`, { replace: true });
  }, [navigate, searchParams]);


  // Get stats for selected language
  const _selectedLanguageStats = selectedLanguage ? translationStats.localeStats[selectedLanguage] : null;
  const _selectedLocaleInfo = translatableLocales.find(l => l.locale === selectedLanguage);

  return (
    <Page
      fullWidth
      backAction={{ url: "/app/operations" }}
      title="Translation Operations"
      secondaryActions={[
        {
          content: "Refresh Data",
          onAction: handleRefresh,
          disabled: isSubmitting,
        },
      ]}
      primaryAction={{
        content: "Manage Translations",
        url: "/app/operations/translations/manage",
      }}
      actionGroups={[
        {
          title: "Operations",
          actions: [
            {
              content: "View Operations Status",
              url: `/app/operations/status?type=TRANSLATION_SYNC_RESOURCES,TRANSLATION_CREATE_ENTRIES,TRANSLATION_RETRY_REGISTRATION,TRANSLATION_FORCE_REGISTER_ALL&returnTo=${encodeURIComponent('/app/operations/translations')}`,
            },
          ],
        },
        {
          title: "Bulk Operations",
          actions: [
            {
              content: "Bulk Sync Content",
              onAction: handleOpenSyncAllModal,
              disabled: isSubmitting || runningOperations.hasSyncOperations || runningOperations.hasTranslationOperations,
            },
            {
              content: "Bulk Translate Content",
              onAction: handleOpenTranslateAllModal,
              disabled: isSubmitting || runningOperations.hasSyncOperations || runningOperations.hasTranslationOperations,
            },
            {
              content: "Bulk Register Translations",
              onAction: handleOpenRegisterAllModal,
              disabled: isSubmitting || runningOperations.hasSyncOperations || runningOperations.hasTranslationOperations,
            },
            {
              content: "Bulk Delete Translation Data",
              onAction: handleOpenDeleteAllModal,
              disabled: isSubmitting || runningOperations.hasSyncOperations || runningOperations.hasTranslationOperations,
              destructive: true,
            },
          ],
        },
      ]}
      subtitle="Language-first translation workflow - select a language and manage its translations"
    >
      <Layout>
        {/* Primary Locale Info - Moved to the top as the first element */}
        {primaryLocale && (
          <Layout.Section>
            <LegacyCard>
              <Box padding="400">
                <Banner tone="info" title="Primary Locale">
                  <Text as="p">
                    Your primary locale is <strong>{primaryLocale.name} ({primaryLocale.locale})</strong>.
                    All translations will be based on content in this language.
                  </Text>
                </Banner>
              </Box>
            </LegacyCard>
          </Layout.Section>
        )}

        {/* Running Operations */}
        {(runningOperations.hasSyncOperations || runningOperations.hasTranslationOperations) && (
          <Layout.Section>
            <LegacyCard>
              <Box padding="400">
                <Banner tone="warning" title="Operations in Progress">
                  <BlockStack gap="200">
                    {runningOperations.hasSyncOperations && (
                      <Text as="p">
                        <strong>Sync Operation Running:</strong> {runningOperations.syncOperations.length} sync operation(s) in progress.
                        New sync operations are disabled until completion.
                      </Text>
                    )}
                    {runningOperations.hasTranslationOperations && (
                      <Text as="p">
                        <strong>Translation Operation Running:</strong> {runningOperations.translationOperations.length} translation operation(s) in progress.
                        New translation operations are disabled until completion.
                      </Text>
                    )}
                    <Text as="p" tone="subdued">
                      Check the <strong>Operations Status</strong> page to monitor progress and view details.
                    </Text>
                  </BlockStack>
                </Banner>
              </Box>
            </LegacyCard>
          </Layout.Section>
        )}

        {/* Language Selection */}
        <Layout.Section>
          <LegacyCard title="Select Target Language">
            <Box padding="400">
              <BlockStack gap="400">
                <Text as="p" tone="subdued">
                  Choose a language to manage its translations. Each language shows its current progress and status to help you decide which one to work on.
                </Text>

                {/* Language Cards Grid */}
                <Box>
                  <InlineStack gap="300" wrap>
                    {translatableLocales.map((locale) => {
                      const localeStats = translationStats.localeStats[locale.locale];
                      const isSelected = selectedLanguage === locale.locale;
                      const progress = localeStats?.progress || 0;
                      const hasContent = (localeStats?.totalEntries || 0) > 0;
                      const isComplete = progress === 100;
                      const needsTranslation = hasContent && progress < 100;
                      const needsSync = !hasContent;

                      return (
                        <div
                          key={locale.locale}
                          onClick={() => handleLanguageSelect(locale.locale)}
                          style={{
                            minWidth: '280px',
                            flex: '1 1 280px',
                            transition: 'all 0.2s ease',
                            cursor: 'pointer',
                            padding: '12px',
                            backgroundColor: isSelected ? '#f0f9ff' : '#ffffff',
                            borderRadius: '8px',
                            border: '1px solid #d1d5db',
                            borderColor: isSelected ? '#3b82f6' : '#d1d5db'
                          }}
                        >
                          <BlockStack gap="200">
                            {/* Language Header */}
                            <InlineStack gap="200" align="space-between">
                              <BlockStack gap="100">
                                <Text as="p" variant="bodyMd" fontWeight="semibold">
                                  {locale.name} <span style={{ fontWeight: 'normal', color: '#6b7280' }}>({locale.locale})</span>
                                </Text>
                              </BlockStack>
                              <InlineStack gap="100" align="center">
                                {isSelected && (
                                  <Badge tone="info">Selected</Badge>
                                )}
                                <Badge tone={locale.published ? "success" : "warning"}>
                                  {locale.published ? "Published" : "Unpublished"}
                                </Badge>
                              </InlineStack>
                            </InlineStack>

                            {/* Progress Section */}
                            <BlockStack gap="300">
                              {/* Translation Progress */}
                              <BlockStack gap="200">
                                <InlineStack gap="200" align="space-between">
                                  <Text as="p" variant="bodySm" fontWeight="medium">
                                    Translation Progress
                                  </Text>
                                  <Text as="p" variant="bodySm" tone="subdued">
                                    {progress}%
                                  </Text>
                                </InlineStack>

                                {/* Translation Progress Bar */}
                                <ProgressBar
                                  progress={progress}
                                  size="small"
                                  tone={isComplete ? "success" : "primary"}
                                />

                                {/* Translation Stats */}
                                <InlineStack gap="300" wrap>
                                  <Text as="p" variant="bodySm" tone="subdued">
                                    {localeStats?.translatedEntries || 0} of {localeStats?.totalEntries || 0} translated
                                  </Text>
                                  {needsTranslation && (
                                    <Text as="p" variant="bodySm" tone="critical">
                                      {(localeStats?.totalEntries || 0) - (localeStats?.translatedEntries || 0)} remaining
                                    </Text>
                                  )}
                                </InlineStack>
                              </BlockStack>

                              {/* Registration Progress */}
                              {hasContent && (
                                <BlockStack gap="200">
                                  <InlineStack gap="200" align="space-between">
                                    <Text as="p" variant="bodySm" fontWeight="medium">
                                      Registration Progress
                                    </Text>
                                    <Text as="p" variant="bodySm" tone="subdued">
                                      {localeStats?.registrationProgress || 0}%
                                    </Text>
                                  </InlineStack>

                                  {/* Registration Progress Bar */}
                                  <ProgressBar
                                    progress={localeStats?.registrationProgress || 0}
                                    size="small"
                                    tone={localeStats?.registrationProgress === 100 ? "success" : "highlight"}
                                  />

                                  {/* Registration Stats */}
                                  <InlineStack gap="300" wrap>
                                    <Text as="p" variant="bodySm" tone="subdued">
                                      {localeStats?.registeredEntries || 0} of {localeStats?.totalEntries || 0} registered
                                    </Text>
                                    {(localeStats?.registeredEntries || 0) < (localeStats?.totalEntries || 0) && (
                                      <Text as="p" variant="bodySm" tone="subdued">
                                        {(localeStats?.totalEntries || 0) - (localeStats?.registeredEntries || 0)} unregistered
                                      </Text>
                                    )}
                                  </InlineStack>
                                </BlockStack>
                              )}

                              {/* Sync State */}
                              {needsSync && (
                                <Text as="p" variant="bodySm" tone="subdued">
                                  No content synced yet
                                </Text>
                              )}
                            </BlockStack>

                            {/* Action Status */}
                            <Box>
                              {needsSync && (
                                <Badge tone="info">
                                  Ready to sync content
                                </Badge>
                              )}
                              {needsTranslation && (
                                <Badge tone="attention">
                                  Ready to translate
                                </Badge>
                              )}
                              {isComplete && (
                                <Badge tone="success">
                                  Translation complete
                                </Badge>
                              )}
                            </Box>

                            {/* Quick Actions Preview */}
                            {isSelected && (
                              <Box paddingBlockStart="300">
                                <InlineStack gap="200" wrap>
                                  <Button
                                    size="micro"
                                    variant="primary"
                                    onClick={() => handleLanguageAction('sync', locale.locale)}
                                    disabled={runningOperations.hasSyncOperations || runningOperations.hasTranslationOperations}
                                    loading={loadingAction === `sync-${locale.locale}`}
                                  >
                                    Sync Content
                                  </Button>
                                  <Button
                                    size="micro"
                                    variant="primary"
                                    tone="success"
                                    onClick={() => handleLanguageAction('translate', locale.locale)}
                                    disabled={!hasContent || isComplete || runningOperations.hasSyncOperations || runningOperations.hasTranslationOperations}
                                    loading={loadingAction === `translate-${locale.locale}`}
                                  >
                                    Translate
                                  </Button>
                                  <Button
                                    size="micro"
                                    variant="secondary"
                                    onClick={() => handleLanguageAction('register', locale.locale)}
                                    disabled={!hasContent || runningOperations.hasSyncOperations || runningOperations.hasTranslationOperations}
                                    loading={loadingAction === `register-${locale.locale}`}
                                  >
                                    Register
                                  </Button>
                                  <Button
                                    size="micro"
                                    variant="primary"
                                    tone="critical"
                                    onClick={() => handleLanguageAction('delete', locale.locale)}
                                    disabled={!hasContent || runningOperations.hasSyncOperations || runningOperations.hasTranslationOperations}
                                    loading={loadingAction === `delete-${locale.locale}`}
                                  >
                                    Delete Data
                                  </Button>
                                </InlineStack>
                              </Box>
                            )}
                          </BlockStack>
                        </div>
                      );
                    })}
                  </InlineStack>
                </Box>


                {/* Empty State */}
                {translatableLocales.length === 0 && (
                  <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                    <BlockStack gap="200" align="center">
                      <Text as="p" variant="bodyMd" fontWeight="medium">
                        No translatable languages found
                      </Text>
                      <Text as="p" variant="bodySm" tone="subdued" alignment="center">
                        Make sure you have additional languages configured in your Shopify admin.
                      </Text>
                    </BlockStack>
                  </Box>
                )}
              </BlockStack>
            </Box>
          </LegacyCard>
        </Layout.Section>

        {/* Help Section */}
        {!selectedLanguage && (
          <Layout.Section>
            <LegacyCard title="How it Works">
              <Box padding="400">
                <BlockStack gap="300">
                  <Text variant="headingMd" as="h3">
                    Language-First Translation Workflow
                  </Text>
                  <Text as="p">
                    This new workflow is organized around languages. For each target language, you can:
                  </Text>
                  <BlockStack gap="200">
                    <Text as="p">
                      <strong>1. Sync Content:</strong> Import translatable content from your shop (products, collections, etc.)
                    </Text>
                    <Text as="p">
                      <strong>2. Translate Entries:</strong> Use AI to translate content from {primaryLocale?.name} to your target language
                    </Text>
                    <Text as="p">
                      <strong>Additional Actions:</strong>
                    </Text>
                    <Box paddingInlineStart="400">
                      <BlockStack gap="100">
                        <Text as="p" tone="subdued">
                          • <strong>Register Translations:</strong> Publish completed translations to make them live in your store
                        </Text>
                        <Text as="p" tone="subdued">
                          • <strong>Delete Translation Data:</strong> Remove translation data for a specific language
                        </Text>
                      </BlockStack>
                    </Box>
                  </BlockStack>
                  <Banner tone="info">
                    <Text as="p">
                      Select a language above to get started with managing its translations.
                    </Text>
                  </Banner>
                </BlockStack>
              </Box>
            </LegacyCard>
          </Layout.Section>
        )}
      </Layout>

      {/* Sync All Locales Modal */}
      <Modal
        open={showSyncAllModal}
        onClose={handleCloseSyncAllModal}
        title="Bulk Sync Content"
        primaryAction={{
          content: `Sync ${syncAllResourceTypes.length} Resource Type${syncAllResourceTypes.length !== 1 ? 's' : ''}`,
          onAction: handleConfirmSyncAll,
          disabled: syncAllResourceTypes.length === 0 || isSubmitting,
          loading: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCloseSyncAllModal,
          },
        ]}
        sectioned
      >
        <TextContainer>
          <Text as="p">
            This will sync content for ALL non-primary locales ({translatableLocales.length} languages) at once.
            Select which resource types you want to import from your shop.
          </Text>

          <Box paddingBlockStart="400">
            <Text variant="headingMd" as="h3">
              Target Locales
            </Text>
            <Text as="p" tone="subdued">
              {translatableLocales.map(locale => `${locale.name} (${locale.locale})`).join(', ')}
            </Text>
          </Box>

          <Box paddingBlockStart="400">
            <ResourceTypeSelector
              selectedResourceTypes={syncAllResourceTypes}
              onSelectionChange={setSyncAllResourceTypes}
              showAdvanced={showAdvanced}
              onToggleAdvanced={setShowAdvanced}
              disabled={isSubmitting}
            />
          </Box>

          <Box paddingBlockStart="400">
            <Checkbox
              label="Mark existing translations as outdated"
              checked={syncAllMarkAsOutdated}
              onChange={setSyncAllMarkAsOutdated}
              disabled={isSubmitting}
              helpText="Enable this option to mark all existing translations as outdated and requiring retranslation for ALL locales."
            />
          </Box>

          {syncAllResourceTypes.length > 0 && (
            <Box paddingBlockStart="400">
              <Banner tone="info">
                <Text as="p">
                  <strong>{syncAllResourceTypes.length}</strong> resource type{syncAllResourceTypes.length !== 1 ? 's' : ''} will be synced for <strong>{translatableLocales.length} locales</strong>.
                  This will create translation entries for all selected resource types across all languages.
                </Text>
              </Banner>
            </Box>
          )}

          {syncAllMarkAsOutdated && (
            <Box paddingBlockStart="400">
              <Banner tone="warning">
                <Text as="p">
                  <strong>Warning:</strong> All existing translations for the selected resource types will be marked as outdated across ALL locales and will need retranslation.
                </Text>
              </Banner>
            </Box>
          )}
        </TextContainer>
      </Modal>

      {/* Translate All Locales Modal */}
      <Modal
        open={showTranslateAllModal}
        onClose={handleCloseTranslateAllModal}
        title="Bulk Translate Content"
        primaryAction={{
          content: `Translate ${translateAllResourceTypes.length} Resource Type${translateAllResourceTypes.length !== 1 ? 's' : ''}`,
          onAction: handleConfirmTranslateAll,
          disabled: translateAllResourceTypes.length === 0 || translateAllSelectedLocales.length === 0 || isSubmitting,
          loading: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCloseTranslateAllModal,
          },
        ]}
        sectioned
      >
        <TextContainer>
          <Text as="p">
            Select which locales and resource types you want to translate. Only untranslated content will be processed - existing translations will be preserved.
          </Text>

          {/* Locale Selection */}
          <Box paddingBlockStart="400">
            <BlockStack gap="300">
              <InlineStack gap="200" align="space-between">
                <Text variant="headingMd" as="h3">
                  Select Target Locales ({translateAllSelectedLocales.length} selected)
                </Text>
                <InlineStack gap="100">
                  <Button
                    variant="plain"
                    size="micro"
                    onClick={() => {
                      setTranslateAllSelectedLocales(translatableLocales.map(l => l.locale));
                      setTranslateAllResourceTypes([]);
                    }}
                    disabled={isSubmitting}
                  >
                    Select All
                  </Button>
                  <Button
                    variant="plain"
                    size="micro"
                    onClick={() => {
                      setTranslateAllSelectedLocales([]);
                      setTranslateAllResourceTypes([]);
                    }}
                    disabled={isSubmitting}
                  >
                    Deselect All
                  </Button>
                </InlineStack>
              </InlineStack>

              <Box padding="200" background="bg-surface-secondary" borderRadius="200">
                <BlockStack gap="200">
                  {translatableLocales.map(locale => (
                    <Checkbox
                      key={locale.locale}
                      label={`${locale.name} (${locale.locale})`}
                      checked={translateAllSelectedLocales.includes(locale.locale)}
                      onChange={(checked) => {
                        if (checked) {
                          setTranslateAllSelectedLocales([...translateAllSelectedLocales, locale.locale]);
                        } else {
                          setTranslateAllSelectedLocales(translateAllSelectedLocales.filter(l => l !== locale.locale));
                        }
                        // Clear selected resource types when locale selection changes
                        setTranslateAllResourceTypes([]);
                      }}
                      disabled={isSubmitting}
                    />
                  ))}
                </BlockStack>
              </Box>
            </BlockStack>
          </Box>

          {/* Resource Type Selection */}
          {loadingTranslateAllResourceTypes ? (
            <Box paddingBlockStart="400">
              <Text as="p" tone="subdued">Loading available resource types...</Text>
            </Box>
          ) : translateAllResourceStatus.length > 0 ? (
            <>
              <Box paddingBlockStart="400">
                <InlineStack gap="200" align="space-between">
                  <Text variant="headingMd" as="h3">
                    Available Resource Types ({translateAllResourceStatus.filter(r => r.canTranslate).length} translatable)
                  </Text>
                  <InlineStack gap="100">
                    <Button variant="plain" size="micro" onClick={handleSelectAllTranslatable} disabled={isSubmitting}>
                      Select All
                    </Button>
                    <Button variant="plain" size="micro" onClick={() => setTranslateAllResourceTypes([])} disabled={isSubmitting}>
                      Deselect All
                    </Button>
                  </InlineStack>
                </InlineStack>
              </Box>

              <Box paddingBlockStart="400">
                <BlockStack gap="300">
                  {translateAllResourceStatus.map(resourceType => (
                    <Box key={resourceType.resourceType} padding="200" background="bg-surface-secondary" borderRadius="200">
                      <InlineStack gap="400" align="space-between" wrap={false}>
                        <InlineStack gap="200" blockAlign="start">
                          <Checkbox
                            label=""
                            checked={translateAllResourceTypes.includes(resourceType.resourceType as TranslatableResourceType)}
                            onChange={() => handleToggleResourceType(resourceType.resourceType)}
                            disabled={!resourceType.canTranslate || isSubmitting}
                          />
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd" fontWeight="medium">
                              {TRANSLATABLE_RESOURCE_TYPE_LABELS[resourceType.resourceType as TranslatableResourceType] || resourceType.resourceType}
                            </Text>
                            <Text as="p" variant="bodySm" tone="subdued">
                              {resourceType.totalResources} resources • {resourceType.totalEntries} entries • {resourceType.translatedEntries} done • {resourceType.untranslatedEntries} left
                            </Text>
                          </BlockStack>
                        </InlineStack>
                        <Box minWidth="180px">
                          <BlockStack gap="100">
                            <InlineStack gap="200" align="space-between">
                              <Text as="span" variant="bodySm" fontWeight="semibold">
                                {resourceType.progress}%
                              </Text>
                              <Badge tone={resourceType.untranslatedEntries === 0 && resourceType.totalEntries > 0 ? "success" : resourceType.canTranslate ? "attention" : "info"}>
                                {resourceType.untranslatedEntries === 0 && resourceType.totalEntries > 0 ? "Complete" : resourceType.canTranslate ? "Ready" : "No content"}
                              </Badge>
                            </InlineStack>
                            <ProgressBar
                              progress={resourceType.progress}
                              tone={resourceType.untranslatedEntries === 0 && resourceType.totalEntries > 0 ? "success" : "primary"}
                              size="small"
                            />
                          </BlockStack>
                        </Box>
                      </InlineStack>
                    </Box>
                  ))}
                </BlockStack>
              </Box>
            </>
          ) : translateAllSelectedLocales.length > 0 ? (
            <Box paddingBlockStart="400">
              <Banner tone="warning">
                <Text as="p">No translatable content found for the selected locales.</Text>
              </Banner>
            </Box>
          ) : null}

          {/* Summary */}
          {translateAllResourceTypes.length > 0 && translateAllSelectedLocales.length > 0 && (
            <Box paddingBlockStart="400">
              <Banner tone="info">
                <Text as="p">
                  <strong>{translateAllResourceTypes.length}</strong> resource type{translateAllResourceTypes.length !== 1 ? 's' : ''} will be translated for <strong>{translateAllSelectedLocales.length} locale{translateAllSelectedLocales.length !== 1 ? 's' : ''}</strong>.
                  This will process all untranslated content in the selected resource types.
                </Text>
              </Banner>
            </Box>
          )}

          <Box paddingBlockStart="400">
            <Banner tone="success">
              <Text as="p">
                <strong>Safe Operation:</strong> This will only translate content that hasn't been translated yet.
                Existing translations will be preserved and not overwritten.
              </Text>
            </Banner>
          </Box>
        </TextContainer>
      </Modal>



      {/* Sync Modal */}
      <Modal
        open={showSyncModal}
        onClose={handleCloseSyncModal}
        title={`Sync Content for ${translatableLocales.find(l => l.locale === currentActionLocale)?.name || currentActionLocale}`}
        primaryAction={{
          content: `Sync ${selectedResourceTypes.length} Resource Type${selectedResourceTypes.length !== 1 ? 's' : ''}`,
          onAction: handleConfirmSync,
          disabled: selectedResourceTypes.length === 0 || isSubmitting,
          loading: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCloseSyncModal,
          },
        ]}
        sectioned
      >
        <TextContainer>
          <Text as="p">
            Select which resource types you want to sync for {currentActionLocale}. This will import content from your shop that can be translated.
          </Text>

          <Box paddingBlockStart="400">
            <ResourceTypeSelector
              selectedResourceTypes={selectedResourceTypes}
              onSelectionChange={setSelectedResourceTypes}
              showAdvanced={showAdvanced}
              onToggleAdvanced={setShowAdvanced}
              disabled={isSubmitting}
            />
          </Box>

          <Box paddingBlockStart="300">
            <Checkbox
              label="Mark existing translations as outdated"
              checked={markExistingAsOutdated}
              onChange={setMarkExistingAsOutdated}
              disabled={isSubmitting}
              helpText="Enable this option to mark all existing translations as outdated and requiring retranslation."
            />
          </Box>

          {selectedResourceTypes.length > 0 && (
            <Box paddingBlockStart="400">
              <Banner tone="info">
                <Text as="p">
                  <strong>{selectedResourceTypes.length}</strong> resource type{selectedResourceTypes.length !== 1 ? 's' : ''} will be synced for {currentActionLocale}.
                  This will create translation entries for all selected resource types.
                </Text>
              </Banner>
            </Box>
          )}
        </TextContainer>
      </Modal>

      {/* Translate Modal */}
      <Modal
        open={showTranslateModal}
        onClose={handleCloseTranslateModal}
        title={`Translate Content for ${translatableLocales.find(l => l.locale === currentActionLocale)?.name || currentActionLocale}`}
        primaryAction={{
          content: `Translate ${selectedResourceTypes.length} Resource Type${selectedResourceTypes.length !== 1 ? 's' : ''}`,
          onAction: handleConfirmTranslate,
          disabled: selectedResourceTypes.length === 0 || isSubmitting,
          loading: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCloseTranslateModal,
          },
        ]}
        sectioned
      >
        <TextContainer>
          <Text as="p">
            Select which resource types you want to translate for {currentActionLocale}. Only resource types with untranslated content are available for selection.
          </Text>

          {resourceTypeStatus.length > 0 && (
            <>
              <Box paddingBlockStart="400">
                <InlineStack gap="200" align="space-between">
                  <Text variant="headingMd" as="h3">
                    Available Resource Types ({resourceTypeStatus.filter(r => r.canTranslate).length} translatable)
                  </Text>
                  <InlineStack gap="100">
                    <Button
                      variant="plain"
                      size="micro"
                      onClick={handleSelectAllTranslate}
                      disabled={resourceTypeStatus.filter(r => r.canTranslate).length === 0}
                    >
                      Select All
                    </Button>
                    <Button
                      variant="plain"
                      size="micro"
                      onClick={handleDeselectAllResourceTypes}
                      disabled={resourceTypeStatus.filter(r => r.canTranslate).length === 0}
                    >
                      Deselect All
                    </Button>
                  </InlineStack>
                </InlineStack>
              </Box>

              <Box paddingBlockStart="400">
                <BlockStack gap="300">
                  {resourceTypeStatus.map(resourceType => (
                    <Box key={resourceType.resourceType} padding="200" background="bg-surface-secondary" borderRadius="200">
                      <InlineStack gap="400" align="space-between" wrap={false}>
                        <InlineStack gap="200" blockAlign="start">
                          <Checkbox
                            label=""
                            checked={selectedResourceTypes.includes(resourceType.resourceType as TranslatableResourceType)}
                            onChange={() => handleResourceTypeToggle(resourceType.resourceType as TranslatableResourceType)}
                            disabled={!resourceType.canTranslate}
                          />
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd" fontWeight="medium">
                              {TRANSLATABLE_RESOURCE_TYPE_LABELS[resourceType.resourceType as TranslatableResourceType] || resourceType.resourceType}
                            </Text>
                            <Text as="p" variant="bodySm" tone="subdued">
                              {resourceType.totalResources} resources • {resourceType.totalEntries} entries • {resourceType.translatedEntries} done • {resourceType.untranslatedEntries} left
                            </Text>
                          </BlockStack>
                        </InlineStack>
                        <Box minWidth="180px">
                          <BlockStack gap="100">
                            <InlineStack gap="200" align="space-between">
                              <Text as="span" variant="bodySm" fontWeight="semibold">
                                {resourceType.progress}%
                              </Text>
                              <Badge tone={resourceType.untranslatedEntries === 0 && resourceType.totalEntries > 0 ? "success" : resourceType.canTranslate ? "attention" : "info"}>
                                {resourceType.untranslatedEntries === 0 && resourceType.totalEntries > 0 ? "Complete" : resourceType.canTranslate ? "Ready" : "No content"}
                              </Badge>
                            </InlineStack>
                            <ProgressBar
                              progress={resourceType.progress}
                              tone={resourceType.untranslatedEntries === 0 && resourceType.totalEntries > 0 ? "success" : "primary"}
                              size="small"
                            />
                          </BlockStack>
                        </Box>
                      </InlineStack>
                    </Box>
                  ))}
                </BlockStack>
              </Box>

              {selectedResourceTypes.length > 0 && (
                <Box paddingBlockStart="400">
                  <Banner tone="info">
                    <Text as="p">
                      <strong>{selectedResourceTypes.length}</strong> resource type{selectedResourceTypes.length !== 1 ? 's' : ''} selected for translation.
                      This will translate all untranslated content in the selected resource types.
                    </Text>
                  </Banner>
                </Box>
              )}
            </>
          )}

          {resourceTypeStatus.length === 0 && !loadingResourceTypes && (
            <Box paddingBlockStart="400">
              <Banner tone="warning">
                <Text as="p">
                  No translatable resource types found for this locale. Please sync content first to import translatable resources from your shop.
                </Text>
              </Banner>
            </Box>
          )}
        </TextContainer>
      </Modal>

      {/* Register Modal */}
      <Modal
        open={showRegisterModal}
        onClose={handleCloseRegisterModal}
        title={`Register Translations for ${translatableLocales.find(l => l.locale === currentActionLocale)?.name || currentActionLocale}`}
        primaryAction={{
          content: registerForceAll ? "Force Register All Translations" : "Retry Failed Registrations",
          onAction: handleConfirmRegister,
          disabled: isSubmitting,
          loading: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCloseRegisterModal,
          },
        ]}
        sectioned
      >
        <TextContainer>
          <Text as="p">
            Register translations with Shopify to make them available in your store.
            Choose whether to retry only failed registrations or force register all translated content for {translatableLocales.find(l => l.locale === currentActionLocale)?.name}.
          </Text>

          <Box paddingBlockStart="400">
            <Checkbox
              label="Force register all translated content"
              checked={registerForceAll}
              onChange={setRegisterForceAll}
              disabled={isSubmitting}
              helpText="Enable this option to force register ALL translated content, even if it was previously registered successfully. This will re-register everything."
            />
          </Box>

          <Box paddingBlockStart="400">
            <Banner tone={registerForceAll ? "warning" : "info"}>
              <Text as="p">
                {registerForceAll ? (
                  <>
                    <strong>Force Registration:</strong> This will register ALL translated content for {currentActionLocale},
                    including content that was previously registered successfully. This is useful for ensuring
                    all translations are properly registered with Shopify.
                  </>
                ) : (
                  <>
                    <strong>Retry Failed Registrations:</strong> This will only retry translations that failed
                    to register with Shopify (due to errors like "Too many translation keys" or other issues).
                    Successfully registered translations will be skipped.
                  </>
                )}
              </Text>
            </Banner>
          </Box>

          <Box paddingBlockStart="400">
            <Banner tone="success">
              <Text as="p">
                <strong>Safe Operation:</strong> This operation will not modify your translated content.
                It only attempts to register existing translations with Shopify to make them available in your store.
              </Text>
            </Banner>
          </Box>
        </TextContainer>
      </Modal>

      {/* Delete Modal */}
      <Modal
        open={showDeleteModal}
        onClose={handleCloseDeleteModal}
        title={`Delete Translation Data for ${translatableLocales.find(l => l.locale === currentActionLocale)?.name || currentActionLocale}`}
        primaryAction={{
          content: "Delete Translation Data",
          onAction: handleConfirmDelete,
          disabled: isSubmitting,
          loading: isSubmitting,
          destructive: true,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCloseDeleteModal,
          },
        ]}
        sectioned
      >
        <TextContainer>
          <Text as="p">
            You are about to delete all translation data for {currentActionLocale}. This will permanently remove all synced content and translations for this language.
          </Text>

          <Box paddingBlockStart="400">
            <Banner tone="critical">
              <Text as="p">
                <strong>Warning:</strong> This action will permanently delete translation data for {currentActionLocale}.
                This action cannot be undone.
              </Text>
            </Banner>
          </Box>

          {resourceTypeStatus.length > 0 && (
            <>
              <Box paddingBlockStart="400">
                <InlineStack gap="200" align="space-between">
                  <Text variant="headingMd" as="h3">
                    Available Resource Types ({resourceTypeStatus.length} found)
                  </Text>
                  <InlineStack gap="100">
                    <Button
                      variant="plain"
                      size="micro"
                      onClick={handleSelectAllDelete}
                      disabled={resourceTypeStatus.length === 0}
                    >
                      Select All
                    </Button>
                    <Button
                      variant="plain"
                      size="micro"
                      onClick={handleDeselectAllResourceTypes}
                      disabled={resourceTypeStatus.length === 0}
                    >
                      Deselect All
                    </Button>
                  </InlineStack>
                </InlineStack>
              </Box>

              <Box paddingBlockStart="400">
                <BlockStack gap="300">
                  {resourceTypeStatus.map(resourceType => (
                    <Box key={resourceType.resourceType} padding="200" background="bg-surface-secondary" borderRadius="200">
                      <InlineStack gap="300" align="space-between">
                        <InlineStack gap="200">
                          <Checkbox
                            label=""
                            checked={selectedResourceTypes.includes(resourceType.resourceType as TranslatableResourceType)}
                            onChange={() => handleResourceTypeToggle(resourceType.resourceType as TranslatableResourceType)}
                          />
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd" fontWeight="medium">
                              {TRANSLATABLE_RESOURCE_TYPE_LABELS[resourceType.resourceType as TranslatableResourceType] || resourceType.resourceType}
                            </Text>
                            <Text as="p" variant="bodySm" tone="subdued">
                              {resourceType.totalResources} resources • {resourceType.totalEntries} total entries • {resourceType.translatedEntries} translated
                            </Text>
                          </BlockStack>
                        </InlineStack>
                        <InlineStack gap="200" align="center">
                          <Badge tone="critical">
                            Will be deleted
                          </Badge>
                        </InlineStack>
                      </InlineStack>
                    </Box>
                  ))}
                </BlockStack>
              </Box>

              {selectedResourceTypes.length === 0 && (
                <Box paddingBlockStart="400">
                  <Banner tone="warning">
                    <Text as="p">
                      <strong>No resource types selected:</strong> This will delete ALL translation data for {currentActionLocale} across all resource types.
                    </Text>
                  </Banner>
                </Box>
              )}

              {selectedResourceTypes.length > 0 && (
                <Box paddingBlockStart="400">
                  <Banner tone="info">
                    <Text as="p">
                      <strong>{selectedResourceTypes.length}</strong> resource type{selectedResourceTypes.length !== 1 ? 's' : ''} selected for deletion.
                      Only translation data for these resource types will be deleted.
                    </Text>
                  </Banner>
                </Box>
              )}
            </>
          )}
        </TextContainer>
      </Modal>

      {/* Register All Locales Modal */}
      <Modal
        open={showRegisterAllModal}
        onClose={handleCloseRegisterAllModal}
        title="Bulk Register Translations"
        primaryAction={{
          content: registerAllForceAll ? "Force Register All Translations" : "Retry Failed Registrations",
          onAction: handleConfirmRegisterAll,
          disabled: isSubmitting,
          loading: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCloseRegisterAllModal,
          },
        ]}
        sectioned
      >
        <TextContainer>
          <Text as="p">
            This will register translations for ALL locales ({translatableLocales.length} languages) at once.
            Choose whether to retry only failed registrations or force register all translated content.
          </Text>

          <Box paddingBlockStart="400">
            <Text variant="headingMd" as="h3">
              Target Locales
            </Text>
            <Text as="p" tone="subdued">
              {translatableLocales.map(locale => `${locale.name} (${locale.locale})`).join(', ')}
            </Text>
          </Box>

          <Box paddingBlockStart="400">
            <Checkbox
              label="Force register all translated content"
              checked={registerAllForceAll}
              onChange={setRegisterAllForceAll}
              disabled={isSubmitting}
              helpText="Enable this option to force register ALL translated content, even if it was previously registered successfully. This will re-register everything."
            />
          </Box>

          <Box paddingBlockStart="400">
            <Banner tone={registerAllForceAll ? "warning" : "info"}>
              <Text as="p">
                {registerAllForceAll ? (
                  <>
                    <strong>Force Registration:</strong> This will register ALL translated content for all locales,
                    including content that was previously registered successfully. This is useful for ensuring
                    all translations are properly registered with Shopify.
                  </>
                ) : (
                  <>
                    <strong>Retry Failed Registrations:</strong> This will only retry translations that failed
                    to register with Shopify (due to errors like "Too many translation keys" or other issues).
                    Successfully registered translations will be skipped.
                  </>
                )}
              </Text>
            </Banner>
          </Box>

          <Box paddingBlockStart="400">
            <Banner tone="success">
              <Text as="p">
                <strong>Safe Operation:</strong> This operation will not modify your translated content.
                It only attempts to register existing translations with Shopify to make them available in your store.
              </Text>
            </Banner>
          </Box>
        </TextContainer>
      </Modal>

      {/* Delete All Locales Data Modal */}
      <Modal
        open={showDeleteAllModal}
        onClose={handleCloseDeleteAllModal}
        title="Bulk Delete Translation Data"
        primaryAction={{
          content: "Delete All Translation Data",
          onAction: handleConfirmDeleteAll,
          disabled: isSubmitting,
          loading: isSubmitting,
          destructive: true,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCloseDeleteAllModal,
          },
        ]}
        sectioned
      >
        <TextContainer>
          <Text as="p">
            You are about to delete translation data for ALL non-primary locales ({translatableLocales.length} languages).
            This will permanently remove all synced content and translations for these languages.
          </Text>

          <Box paddingBlockStart="400">
            <Text variant="headingMd" as="h3">
              Affected Locales
            </Text>
            <Text as="p" tone="subdued">
              {translatableLocales.map(locale => `${locale.name} (${locale.locale})`).join(', ')}
            </Text>
          </Box>

          <Box paddingBlockStart="400">
            <ResourceTypeSelector
              selectedResourceTypes={deleteAllResourceTypes}
              onSelectionChange={setDeleteAllResourceTypes}
              showAdvanced={deleteAllShowAdvanced}
              onToggleAdvanced={setDeleteAllShowAdvanced}
              disabled={isSubmitting}
            />
          </Box>

          <Box paddingBlockStart="400">
            <Banner tone="critical">
              <Text as="p">
                <strong>Warning:</strong> This action will permanently delete translation data for ALL {translatableLocales.length} non-primary locales.
                {deleteAllResourceTypes.length > 0 ? (
                  <> Only the selected {deleteAllResourceTypes.length} resource type{deleteAllResourceTypes.length !== 1 ? 's' : ''} will be deleted.</>
                ) : (
                  <> ALL resource types will be deleted for all locales.</>
                )}
                <br />
                <br />
                <strong>This action cannot be undone.</strong> You will need to sync and re-translate all content if you want to restore it.
              </Text>
            </Banner>
          </Box>

          {deleteAllResourceTypes.length > 0 && (
            <Box paddingBlockStart="400">
              <Banner tone="info">
                <Text as="p">
                  <strong>{deleteAllResourceTypes.length}</strong> resource type{deleteAllResourceTypes.length !== 1 ? 's' : ''} will be deleted across <strong>{translatableLocales.length} locales</strong>.
                  This will permanently remove all translation data for the selected resource types.
                </Text>
              </Banner>
            </Box>
          )}

          {deleteAllResourceTypes.length === 0 && (
            <Box paddingBlockStart="400">
              <Banner tone="warning">
                <Text as="p">
                  <strong>No resource types selected:</strong> This will delete ALL translation data for ALL resource types across all {translatableLocales.length} non-primary locales.
                  This is a destructive operation that will remove all translation data from your app.
                </Text>
              </Banner>
            </Box>
          )}
        </TextContainer>
      </Modal>
    </Page>
  );
}
