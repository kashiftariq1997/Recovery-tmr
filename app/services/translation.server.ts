import { PrismaClient, AdminOperationStatus, Prisma } from '@prisma/client';
import db from '../db.server';
import aiTranslationService from './ai-translation.server';
import { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import {
  REGISTER_TRANSLATIONS,
  GET_SHOP_LOCALES,
  BULK_GET_TRANSLATABLE_RESOURCES
} from '../graphql/admin/common';
import { generateBulkTranslatableResourcesQuery, generateMultiResourceTypeBulkQuery } from '../graphql/admin/bulk-translatable-resources';
import { GET_METAOBJECT_TYPES_BY_IDS } from '../graphql/admin/specialized/metaobjects';
import {
  COMMON_RESOURCE_TYPES,
  isContentKeyTranslatable,
  ContentTranslationContext
} from '../constants/translatable-resource-types';
import { TranslatableResourceType, LocalizableContentType } from '../types/codegen/admin/admin.types';
import { AdminOperationType } from '../types/Utils';
import { GraphQL } from '../utils.server';
import { ShopifyBulk } from '../utils/shopify-bulk.server';
import { AZURE_TIER_CONFIGS } from '../pqueue.server';
import { AzureTier } from '../types/AzureTier';
import adminOperationsService from './admin-operations.server';
import { OperationCompletionHandler } from '../utils/operation-completion-handler.server';
import { getShopSettings } from '../utils.server';
import type {
  RegisterTranslationsMutation,
  RegisterTranslationsMutationVariables,
  GetShopLocalesQuery,
  GetMetaobjectTypesByIdsQuery,
  GetMetaobjectTypesByIdsQueryVariables
} from '../types/codegen/admin/admin.generated';

/**
 * Rich Text JSON Structure Types
 * Shopify Rich Text fields use a JSON structure that needs special handling for translation
 */
interface RichTextNode {
  type: string;
  value?: string;
  children?: RichTextNode[];
  [key: string]: any; // Other properties that should be preserved
}

interface RichTextTranslationMap {
  path: string[];
  originalText: string;
  translatedText?: string;
}

interface TranslatableContentItem {
  key: string;
  value: string | null;
  digest: string | null | undefined;
  locale: string;
  type: string;
}

interface BulkTranslatableResource {
  resourceId: string;
  translatableContent: TranslatableContentItem[];
  // Dynamic translation fields like translations_en, translations_fr, etc.
  // These are added dynamically based on available locales
  [key: `translations_${string}`]: Array<{
    key: string;
    value: string;
    outdated?: boolean;
    digest?: string;
  }>;
}

interface TranslationEntry {
  id: string;
  key: string;
  digest: string | null;
  locale: string;
  translatedValue: string | null;
  originalValue: string | null;
  value: string | null;
  shouldTranslate: boolean;
  isTranslated: boolean;
  contentType?: string | null;
  translatableResource: {
    resourceId: string;
    resourceType?: TranslatableResourceType;
  } | null;
}

interface BulkSyncOperationMetadata {
  description?: string;
  allResourceTypes?: TranslatableResourceType[];
  currentResourceType?: TranslatableResourceType;
  remainingResourceTypes?: TranslatableResourceType[];
  processedResourceTypes?: TranslatableResourceType[];
  currentIndex?: number;
  totalCount?: number;
  primaryLocale?: string;
  shopLocales?: Array<{ locale: string; primary: boolean }>;
  targetLocales?: string[];
  markExistingAsOutdated?: boolean;
  source?: 'flow' | 'manual';
  initiatedBy?: string;
}

interface TranslationStats {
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
}

interface TranslationConfig {
  // Database operation settings
  maxEntriesPerQuery: number;

  // Sequential operation settings
  delayBetweenBatches: number;

  // Bulk processing settings
  bulkProcessingDelay: number;

  // Shopify API limits
  shopifyTranslationBatchLimit: number;

  // Retry and error handling
  maxRetries: number;
  retryDelay: number;
}

const DEFAULT_TRANSLATION_CONFIG: TranslationConfig = {
  maxEntriesPerQuery: 5000,
  delayBetweenBatches: 100,
  bulkProcessingDelay: 100,
  shopifyTranslationBatchLimit: 100,
  maxRetries: 3,
  retryDelay: 1000
};

/**
 * TranslationService - Manages translation synchronization and creation
 *
 * ARCHITECTURE NOTES:
 * ===================
 * This service uses Shopify Bulk Operations API for ALL production sync operations.
 *
 * Why Bulk Operations?
 * - Shopify GraphQL has strict rate limits and pagination requirements
 * - Fetching thousands of resources with regular queries is inefficient and slow
 * - Bulk operations run asynchronously and return ALL data as JSONL
 *
 * How it works:
 * 1. syncTranslatableResourcesBulk creates a bulk operation query
 * 2. Shopify processes this in the background and generates a JSONL file
 * 3. ShopifyBulk utility downloads and parses the JSONL results
 * 4. processBulkTranslatableResources processes the data into our database
 *
 * IMPORTANT:
 * - ALL sync operations MUST use syncTranslatableResourcesBulk
 * - Regular GraphQL queries with pagination are NOT supported
 * - Bulk operations are the ONLY way to fetch complete datasets
 *
 * @see syncTranslatableResourcesBulk - Main entry point for sync operations
 * @see processBulkTranslatableResources - Processes bulk operation results
 */
class TranslationService {
  private db: PrismaClient;
  private config: TranslationConfig;
  private metaobjectTypeCache: Map<string, string> = new Map(); // resourceId -> type

  constructor(database: PrismaClient, config: Partial<TranslationConfig> = {}) {
    this.db = database;
    this.config = { ...DEFAULT_TRANSLATION_CONFIG, ...config };
  }

  /**
   * ============================
   * RICH TEXT JSON HANDLING
   * ============================
   * These methods handle Rich Text JSON content which requires special translation logic.
   * Instead of translating the entire JSON (which would break the structure by translating keys),
   * we extract only the text values, translate them, and rebuild the JSON with the original structure.
   */

  /**
   * Check if content is Rich Text JSON that needs special handling
   */
  private isRichTextJson(content: string, contentType?: string | null): boolean {
    // Check if content type indicates Rich Text
    if (contentType === LocalizableContentType.RichTextField ||
      contentType === LocalizableContentType.InlineRichText) {
      // Verify it's valid JSON
      try {
        const parsed = JSON.parse(content);
        // Rich Text typically has a root type and children structure
        return typeof parsed === 'object' &&
          parsed !== null &&
          ('type' in parsed || 'children' in parsed);
      } catch {
        // Not valid JSON, treat as regular text
        return false;
      }
    }
    return false;
  }

  /**
   * Extract all translatable text from Rich Text JSON structure
   * Returns a map of text paths to original text for translation
   */
  private extractRichTextTranslatableContent(
    node: RichTextNode,
    path: string[] = []
  ): RichTextTranslationMap[] {
    const translatableTexts: RichTextTranslationMap[] = [];

    // If node has a value field with text, it's translatable
    if (node.value && typeof node.value === 'string' && node.value.trim()) {
      translatableTexts.push({
        path: [...path, 'value'],
        originalText: node.value,
      });
    }

    // Recursively process children
    if (node.children && Array.isArray(node.children)) {
      node.children.forEach((child, index) => {
        if (typeof child === 'object' && child !== null) {
          const childPath = [...path, 'children', index.toString()];
          const childTexts = this.extractRichTextTranslatableContent(child, childPath);
          translatableTexts.push(...childTexts);
        }
      });
    }

    return translatableTexts;
  }

  /**
   * Rebuild Rich Text JSON with translated text values
   */
  private rebuildRichTextWithTranslations(
    node: RichTextNode,
    translationMap: RichTextTranslationMap[],
    path: string[] = []
  ): RichTextNode {
    const rebuilt: RichTextNode = { ...node };

    // Check if current node's value needs translation
    const valuePath = [...path, 'value'].join('.');
    const translation = translationMap.find(t => t.path.join('.') === valuePath);
    if (translation && translation.translatedText) {
      rebuilt.value = translation.translatedText;
    }

    // Recursively rebuild children with translations
    if (node.children && Array.isArray(node.children)) {
      rebuilt.children = node.children.map((child, index) => {
        if (typeof child === 'object' && child !== null) {
          const childPath = [...path, 'children', index.toString()];
          return this.rebuildRichTextWithTranslations(child, translationMap, childPath);
        }
        return child;
      });
    }

    return rebuilt;
  }

  /**
   * Translate Rich Text JSON content
   * This method handles the complete workflow of:
   * 1. Parsing the JSON
   * 2. Extracting translatable text
   * 3. Translating the text values
   * 4. Rebuilding the JSON with translated content
   */
  private async translateRichTextJson(
    jsonContent: string,
    sourceLanguage: string,
    targetLanguage: string,
    shop: string
  ): Promise<string> {
    try {
      // Parse the JSON
      const richTextNode: RichTextNode = JSON.parse(jsonContent);

      // Extract all translatable text with their paths
      const translatableTexts = this.extractRichTextTranslatableContent(richTextNode);

      // If no translatable content, return original
      if (translatableTexts.length === 0) {
        return jsonContent;
      }

      // Translate all text values
      const translationPromises = translatableTexts.map(async (textMap) => {
        try {
          const result = await aiTranslationService.translateText({
            text: textMap.originalText,
            sourceLanguage,
            targetLanguage,
            contentType: 'HTML', // Use HTML to preserve any formatting within text
            shop,
          });
          textMap.translatedText = result.translatedText;
        } catch (error) {
          console.error(`Failed to translate Rich Text value: ${error}`);
          // Keep original text if translation fails
          textMap.translatedText = textMap.originalText;
        }
        return textMap;
      });

      // Wait for all translations
      const translatedMaps = await Promise.all(translationPromises);

      // Rebuild the JSON with translated text
      const rebuiltNode = this.rebuildRichTextWithTranslations(richTextNode, translatedMaps);

      // Return the JSON string
      return JSON.stringify(rebuiltNode);
    } catch (error) {
      console.error('Error translating Rich Text JSON:', error);
      // Return original if any error occurs
      return jsonContent;
    }
  }

  /**
   * Get translation configuration for a shop from settings
   */
  private async getShopTranslationConfig(shop: string): Promise<TranslationConfig> {
    try {
      const settings = await getShopSettings(shop);
      const operationsConfig = settings?.translation?.operations;

      if (!operationsConfig) {
        return this.config;
      }

      return {
        ...this.config,
        ...operationsConfig,
      };
    } catch (error) {
      console.error('Error getting shop translation config:', error);
      return this.config;
    }
  }

  /**
   * Calculate optimal batch size for Azure multi-language translation
   * This is a robust, hardcoded system that automatically determines the best configuration
   * based on Azure tier and target language count - no user configuration needed
   */
  private calculateOptimalAzureBatchSize(targetLanguageCount: number, azureTier?: string): number {
    // Default to S1 if no tier specified
    const tier = (azureTier as AzureTier) || AzureTier.S1;
    const tierConfig = AZURE_TIER_CONFIGS[tier];

    // Conservative character estimates per text (including API overhead)
    const estimatedCharsPerText = 200; // Conservative estimate including request/response overhead

    // Calculate characters per request: texts × languages × chars per text
    const charsPerTextPerLanguage = estimatedCharsPerText;
    const totalCharsPerRequest = charsPerTextPerLanguage * targetLanguageCount;

    // Get tier limits
    const maxCharsPerSecond = tierConfig.charactersPerSecond;
    const maxRequestsPerSecond = tierConfig.intervalCap;

    // Calculate maximum characters per request to stay within limits
    // Prevent division by zero
    const maxCharsPerRequest = maxRequestsPerSecond > 0 ? Math.floor(maxCharsPerSecond / maxRequestsPerSecond) : maxCharsPerSecond;

    // Calculate optimal batch size (how many texts we can send per request)
    // Prevent division by zero
    const optimalBatchSize = totalCharsPerRequest > 0 ? Math.floor(maxCharsPerRequest / totalCharsPerRequest) : 1;

    // Apply safety margins and constraints
    let batchSize = Math.max(1, optimalBatchSize); // Minimum 1 text per batch

    // Apply tier-specific safety margins
    switch (tier) {
      case AzureTier.F0: // Free tier - ultra conservative
        batchSize = Math.min(batchSize, 2);
        break;
      case AzureTier.S1: // Standard S1 - conservative
        batchSize = Math.min(batchSize, 5);
        break;
      case AzureTier.S2: // Standard S2 - moderate
        batchSize = Math.min(batchSize, 8);
        break;
      case AzureTier.S3: // Standard S3 - more aggressive
        batchSize = Math.min(batchSize, 12);
        break;
      case AzureTier.S4: // Standard S4 - most aggressive
        batchSize = Math.min(batchSize, 15);
        break;
      default: // Container tiers - moderate
        batchSize = Math.min(batchSize, 8);
    }

    // Language count adjustments
    if (targetLanguageCount >= 10) {
      batchSize = Math.max(1, Math.floor(batchSize * 0.5)); // Halve for 10+ languages
    } else if (targetLanguageCount >= 5) {
      batchSize = Math.max(1, Math.floor(batchSize * 0.7)); // Reduce by 30% for 5+ languages
    }


    return batchSize;
  }


  /**
   * Fetch and cache metaobject types for filtering
   */
  private async fetchMetaobjectTypes(admin: AdminApiContextWithoutRest, metaobjectIds: string[]): Promise<void> {
    if (metaobjectIds.length === 0) return;

    // Filter out IDs we already have cached
    const uncachedIds = metaobjectIds.filter(id => !this.metaobjectTypeCache.has(id));
    if (uncachedIds.length === 0) return;

    try {
      const response = await GraphQL.execute<GetMetaobjectTypesByIdsQuery, GetMetaobjectTypesByIdsQueryVariables>(
        admin,
        GET_METAOBJECT_TYPES_BY_IDS,
        { variables: { ids: uncachedIds } }
      );

      if (response?.nodes) {
        response.nodes.forEach((node) => {
          if (node && 'id' in node && 'type' in node && node.id && node.type) {
            this.metaobjectTypeCache.set(node.id, node.type);
          }
        });
      }
    } catch (error) {
      console.error('Error fetching metaobject types:', error);
      // Don't fail the entire operation, just log the error
    }
  }

  /**
   * Get cached metaobject type for a resource ID
   */
  private getMetaobjectType(resourceId: string): string | undefined {
    return this.metaobjectTypeCache.get(resourceId);
  }

  /**
   * Create an error with enhanced context for better debugging
   */
  private createContextualError(
    baseMessage: string,
    context: {
      operation?: string;
      shop?: string;
      locale?: string;
      locales?: string[];
      resourceType?: string;
      operationId?: string;
      entryCount?: number;
      resourceCount?: number;
      batchSize?: number;
    },
    originalError?: Error
  ): Error {
    const contextParts = [];

    if (context.operation) contextParts.push(`Operation: ${context.operation}`);
    if (context.shop) contextParts.push(`Shop: ${context.shop}`);
    if (context.locale) contextParts.push(`Locale: ${context.locale}`);
    if (context.locales) contextParts.push(`Locales: ${context.locales.join(', ')}`);
    if (context.resourceType) contextParts.push(`ResourceType: ${context.resourceType}`);
    if (context.operationId) contextParts.push(`OperationId: ${context.operationId}`);
    if (context.entryCount !== undefined) contextParts.push(`Entries: ${context.entryCount}`);
    if (context.resourceCount !== undefined) contextParts.push(`Resources: ${context.resourceCount}`);
    if (context.batchSize !== undefined) contextParts.push(`BatchSize: ${context.batchSize}`);

    const contextString = contextParts.length > 0 ? ` [${contextParts.join(', ')}]` : '';
    const fullMessage = `${baseMessage}${contextString}`;

    const error = new Error(fullMessage);
    if (originalError) {
      error.cause = originalError;
      error.stack = originalError.stack;
    }

    return error;
  }

  private shouldContentBeTranslated(content: TranslatableContentItem, resourceType: TranslatableResourceType, resourceId?: string): boolean {
    if (!content.value) return false;

    const value = content.value.toString().trim();

    // General rules
    if (value.length === 0) return false;

    // Check LocalizableContentType - some types should not be translated
    const contentType = content.type as LocalizableContentType;
    switch (contentType) {
      case LocalizableContentType.FileReference:
      case LocalizableContentType.ListFileReference:
      case LocalizableContentType.Link:
      case LocalizableContentType.ListLink:
      case LocalizableContentType.Url:
      case LocalizableContentType.ListUrl:
      case LocalizableContentType.Uri:
      case LocalizableContentType.Json:
      case LocalizableContentType.JsonString:
        // These content types typically contain non-translatable data
        return false;

      case LocalizableContentType.SingleLineTextField:
      case LocalizableContentType.MultiLineTextField:
      case LocalizableContentType.RichTextField:
      case LocalizableContentType.Html:
      case LocalizableContentType.InlineRichText:
      case LocalizableContentType.String:
      case LocalizableContentType.ListSingleLineTextField:
      case LocalizableContentType.ListMultiLineTextField:
        // These content types are typically translatable
        break;

      default:
        // For unknown content types, proceed with other checks
        break;
    }

    // Don't translate pure numbers
    if (/^\d+(\.\d+)?$/.test(value)) return false;

    // Don't translate very short content
    if (value.length < 2) return false;

    // Don't translate short uppercase codes/identifiers (only actual uppercase, not regular words)
    // Examples to filter: "SKU", "ID", "ABC_123", "TEST-01"
    // Examples to keep: "Search", "Home", "About"
    if (/^[A-Z0-9_-]+$/.test(value) && value.length < 10) return false;

    // Don't translate empty HTML content
    const htmlTagRegex = /<[^>]*>/g;
    const textContent = value.replace(htmlTagRegex, '').trim();
    if (textContent.length === 0) return false;

    // Build context object for filtering
    const context: ContentTranslationContext = {
      resourceId,
      // Get metaobject type if needed
      ...(resourceType === TranslatableResourceType.Metaobject && resourceId && {
        metaobjectType: this.getMetaobjectType(resourceId)
      })
    };

    // Use unified content key filtering
    if (!isContentKeyTranslatable(resourceType, content.key, context)) {
      return false;
    }

    return true;
  }

  /**
   * Get tab counts for translation manage page in a single optimized query
   * This reduces database connections compared to multiple parallel queries
   */
  async getTranslationTabCounts(
    shop: string,
    excludePrimaryLocale: boolean = false,
    primaryLocale?: string
  ): Promise<{
    all: number;
    needs_translation: number;
    translated: number;
    outdated: number;
  }> {
    try {
      const baseWhere: { shop: string; locale?: { not: string } } = { shop };

      if (excludePrimaryLocale && primaryLocale) {
        baseWhere.locale = { not: primaryLocale };
      }

      // Use a single transaction for consistency
      // Fixed: Properly handle outdated entries in tab counts
      const [all, needsTranslation, translated, outdated] = await this.db.$transaction([
        this.db.translationEntry.count({ where: baseWhere }),
        // Needs translation: shouldTranslate=true AND (not translated OR outdated)
        this.db.translationEntry.count({
          where: {
            ...baseWhere,
            shouldTranslate: true,
            OR: [
              { isTranslated: false },
              { isOutdated: true }
            ]
          }
        }),
        // Translated: isTranslated=true AND NOT outdated (only count as translated if current)
        this.db.translationEntry.count({
          where: {
            ...baseWhere,
            isTranslated: true,
            isOutdated: false
          }
        }),
        // Outdated: entries marked as outdated regardless of translation status
        this.db.translationEntry.count({
          where: {
            ...baseWhere,
            isOutdated: true
          }
        }),
      ]);

      return {
        all,
        needs_translation: needsTranslation,
        translated,
        outdated,
      };
    } catch (error) {
      console.error('Error getting translation tab counts:', error);
      // Return zeros on error to prevent page crashes
      return {
        all: 0,
        needs_translation: 0,
        translated: 0,
        outdated: 0,
      };
    }
  }

  async getTranslationStats(shop: string): Promise<TranslationStats> {
    try {
      const totalResources = await this.db.translatableResource.count({
        where: { shop },
      }); // Fixed: removed extra blank line

      // Only count entries that should be translated (translatable entries)
      const totalEntries = await this.db.translationEntry.count({
        where: {
          shop,
          shouldTranslate: true,
        },
      });

      // Count translated entries (must be shouldTranslate=true, isTranslated=true, and NOT outdated)
      const translatedEntries = await this.db.translationEntry.count({
        where: {
          shop,
          shouldTranslate: true,
          isTranslated: true,
          isOutdated: false,
        },
      });

      // Get locale stats - only for translatable entries
      const localeStatsRaw = await this.db.translationEntry.groupBy({
        by: ['locale'],
        where: {
          shop,
          shouldTranslate: true,
        },
        _count: {
          id: true,
        },
      });

      // Get translated stats by locale - only for translatable entries that are translated and NOT outdated
      const translatedByLocale = await this.db.translationEntry.groupBy({
        by: ['locale'],
        where: {
          shop,
          shouldTranslate: true,
          isTranslated: true,
          isOutdated: false,
        },
        _count: {
          id: true,
        },
      });

      // Get registered stats by locale - for entries that are registered with Shopify
      const registeredByLocale = await this.db.translationEntry.groupBy({
        by: ['locale'],
        where: {
          shop,
          shouldTranslate: true,
          isRegistered: true,
        },
        _count: {
          id: true,
        },
      });

      const translatedMap = new Map(
        (translatedByLocale || []).map(item => [
          item?.locale || 'unknown',
          item?._count?.id || 0
        ])
      );

      const registeredMap = new Map(
        (registeredByLocale || []).map(item => [
          item?.locale || 'unknown',
          item?._count?.id || 0
        ])
      );

      const localeStats: Record<string, {
        totalEntries: number;
        translatedEntries: number;
        registeredEntries: number;
        progress: number;
        registrationProgress: number;
      }> = {};

      for (const stat of (localeStatsRaw || [])) {
        if (!stat?.locale) continue;

        const translated = translatedMap.get(stat.locale) || 0;
        const registered = registeredMap.get(stat.locale) || 0;
        const total = stat?._count?.id || 0;

        localeStats[stat.locale] = {
          totalEntries: total,
          translatedEntries: translated,
          registeredEntries: registered,
          progress: total > 0 ? Math.floor((translated / total) * 100) : 0,
          registrationProgress: total > 0 ? Math.floor((registered / total) * 100) : 0,
        };
      }

      return {
        totalResources,
        totalEntries,
        translatedEntries,
        localeStats,
      };
    } catch (error) {
      console.error('Error getting translation stats:', error);
      return {
        totalResources: 0,
        totalEntries: 0,
        translatedEntries: 0,
        localeStats: {},
      };
    }
  }

  /**
   * Get translation status per resource type for a specific locale
   */
  async getResourceTypeTranslationStatus(shop: string, locale: string): Promise<Array<{
    resourceType: string;
    totalResources: number;
    totalEntries: number;
    translatedEntries: number;
    untranslatedEntries: number;
    progress: number;
    canTranslate: boolean;
  }>> {
    try {
      // MEMORY-EFFICIENT IMPLEMENTATION: Use aggregation queries instead of loading all data
      // This prevents OOM errors when dealing with large datasets (thousands of resources)

      // Get unique resource types for this shop
      const resourceTypes = await this.db.translatableResource.groupBy({
        by: ['resourceType'],
        where: { shop },
        _count: { id: true }
      });

      // Process each resource type with aggregated queries
      const statsPromises = resourceTypes.map(async ({ resourceType, _count }) => {
        // Get total valid entries for this resource type and locale
        // Entries with shouldTranslate=true should have valid digest and content
        const totalValidEntries = await this.db.translationEntry.count({
          where: {
            shop,
            locale,
            shouldTranslate: true,
            translatableResource: {
              resourceType
            }
          }
        });

        if (totalValidEntries === 0) {
          return null; // Skip resource types with no valid entries
        }

        // Get count of resources with valid entries
        const resourcesWithEntries = await this.db.translatableResource.count({
          where: {
            shop,
            resourceType,
            entries: {
              some: {
                locale,
                shouldTranslate: true
              }
            }
          }
        });

        // Get translated entries count (isTranslated=true AND isOutdated=false)
        const translatedCount = await this.db.translationEntry.count({
          where: {
            shop,
            locale,
            shouldTranslate: true,
            isTranslated: true,
            isOutdated: false,
            translatableResource: {
              resourceType
            }
          }
        });

        // Calculate untranslated (either not translated OR outdated)
        const untranslatedCount = totalValidEntries - translatedCount;

        return {
          resourceType,
          totalResources: resourcesWithEntries,
          totalEntries: totalValidEntries,
          translatedEntries: translatedCount,
          untranslatedEntries: untranslatedCount,
          progress: totalValidEntries > 0 ? Math.round((translatedCount / totalValidEntries) * 100) : 0,
          canTranslate: untranslatedCount > 0
        };
      });

      // Wait for all stats to be calculated
      const allStats = await Promise.all(statsPromises);

      // Filter out nulls and sort by resource type
      return allStats
        .filter((stats): stats is NonNullable<typeof stats> => stats !== null)
        .sort((a, b) => a.resourceType.localeCompare(b.resourceType));

    } catch (error) {
      console.error('Error getting resource type translation status:', error);
      throw this.createContextualError(
        'Failed to get resource type translation status',
        {
          operation: 'getResourceTypeTranslationStatus',
          shop,
          locale
        },
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Register existing translations with Shopify (without re-translating)
   */
  async registerExistingTranslations(
    admin: AdminApiContextWithoutRest,
    shop: string,
    targetLocale?: string,
    resourceTypes?: TranslatableResourceType[]
  ): Promise<{ operationId: string }> {
    try {
      // Get shop locales to determine target locales
      const localesResponse = await GraphQL.execute<GetShopLocalesQuery>(admin, GET_SHOP_LOCALES, {
        variables: { published: true }
      });

      const shopLocales = localesResponse?.shopLocales || [];
      const primaryLocale = shopLocales.find((locale: { locale: string; primary: boolean }) => locale.primary)?.locale;

      if (!primaryLocale) {
        throw new Error('No primary locale found');
      }

      // Get target locales (excluding primary)
      const targetLocales = targetLocale
        ? [targetLocale] // Use specific target locale if provided
        : shopLocales
          .filter((locale) => !locale.primary)
          .map((locale) => locale.locale);

      if (targetLocales.length === 0) {
        throw new Error('No target locales found for registration');
      }

      // Create operation first to track progress
      const operation = await adminOperationsService.createOperation({
        shop,
        type: AdminOperationType.TRANSLATION_CREATE_ENTRIES,
        status: AdminOperationStatus.RUNNING,
        progress: 0,
        data: {
          description: targetLocale
            ? `Translation registration for locale: ${targetLocale}${resourceTypes ? ` (${resourceTypes.length} resource types)` : ''}`
            : `Translation registration for ${targetLocales.length} locales: ${targetLocales.join(', ')}${resourceTypes ? ` (${resourceTypes.length} resource types)` : ''}`,
          targetLocale,
          targetLocales,
          resourceTypes: resourceTypes || [],
          phase: 'initialization',
          registrationOnly: true
        }
      });

      // Start the multi-locale translation registration process in the background
      this.executeMultiLocaleTranslationRegistration(admin, shop, targetLocales, operation.id, resourceTypes)
        .catch(async (error) => {
          console.error('Local translation registration process failed:', error);
          await adminOperationsService.markAsFailed(
            operation.id,
            error instanceof Error ? error.message : String(error)
          );
        });

      return { operationId: operation.id };
    } catch (error) {
      console.error('Error starting local translation registration:', error);
      throw this.createContextualError(
        'Failed to start local translation registration',
        {
          operation: 'registerExistingTranslations',
          shop,
          locale: targetLocale,
          resourceCount: resourceTypes?.length
        },
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Translate content for specific resource types using AI
   */
  async translateResourceTypes(
    admin: AdminApiContextWithoutRest,
    shop: string,
    resourceTypes: TranslatableResourceType[],
    targetLocales?: string | string[],
    source: 'flow' | 'manual' = 'manual',
    initiatedBy?: string
  ): Promise<{ operationId: string }> {
    // Get shop-specific configuration
    const shopConfig = await this.getShopTranslationConfig(shop);

    try {
      // Get shop locales to determine target locales
      const localesResponse = await GraphQL.execute<GetShopLocalesQuery>(admin, GET_SHOP_LOCALES, {
        variables: { published: true }
      });

      const shopLocales = localesResponse?.shopLocales || [];
      const primaryLocale = shopLocales.find((locale: { locale: string; primary: boolean }) => locale.primary)?.locale;

      if (!primaryLocale) {
        throw new Error('No primary locale found');
      }

      // Get target locales (excluding primary)
      const localesList = targetLocales
        ? Array.isArray(targetLocales) ? targetLocales : [targetLocales] // Handle both string and array input
        : shopLocales
          .filter((locale) => !locale.primary)
          .map((locale) => locale.locale);

      if (localesList.length === 0) {
        throw new Error('No target locales found for translation');
      }

      // Create operation first to track progress
      const operation = await adminOperationsService.createOperation({
        shop,
        type: AdminOperationType.TRANSLATION_CREATE_ENTRIES,
        status: AdminOperationStatus.RUNNING,
        progress: 0,
        data: {
          description: targetLocales
            ? `Translation process for ${resourceTypes.length} resource types in ${localesList.length} locale(s): ${localesList.join(', ')}`
            : `Translation process for ${resourceTypes.length} resource types in ${localesList.length} locales: ${localesList.join(', ')}`,
          targetLocale: Array.isArray(targetLocales) ? undefined : targetLocales,
          targetLocales: localesList,
          resourceTypes,
          phase: 'initialization',
          source,
          initiatedBy
        }
      });

      // Start the translation process for selected resource types and locales in the background
      this.executeMultiLocaleTranslationProcess(admin, shop, localesList, resourceTypes, operation.id)
        .catch(async (error) => {
          console.error('Selective translation process failed:', error);
          await adminOperationsService.markAsFailed(
            operation.id,
            error instanceof Error ? error.message : String(error)
          );
        });

      return { operationId: operation.id };
    } catch (error) {
      console.error('Error starting selective translation creation:', error);
      throw this.createContextualError(
        'Failed to start selective translation creation',
        {
          operation: 'translateResourceTypes',
          shop,
          locales: targetLocales
            ? (Array.isArray(targetLocales) ? targetLocales : [targetLocales])
            : undefined,
          resourceCount: resourceTypes.length,
        },
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Execute multi-locale translation registration (register existing translations without re-translating)
   */
  private async executeMultiLocaleTranslationRegistration(
    admin: AdminApiContextWithoutRest,
    shop: string,
    targetLocales: string[],
    operationId: string,
    resourceTypes?: TranslatableResourceType[]
  ): Promise<void> {
    try {
      // Get existing translated entries for the locale
      await adminOperationsService.updateOperation(operationId, {
        progress: 5,
        data: { phase: 'fetching_entries', message: 'Fetching existing translated entries...' }
      });

      const whereClause: {
        shop: string;
        locale: { in: string[] };
        isTranslated: boolean;
        shouldTranslate?: boolean;
        translatableResource?: {
          resourceType: { in: TranslatableResourceType[] };
        };
      } = {
        shop,
        locale: { in: targetLocales },
        isTranslated: true, // Only get entries that already have translations
      };

      // Add resource type filter if specified
      if (resourceTypes && resourceTypes.length > 0) {
        whereClause.translatableResource = {
          resourceType: { in: resourceTypes }
        };
      }

      // Fixed: Add pagination to prevent memory issues with large datasets
      const allEntries = await this.db.translationEntry.findMany({
        where: whereClause,
        include: {
          translatableResource: true
        },
        take: this.config.maxEntriesPerQuery, // Limit to prevent OOM
      });

      // Filter entries with valid digest and translated content
      const entries = allEntries.filter(entry => {
        if (!entry.digest) return false;
        const translatedValue = entry.translatedValue;
        if (!translatedValue || !translatedValue.trim()) return false;
        return true;
      });

      if (entries.length === 0) {
        await adminOperationsService.updateOperation(operationId, {
          status: AdminOperationStatus.COMPLETED,
          progress: 100,
          data: {
            phase: 'completed',
            message: 'No existing translated entries found for registration',
            completedAt: new Date().toISOString()
          }
        });
        return;
      }

      await adminOperationsService.updateOperation(operationId, {
        progress: 10,
        total: entries.length,
        data: {
          phase: 'registration_phase',
          message: `Starting Shopify registration for ${entries.length} existing translations...`,
          totalEntries: entries.length,
          registrationOnly: true
        }
      });

      // Execute registration phase (10% -> 100%)
      await this.executeRegistrationPhaseForLocalTranslations(
        admin, shop, entries as TranslationEntry[], operationId
      );

      // Mark operation as completed
      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.COMPLETED,
        progress: 100,
        processed: entries.length,
        data: {
          phase: 'completed',
          message: `Successfully registered ${entries.length} existing translations with Shopify`,
          completedAt: new Date().toISOString(),
          registrationOnly: true,
          resourceTypes: resourceTypes || []
        }
      });

    } catch (error) {
      console.error('Local translation registration process error:', error);
      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.FAILED,
        error: error instanceof Error ? error.message : String(error),
        data: { phase: 'failed', error: String(error), registrationOnly: true }
      });
      throw error;
    }
  }

  /**
   * Execute translation process for multiple locales and specific resource types
   */
  private async executeMultiLocaleTranslationProcess(
    admin: AdminApiContextWithoutRest,
    shop: string,
    targetLocales: string[],
    resourceTypes: TranslatableResourceType[],
    operationId: string
  ): Promise<void> {
    try {
      // Get untranslated entries for the specific resource types
      await adminOperationsService.updateOperation(operationId, {
        progress: 5,
        data: { phase: 'fetching_entries', message: 'Fetching translation entries for selected resource types...' }
      });

      // Fixed: Add pagination and handle outdated entries properly
      const allEntries = await this.db.translationEntry.findMany({
        where: {
          shop,
          locale: { in: targetLocales },
          shouldTranslate: true,
          // Fixed: Include both non-translated and outdated entries
          OR: [
            { isTranslated: false },
            { isOutdated: true }
          ],
          translatableResource: {
            resourceType: { in: resourceTypes }
          }
        },
        include: {
          translatableResource: true
        },
        take: this.config.maxEntriesPerQuery, // Limit to prevent OOM
      });

      // Filter entries with valid digest and content
      const entries = allEntries.filter(entry => {
        if (!entry.digest) return false;
        const contentToTranslate = entry.originalValue || entry.value;
        if (!contentToTranslate || !contentToTranslate.trim()) return false;
        return true;
      });

      if (entries.length === 0) {
        await adminOperationsService.updateOperation(operationId, {
          status: AdminOperationStatus.COMPLETED,
          progress: 100,
          data: {
            phase: 'completed',
            message: 'No valid entries found for translation in selected resource types',
            completedAt: new Date().toISOString()
          }
        });
        return;
      }

      await adminOperationsService.updateOperation(operationId, {
        progress: 10,
        total: entries.length,
        data: {
          phase: 'translation_phase',
          message: `Starting AI translation for ${entries.length} entries in ${resourceTypes.length} resource types across ${targetLocales.length} locale(s)...`,
          totalEntries: entries.length,
          selectedResourceTypes: resourceTypes.length,
          targetLocales
        }
      });

      // Phase 1: AI Translation and Database Updates (10% -> 50%)
      const translatedEntries = await this.executeTranslationPhase(
        admin, shop, entries as TranslationEntry[], operationId
      );

      // Phase 2: Shopify Registration (50% -> 100%)
      await this.executeRegistrationPhase(
        admin, shop, translatedEntries, operationId
      );

      // Mark operation as completed
      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.COMPLETED,
        progress: 100,
        processed: translatedEntries.length,
        data: {
          phase: 'completed',
          message: `Successfully processed ${translatedEntries.length} translations for ${resourceTypes.length} selected resource types`,
          completedAt: new Date().toISOString(),
          resourceTypes
        }
      });

      // Handle operation completion events (Flow triggers, notifications, etc.)
      try {
        const operation = await adminOperationsService.getOperation(operationId);
        if (operation) {
          await OperationCompletionHandler.handleOperationCompletion(admin, shop, operation, {
            totalEntries: translatedEntries.length,
            processedEntries: translatedEntries.length,
            completedAt: new Date().toISOString()
          });
        }
      } catch (completionError) {
        console.error('Failed to handle operation completion:', completionError);
        // Don't throw - this should not break the main operation
      }

    } catch (error) {
      console.error('Selective translation process error:', error);
      await adminOperationsService.updateOperation(operationId, {
        status: AdminOperationStatus.FAILED,
        error: error instanceof Error ? error.message : String(error),
        data: { phase: 'failed', error: String(error) }
      });
      throw error;
    }
  }

  /**
   * Get translation entries with filtering and pagination
   */
  async getTranslationEntries(shop: string, options: {
    locale?: string;
    resourceType?: TranslatableResourceType;
    translationStatus?: string;
    contentType?: string;
    search?: string;
    page?: number;
    limit?: number;
    excludePrimaryLocale?: boolean;
    primaryLocale?: string;
  }) {
    try {
      const {
        locale,
        resourceType,
        translationStatus,
        contentType,
        search,
        page = 1,
        limit = 50,
        excludePrimaryLocale = false,
        primaryLocale,
      } = options;

      const skip = (page - 1) * limit;

      // Build where clause - using Prisma's generated types would be ideal but they're complex
      // So we use a more flexible type here
      const where: Record<string, unknown> = { shop };

      if (locale) {
        where.locale = locale;
      } else if (excludePrimaryLocale && primaryLocale) {
        where.locale = { not: primaryLocale };
      }

      if (search) {
        where.OR = [
          { key: { contains: search, mode: 'insensitive' } },
          { value: { contains: search, mode: 'insensitive' } },
          { originalValue: { contains: search, mode: 'insensitive' } },
          { translatedValue: { contains: search, mode: 'insensitive' } },
        ];
      }

      if (translationStatus === 'needs_translation') {
        where.shouldTranslate = true;
        where.isTranslated = false;
      } else if (translationStatus === 'translated') {
        where.isTranslated = true;
      } else if (translationStatus === 'not_translatable') {
        where.shouldTranslate = false;
      } else if (translationStatus === 'outdated') {
        where.isOutdated = true;
      }

      if (contentType) {
        where.contentType = contentType;
      }

      // Add resource type filter through relation
      if (resourceType) {
        where.translatableResource = {
          resourceType,
        };
      }

      const [entries, total] = await Promise.all([
        this.db.translationEntry.findMany({
          where,
          skip,
          take: limit,
          orderBy: [
            { updatedAt: 'desc' },
            { id: 'desc' }, // Secondary sort for consistency
          ],
          select: {
            id: true,
            locale: true,
            key: true,
            value: true,
            originalValue: true,
            translatedValue: true,
            shouldTranslate: true,
            isTranslated: true,
            isOutdated: true,
            isRegistered: true,
            registrationAttempts: true,
            lastRegistrationError: true,
            contentType: true,
            createdAt: true,
            updatedAt: true,
            translatableResource: {
              select: {
                resourceType: true,
                resourceId: true,
              },
            },
          },
        }),
        this.db.translationEntry.count({ where }),
      ]);

      return {
        entries: entries.map(entry => ({
          id: entry.id,
          locale: entry.locale,
          key: entry.key,
          value: entry.value,
          originalValue: entry.originalValue,
          translatedValue: entry.translatedValue,
          shouldTranslate: entry.shouldTranslate,
          isTranslated: entry.isTranslated,
          isOutdated: entry.isOutdated,
          isRegistered: entry.isRegistered,
          registrationAttempts: entry.registrationAttempts,
          lastRegistrationError: entry.lastRegistrationError,
          contentType: entry.contentType,
          resourceType: entry.translatableResource.resourceType,
          resourceId: entry.translatableResource.resourceId,
          createdAt: entry.createdAt.toISOString(),
          updatedAt: entry.updatedAt.toISOString(),
        })),
        total,
      };
    } catch (error) {
      console.error('Error getting translation entries:', error);
      throw error;
    }
  }

  /**
   * Bulk update translation entries
   */
  async bulkUpdateEntries(shop: string, options: {
    entryIds: string[];
    operation: 'mark_translatable' | 'mark_untranslatable' | 'approve_translation' | 'reset_translation' | 'mark_outdated' | 'mark_current';
  }) {
    try {
      const { entryIds, operation } = options;

      let updateData: {
        shouldTranslate?: boolean;
        isTranslated?: boolean;
        isOutdated?: boolean;
        translatedValue?: string | null;
      } = {};

      switch (operation) {
        case 'mark_translatable':
          updateData = { shouldTranslate: true };
          break;
        case 'mark_untranslatable':
          updateData = { shouldTranslate: false };
          break;
        case 'approve_translation':
          updateData = { isTranslated: true, isOutdated: false };
          break;
        case 'reset_translation':
          updateData = {
            isTranslated: false,
            translatedValue: null,
            isOutdated: false,
          };
          break;
        case 'mark_outdated':
          // Fixed: When marking as outdated, keep isTranslated status if translation exists
          // This allows us to preserve the translated value while indicating it needs update
          updateData = {
            isOutdated: true,
            // Don't change isTranslated - preserve existing translation status
          };
          break;
        case 'mark_current':
          updateData = { isOutdated: false };
          break;
        default:
          throw new Error(`Unknown operation: ${operation}`);
      }

      const result = await this.db.translationEntry.updateMany({
        where: {
          shop,
          id: { in: entryIds },
        },
        data: updateData,
      });

      return {
        success: true,
        updatedCount: result.count,
        message: `Successfully updated ${result.count} entries`,
      };
    } catch (error) {
      console.error('Error bulk updating entries:', error);
      return {
        success: false,
        updatedCount: 0,
        message: `Failed to update entries: ${error}`,
      };
    }
  }

  /**
   * Reset translation entries to their default shouldTranslate status
   */
  async resetToDefaultTranslatableStatus(shop: string, entryIds: string[]): Promise<{ success: boolean; updatedCount: number; message: string }> {
    try {
      let updatedCount = 0;

      await this.db.$transaction(async (tx) => {
        for (const entryId of entryIds) {
          // Get the entry with its translatable resource
          const entry = await tx.translationEntry.findUnique({
            where: { id: entryId, shop },
            include: { translatableResource: true }
          });

          if (!entry) continue;

          // Determine the default shouldTranslate status based on current rules
          const contentItem: TranslatableContentItem = {
            key: entry.key,
            value: entry.originalValue || '',
            digest: '', // Not needed for shouldContentBeTranslated check
            locale: entry.locale,
            type: entry.contentType || 'STRING'
          };

          const defaultShouldTranslate = this.shouldContentBeTranslated(
            contentItem,
            entry.translatableResource.resourceType as TranslatableResourceType
          );

          // Only update if the current status differs from the default
          if (entry.shouldTranslate !== defaultShouldTranslate) {
            await tx.translationEntry.update({
              where: { id: entryId },
              data: {
                shouldTranslate: defaultShouldTranslate,
                updatedAt: new Date()
              }
            });
            updatedCount++;
          }
        }
      });

      return {
        success: true,
        updatedCount,
        message: `Successfully reset ${updatedCount} entries to their default translatable status`
      };
    } catch (error) {
      console.error('Error resetting to default translatable status:', error);
      return {
        success: false,
        updatedCount: 0,
        message: `Failed to reset entries: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  /**
   * Update a single translation entry and register with Shopify
   */
  async updateTranslationEntry(shop: string, entryId: string, updates: {
    translatedValue?: string;
    shouldTranslate?: boolean;
  }, admin?: AdminApiContextWithoutRest) {
    try {
      const updateData: {
        shouldTranslate?: boolean;
        translatedValue?: string;
        isTranslated?: boolean;
        isOutdated?: boolean;
        updatedAt?: Date;
        registrationAttempts?: number;
        lastRegistrationError?: string | null;
        isRegistered?: boolean;
      } = {};

      if (updates.translatedValue !== undefined) {
        updateData.translatedValue = updates.translatedValue;
        updateData.isTranslated = true;
        updateData.isOutdated = false; // Reset outdated flag when translation is updated
        // Reset registration attempts when translation value is updated
        updateData.registrationAttempts = 0;
        updateData.lastRegistrationError = null;
        updateData.isRegistered = false; // Mark as not registered since it's a new translation
      }

      if (updates.shouldTranslate !== undefined) {
        updateData.shouldTranslate = updates.shouldTranslate;
      }

      // First, get the current entry to access resource information
      const currentEntry = await this.db.translationEntry.findUnique({
        where: { id: entryId, shop },
        include: { translatableResource: true }
      });

      if (!currentEntry) {
        return {
          success: false,
          message: 'Translation entry not found',
        };
      }

      // Update the local database
      const result = await this.db.translationEntry.update({
        where: {
          id: entryId,
          shop,
        },
        data: updateData,
      });

      // If we have a translated value and admin context, register with Shopify
      if (updates.translatedValue !== undefined && admin) {
        try {
          const response = await GraphQL.execute<RegisterTranslationsMutation, RegisterTranslationsMutationVariables>(
            admin,
            REGISTER_TRANSLATIONS,
            {
              variables: {
                resourceId: currentEntry.translatableResource.resourceId,
                translations: [{
                  key: currentEntry.key,
                  locale: currentEntry.locale,
                  value: updates.translatedValue,
                  translatableContentDigest: currentEntry.digest
                }]
              }
            }
          );

          const hasErrors = response?.translationsRegister?.userErrors && response.translationsRegister.userErrors.length > 0;
          const registrationSuccess = !hasErrors;

          if (hasErrors) {
            const errors = response.translationsRegister?.userErrors;
            console.error('Shopify translation registration failed:', errors);
          }

          // Update registration status
          await this.updateTranslationEntryRegistrationStatus(
            entryId,
            shop,
            registrationSuccess,
            hasErrors ? response.translationsRegister?.userErrors : undefined
          );
        } catch (shopifyError) {
          console.error('Error registering translation with Shopify:', shopifyError);

          // Update registration status for failed registration
          await this.updateTranslationEntryRegistrationStatus(
            entryId,
            shop,
            false,
            { error: shopifyError instanceof Error ? shopifyError.message : String(shopifyError) }
          );
        }
      }

      return {
        success: true,
        message: 'Translation entry updated successfully' + (admin && updates.translatedValue ? ' and registered with Shopify' : ''),
        entry: result,
      };
    } catch (error) {
      console.error('Error updating translation entry:', error);
      return {
        success: false,
        message: `Failed to update entry: ${error}`,
      };
    }
  }

  /**
   * Process bulk translatable resources from bulk operation results
   * Handles both main resources and their nested translatable resources
   */
  async processBulkSyncResults(
    shop: string,
    translatableResources: BulkTranslatableResource[],
    operationData: {
      currentResourceType?: TranslatableResourceType;
      resourceTypes?: TranslatableResourceType[];
      allResourceTypes?: TranslatableResourceType[];
      currentResourceTypeIndex?: number;
      totalResourceTypes?: number;
      primaryLocale?: string;
      shopLocales?: Array<{ locale: string; primary: boolean }>;
      targetLocales?: string[];
      markExistingAsOutdated?: boolean;
      operationId?: string;
    },
    admin?: AdminApiContextWithoutRest
  ): Promise<number> {
    let processedCount = 0;
    const totalResources = translatableResources.length;

    // Get the current resource type from the new metadata structure
    let resourceType = operationData.currentResourceType;

    // If not found, try to get it from the sequential processing structure
    if (!resourceType && operationData.allResourceTypes && operationData.currentResourceTypeIndex !== undefined) {
      resourceType = operationData.allResourceTypes[operationData.currentResourceTypeIndex];
    }

    // Fallback to first resource type if still not found
    if (!resourceType && operationData.resourceTypes?.[0]) {
      resourceType = operationData.resourceTypes[0];
    }

    if (!resourceType) {
      throw new Error('No resource type found in operation data');
    }

    try {

      // Pre-fetch metaobject types if processing metaobjects and admin context is available
      if (resourceType === TranslatableResourceType.Metaobject && admin) {
        const metaobjectIds = translatableResources.map(resource => resource.resourceId);
        await this.fetchMetaobjectTypes(admin, metaobjectIds);
      }

      // Process resources individually without transactions to avoid timeout issues
      // Use direct database operations with error handling for consistency
      for (let i = 0; i < translatableResources.length; i++) {
        const resource = translatableResources[i];
        const resourceStartTime = Date.now();

        try {
          // Process main resource without transaction wrapper
          await this.upsertTranslatableResourceWithTranslations(
            shop,
            resource,
            resourceType,
            operationData.primaryLocale,
            operationData.shopLocales || [],
            operationData.markExistingAsOutdated || false,
            operationData.targetLocales
          );

          processedCount++;
        } catch (error) {
          const resourceDuration = Date.now() - resourceStartTime;
          console.error(`Resource processing failed after ${resourceDuration}ms for resource ${i + 1}/${translatableResources.length} (${resource.resourceId}):`, error);

          // Continue processing other resources instead of failing the entire batch
          continue;
        }


      }

    } catch (error) {
      console.error('Error processing bulk translatable resources:', error);
      throw this.createContextualError(
        'Failed to process bulk translatable resources',
        {
          operation: 'processBulkTranslatableResources',
          shop,
          resourceType: resourceType,
          resourceCount: totalResources,
          operationId: operationData.operationId
        },
        error instanceof Error ? error : new Error(String(error))
      );
    }

    return processedCount;
  }

  /**
   * Upsert translatable resource with existing translations
   * Handles both translatableContent and existing translations from GraphQL response
   */
  private async upsertTranslatableResourceWithTranslations(
    shop: string,
    resource: BulkTranslatableResource,
    resourceType: TranslatableResourceType,
    primaryLocale?: string,
    shopLocales: Array<{ locale: string; primary: boolean }> = [],
    markExistingAsOutdated: boolean = false,
    targetLocales?: string[]
  ): Promise<void> {
    try {
      // Upsert the translatable resource first
      const translatableResource = await this.db.translatableResource.upsert({
        where: {
          shop_resourceId: {
            shop,
            resourceId: resource.resourceId
          }
        },
        update: {
          updatedAt: new Date()
        },
        create: {
          shop,
          resourceId: resource.resourceId,
          resourceType,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      });

      // Process translatable content and existing translations
      if (resource.translatableContent && Array.isArray(resource.translatableContent)) {
        for (const content of resource.translatableContent) {
          // Find primary content (usually the source content)
          const isPrimaryContent = content.locale === primaryLocale;

          if (isPrimaryContent) {
            // Process only the target locales (not all shop locales)
            const localestoProcess = targetLocales
              ? shopLocales.filter(locale => targetLocales.includes(locale.locale))
              : shopLocales.filter(locale => !locale.primary);

            for (const shopLocale of localestoProcess) {
              const localeKey = shopLocale.locale.replace('-', '_');
              const existingTranslations = resource[`translations_${localeKey}`] || [];

              // Find existing translation for this content key
              const existingTranslation = existingTranslations.find(
                (t: { key: string; value: string; outdated?: boolean; digest?: string }) => t.key === content.key
              );

              // Determine if content should be translated
              const shouldTranslate = this.shouldContentBeTranslated(content, resourceType, resource.resourceId);

              // Upsert translation entry directly without transaction
              await this.upsertTranslationEntry(
                shop,
                translatableResource.id,
                content,
                shopLocale.locale,
                resourceType,
                existingTranslation,
                shouldTranslate,
                markExistingAsOutdated
              );
            }
          }
        }
      }
    } catch (error) {
      console.error('Error upserting translatable resource with translations:', error);
      throw error;
    }
  }

  /**
   * Upsert translation entry with existing translation awareness
   */
  private async upsertTranslationEntry(
    shop: string,
    translatableResourceId: string,
    content: TranslatableContentItem,
    targetLocale: string,
    resourceType: TranslatableResourceType,
    existingTranslation?: { key: string; value: string; outdated?: boolean; digest?: string },
    shouldTranslate: boolean = true,
    markExistingAsOutdated: boolean = false
  ): Promise<void> {
    try {
      // First, check if there's an existing database entry
      const existingDbEntry = await this.db.translationEntry.findUnique({
        where: {
          translatableResourceId_locale_key: {
            translatableResourceId,
            locale: targetLocale,
            key: content.key
          }
        }
      });

      // Determine the current value and translation status
      let translatedValue = '';
      let isTranslated = false;
      let isOutdated = false;
      let isRegistered = false; // Initialize isRegistered flag

      // Check for existing translation from Shopify API
      if (existingTranslation && existingTranslation.value) {
        translatedValue = existingTranslation.value;
        isTranslated = true;
        isRegistered = true; // Mark as registered since it came from Shopify

        // Check if user wants to mark existing translations as outdated
        if (markExistingAsOutdated) {
          isOutdated = true;
          isTranslated = false; // Needs retranslation
          // Keep isRegistered as true - it's still registered in Shopify
        } else {
          // Check if content digest changed (content was updated)
          isOutdated = existingTranslation.outdated || false;
          if (content.digest && existingTranslation.digest && content.digest !== existingTranslation.digest) {
            isOutdated = true;
            isTranslated = false; // Needs retranslation
            // Keep isRegistered as true - it's still registered in Shopify
          }
        }
      }
      // Check for existing database entry
      else if (existingDbEntry) {
        // Preserve the existing translated value from database
        translatedValue = existingDbEntry.translatedValue || '';
        // Preserve existing registration status
        isRegistered = existingDbEntry.isRegistered || false;

        // If there's a translated value in the database
        if (existingDbEntry.isTranslated && existingDbEntry.translatedValue) {
          if (markExistingAsOutdated) {
            // Mark as outdated but preserve the translated value
            isOutdated = true;
            isTranslated = false; // Needs retranslation
            // Preserve existing isRegistered status
          } else {
            // Keep the existing translation status
            isTranslated = existingDbEntry.isTranslated;
            isOutdated = existingDbEntry.isOutdated;

            // Check if content digest changed (content was updated)
            if (content.digest && existingDbEntry.digest && content.digest !== existingDbEntry.digest) {
              isOutdated = true;
              isTranslated = false; // Needs retranslation
              // Preserve existing isRegistered status
            }
          }
        } else {
          // No translation exists yet, keep defaults
          isTranslated = false;
          isOutdated = false;
          // isRegistered stays as it was (could be false or from existingDbEntry)
        }
      }

      await this.db.translationEntry.upsert({
        where: {
          translatableResourceId_locale_key: {
            translatableResourceId,
            locale: targetLocale,
            key: content.key
          }
        },
        update: {
          originalValue: content.value || '',
          translatedValue: translatedValue || null,
          digest: content.digest || '',
          contentType: content.type,
          shouldTranslate,
          isTranslated,
          isOutdated,
          isRegistered,
          updatedAt: new Date()
        },
        create: {
          shop,
          translatableResourceId,
          key: content.key,
          locale: targetLocale,
          originalValue: content.value || '',
          translatedValue: translatedValue || null,
          digest: content.digest || '',
          contentType: content.type,
          shouldTranslate,
          isTranslated,
          isOutdated,
          isRegistered,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      });
    } catch (error) {
      console.error('Error upserting translation entry:', error);
      throw error;
    }
  }

  /**
   * Mark translations as completed after bulk registration
   */
  async markTranslationsAsCompleted(
    shop: string,
    operationData: { locale: string; entryIds?: string[] }
  ): Promise<void> {
    try {
      const whereClause: {
        shop: string;
        locale: string;
        isTranslated: boolean;
        id?: { in: string[] };
      } = {
        shop,
        locale: operationData.locale,
        isTranslated: false
      };

      if (operationData.entryIds && operationData.entryIds.length > 0) {
        whereClause.id = { in: operationData.entryIds };
      }

      await this.db.translationEntry.updateMany({
        where: whereClause,
        data: {
          isTranslated: true,
          updatedAt: new Date()
        }
      });
    } catch (error) {
      console.error('Error marking translations as completed:', error);
      throw error;
    }
  }

  /**
   * Sync all translatable resources from Shopify using bulk operations
   * Handles multiple resource types by splitting into multiple operations if needed (max 5 per operation)
   */
  async syncAllResourceTypes(
    admin: AdminApiContextWithoutRest,
    shop: string,
    resourceTypes: TranslatableResourceType[],
    markExistingAsOutdated: boolean = false,
    targetLocale?: string,
    source: 'flow' | 'manual' = 'manual',
    initiatedBy?: string
  ): Promise<{ operationId: string; totalResourceTypes: number }> {
    try {
      if (resourceTypes.length === 0) {
        throw new Error('No resource types provided');
      }

      // Get shop locales first
      const localesResponse = await GraphQL.execute<GetShopLocalesQuery>(admin, GET_SHOP_LOCALES, {
        variables: { published: true }
      });

      const shopLocales = localesResponse?.shopLocales || [];
      const primaryLocale = shopLocales.find((locale: { locale: string; primary: boolean }) => locale.primary)?.locale;

      if (!primaryLocale) {
        throw new Error('No primary locale found');
      }

      // Get target locales (excluding primary)
      // Check for empty string as well, since FormData can send empty strings
      const targetLocales = targetLocale && targetLocale.trim() !== ''
        ? [targetLocale] // Use specific target locale if provided
        : shopLocales
          .filter((locale) => !locale.primary)
          .map((locale) => locale.locale);

      // Always use single operation approach - process resource types sequentially within one operation
      return await this.syncResourceTypesSingleOperation(
        admin,
        shop,
        resourceTypes,
        targetLocales,
        markExistingAsOutdated,
        source,
        initiatedBy,
        primaryLocale,
        shopLocales
      );

    } catch (error) {
      console.error('Error starting sync for all resource types:', error);
      throw error;
    }
  }

  /**
   * Sync resource types using a single operation with sequential processing
   * Processes resource types one by one within the same operation
   */
  private async syncResourceTypesSingleOperation(
    admin: AdminApiContextWithoutRest,
    shop: string,
    resourceTypes: TranslatableResourceType[],
    targetLocales: string[],
    markExistingAsOutdated: boolean,
    source: 'flow' | 'manual',
    initiatedBy: string | undefined,
    primaryLocale: string,
    shopLocales: any[]
  ): Promise<{ operationId: string; totalResourceTypes: number }> {
    // Start with the first resource type
    const firstResourceType = resourceTypes[0];
    const bulkQuery = generateBulkTranslatableResourcesQuery(firstResourceType, targetLocales);

    // Create a single operation that will process all resource types sequentially
    const operation = await ShopifyBulk.query(
      admin,
      shop,
      bulkQuery,
      AdminOperationType.TRANSLATION_SYNC_RESOURCES,
      {
        metadata: {
          description: `Sync translatable resources: ${resourceTypes.join(', ')}`,
          allResourceTypes: resourceTypes,
          currentResourceTypeIndex: 0,
          totalResourceTypes: resourceTypes.length,
          primaryLocale,
          shopLocales,
          targetLocales,
          markExistingAsOutdated,
          source,
          initiatedBy
        }
      }
    );

    return { operationId: operation.id, totalResourceTypes: resourceTypes.length };
  }

  /**
   * Group translation entries by resourceId for sequential processing
   * Validates entries and filters out invalid ones
   */
  private async groupTranslationEntriesByResource(
    entries: Array<{
      id: string;
      key: string;
      digest: string | null;
      locale: string;
      translatedValue: string | null;
      originalValue: string | null;
      value: string | null;
      shouldTranslate: boolean;
      isTranslated: boolean;
      translatableResource: { resourceId: string } | null;
    }>,
    operationId?: string,
    options: { useTranslatedValueOnly?: boolean; logMessage?: string; includeId?: boolean } = {}
  ): Promise<Record<string, Array<{ id?: string; key: string; value: string; locale: string; translatableContentDigest: string }>>> {
    const { useTranslatedValueOnly = false, logMessage = 'Translation validation completed', includeId = false } = options;

    const validationStats = {
      processed: 0,
      skippedNoDigest: 0,
      skippedEmptyValue: 0,
      skippedNoResource: 0,
      skippedDuplicate: 0,
      grouped: 0
    };

    // Track duplicates: resourceId + key + locale combination should be unique
    const seenEntries = new Set<string>();

    const result = entries.reduce((acc, entry) => {
      validationStats.processed++;

      // Validate digest
      if (!entry.digest) {
        validationStats.skippedNoDigest++;
        return acc;
      }

      // Validate translation value based on mode
      let translationValue: string;
      if (useTranslatedValueOnly) {
        // For registration: only use translatedValue, no fallback
        if (!entry.translatedValue) {
          validationStats.skippedEmptyValue++;
          return acc;
        }
        translationValue = entry.translatedValue;
      } else {
        // For general use: use fallback chain
        translationValue = entry.translatedValue || entry.originalValue || entry.value || '';
        if (!translationValue.trim()) {
          validationStats.skippedEmptyValue++;
          return acc;
        }
      }

      // Validate resource
      const resourceId = entry.translatableResource?.resourceId;
      if (!resourceId) {
        validationStats.skippedNoResource++;
        return acc;
      }

      // Check for duplicates (resourceId + key + locale should be unique)
      const entryKey = `${resourceId}:${entry.key}:${entry.locale}`;
      if (seenEntries.has(entryKey)) {
        validationStats.skippedDuplicate++;
        return acc;
      }
      seenEntries.add(entryKey);

      // Initialize resource array if needed
      if (!acc[resourceId]) {
        acc[resourceId] = [];
      }

      // Add valid translation entry
      const translationEntry: {
        id?: string;
        key: string;
        value: string;
        locale: string;
        translatableContentDigest: string
      } = {
        key: entry.key,
        value: translationValue,
        locale: entry.locale,
        translatableContentDigest: entry.digest
      };

      // Include id if requested
      if (includeId) {
        translationEntry.id = entry.id;
      }

      acc[resourceId].push(translationEntry);

      validationStats.grouped++;
      return acc;
    }, {} as Record<string, Array<{ id?: string; key: string; value: string; locale: string; translatableContentDigest: string }>>);

    // Log validation summary to operation
    await adminOperationsService.logInfo(operationId, logMessage, {
      totalProcessed: validationStats.processed,
      validEntries: validationStats.grouped,
      resourceGroups: Object.keys(result).length,
      translationsToRegister: Object.values(result).reduce((sum: number, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0),
      skipped: {
        noDigest: validationStats.skippedNoDigest,
        emptyValue: validationStats.skippedEmptyValue,
        noResource: validationStats.skippedNoResource,
        duplicates: validationStats.skippedDuplicate
      }
    });

    return result;
  }

  /**
   * Phase 1: Execute AI translation and database updates (10% -> 50%)
   */
  private async executeTranslationPhase(
    admin: AdminApiContextWithoutRest,
    shop: string,
    entries: TranslationEntry[],
    operationId: string
  ): Promise<TranslationEntry[]> {
    // Get shop locales for language detection
    const shopLocalesResponse = await GraphQL.execute<GetShopLocalesQuery>(admin, GET_SHOP_LOCALES, {
      variables: { published: true },
    });
    const shopLocales = shopLocalesResponse?.shopLocales || [];
    const primaryLocale = shopLocales.find(l => l.primary)?.locale || 'en';

    // Check if AI translation is configured
    const isAIConfigured = await aiTranslationService.isConfigured(shop);

    const translatedEntries: TranslationEntry[] = [];
    const progressStart = 10;
    const progressEnd = 50;
    const progressRange = progressEnd - progressStart;

    // Check translation provider
    const settings = await getShopSettings(shop);
    const isAzureProvider = settings?.translation?.provider === 'azure';

    if (isAIConfigured && isAzureProvider) {
      await this.executeAzureMultiLanguageTranslation(
        entries,
        operationId,
        primaryLocale,
        settings,
        translatedEntries,
        progressStart,
        progressRange,
        shop
      );
    } else {
      await this.executeIndividualTranslation(
        entries,
        operationId,
        primaryLocale,
        isAIConfigured,
        shop,
        translatedEntries,
        progressStart,
        progressRange
      );
    }

    return translatedEntries;
  }

  /**
   * Execute Azure multi-language translation with dynamic batch sizing
   */
  private async executeAzureMultiLanguageTranslation(
    entries: TranslationEntry[],
    operationId: string,
    primaryLocale: string,
    settings: any,
    translatedEntries: TranslationEntry[],
    progressStart: number,
    progressRange: number,
    shop: string
  ): Promise<void> {
    const { default: azureTranslationService } = await import("./azure-translation.server");

    // Initialize Azure Translation service with shop settings
    if (settings?.translation?.config) {
      const config = settings.translation.config;
      azureTranslationService.initialize(
        config.subscriptionKey,
        config.region,
        config.endpoint,
        config.subscriptionKeySecondary,
        config.tier
      );
    }

    // Group entries by original text
    const textGroups = new Map<string, TranslationEntry[]>();
    const richTextEntries: TranslationEntry[] = [];
    const nonTranslatableEntries: TranslationEntry[] = [];

    // First pass: group entries and separate Rich Text
    entries.forEach(entry => {
      if (entry.shouldTranslate && entry.originalValue) {
        // Check if this is Rich Text JSON that needs special handling
        if (this.isRichTextJson(entry.originalValue, entry.contentType)) {
          // Rich Text needs individual processing, not batch
          richTextEntries.push(entry);
        } else {
          // Regular text can be batched
          const originalText = entry.originalValue;
          if (!textGroups.has(originalText)) {
            textGroups.set(originalText, []);
          }
          textGroups.get(originalText)!.push(entry);
        }
      } else {
        // Collect non-translatable entries for processing
        nonTranslatableEntries.push(entry);
      }
    });

    // Process non-translatable entries
    await this.processNonTranslatableEntries(nonTranslatableEntries, translatedEntries);

    const uniqueTexts = Array.from(textGroups.keys());
    const sourceLanguage = primaryLocale.split('-')[0];

    // Get all target languages to calculate optimal batch size
    const allTargetLanguages = new Set<string>();
    uniqueTexts.forEach(text => {
      textGroups.get(text)!.forEach(entry => {
        allTargetLanguages.add(entry.locale.split('-')[0]);
      });
    });

    // Calculate optimal batch size based on Azure tier and target language count
    const targetLanguageCount = allTargetLanguages.size;
    const batchSize = this.calculateOptimalAzureBatchSize(targetLanguageCount, settings?.translation?.config?.tier);

    // Log batch sizing information to the operation
    await adminOperationsService.updateOperation(operationId, {
      data: {
        phase: 'translation_phase',
        message: `Starting Azure multi-language translation with dynamic batch sizing`,
        batchInfo: `Dynamic batch size: ${batchSize} texts per batch`,
        batchSizingDetails: {
          azureTier: settings?.translation?.config?.tier || AzureTier.S1,
          targetLanguageCount,
          calculatedBatchSize: batchSize,
          totalTexts: uniqueTexts.length,
          estimatedBatches: Math.ceil(uniqueTexts.length / batchSize)
        }
      }
    });

    // Process translation batches for regular text
    await this.processAzureTranslationBatches(
      uniqueTexts,
      textGroups,
      sourceLanguage,
      Array.from(allTargetLanguages),
      batchSize,
      operationId,
      translatedEntries,
      progressStart,
      progressRange
    );

    // Process Rich Text entries separately (they can't be batched due to JSON structure)
    await this.processRichTextEntries(
      richTextEntries,
      sourceLanguage,
      operationId,
      translatedEntries,
      progressStart + progressRange * 0.8, // Use last 20% of progress for Rich Text
      progressRange * 0.2,
      shop
    );

    // Log completion of Azure multi-language translation with batch sizing results
    await adminOperationsService.updateOperation(operationId, {
      data: {
        phase: 'translation_phase',
        message: `Azure multi-language translation completed successfully`,
        batchInfo: `Final batch sizing results`,
        batchSizingResults: {
          azureTier: settings?.translation?.config?.tier || AzureTier.S1,
          targetLanguageCount,
          batchSizeUsed: batchSize,
          totalTextsProcessed: uniqueTexts.length,
          richTextProcessed: richTextEntries.length,
          totalBatchesProcessed: Math.ceil(uniqueTexts.length / batchSize),
          translationsCompleted: translatedEntries.length
        }
      }
    });
  }

  /**
   * Process non-translatable entries (entries that don't need translation)
   */
  private async processNonTranslatableEntries(
    nonTranslatableEntries: TranslationEntry[],
    translatedEntries: TranslationEntry[]
  ): Promise<void> {
    for (const entry of nonTranslatableEntries) {
      const translatedValue = entry.originalValue || entry.value || '';

      // Update database for non-translatable entries
      await this.updateTranslationEntryValue(entry.id, translatedValue);

      translatedEntries.push({
        ...entry,
        translatedValue,
        isTranslated: true
      });
    }
  }

  /**
   * Process Rich Text entries that need special JSON translation
   * Rich Text can't be batched because we need to parse JSON, extract text, translate, and rebuild
   */
  private async processRichTextEntries(
    richTextEntries: TranslationEntry[],
    sourceLanguage: string,
    operationId: string,
    translatedEntries: TranslationEntry[],
    progressStart: number,
    progressRange: number,
    shop: string
  ): Promise<void> {
    if (richTextEntries.length === 0) return;

    for (let i = 0; i < richTextEntries.length; i++) {
      // Check if operation has been cancelled
      const isCancelled = await adminOperationsService.isOperationCancelled(operationId);
      if (isCancelled) {
        throw new Error('Operation was cancelled by user');
      }

      const entry = richTextEntries[i];

      try {
        // Translate Rich Text JSON
        const targetLanguage = entry.locale.split('-')[0];
        const translatedJson = await this.translateRichTextJson(
          entry.originalValue!,
          sourceLanguage,
          targetLanguage,
          shop // Use the correct shop parameter
        );

        // Update database with translated JSON
        await this.updateTranslationEntryValue(entry.id, translatedJson, true);

        translatedEntries.push({
          ...entry,
          translatedValue: translatedJson,
          isTranslated: true
        });

        // Update progress
        const progress = progressStart + Math.round((i + 1) / richTextEntries.length * progressRange);
        await adminOperationsService.updateOperation(operationId, {
          progress,
          data: {
            phase: 'translation_phase',
            message: `Processing Rich Text entries... (${i + 1}/${richTextEntries.length})`,
            currentEntry: entry.key
          }
        });
      } catch (error) {
        console.error(`Rich Text translation failed for entry ${entry.id}:`, error);

        // Fallback: use original value
        const fallbackValue = entry.originalValue || entry.value || '';
        await this.updateTranslationEntryValue(entry.id, fallbackValue);

        translatedEntries.push({
          ...entry,
          translatedValue: fallbackValue,
          isTranslated: false
        });
      }
    }
  }

  /**
   * Process Azure translation batches
   */
  private async processAzureTranslationBatches(
    uniqueTexts: string[],
    textGroups: Map<string, TranslationEntry[]>,
    sourceLanguage: string,
    targetLanguages: string[],
    batchSize: number,
    operationId: string,
    translatedEntries: TranslationEntry[],
    progressStart: number,
    progressRange: number
  ): Promise<void> {
    const { default: azureTranslationService } = await import("./azure-translation.server");

    for (let batchStart = 0; batchStart < uniqueTexts.length; batchStart += batchSize) {
      // Check if operation has been cancelled
      const isCancelled = await adminOperationsService.isOperationCancelled(operationId);
      if (isCancelled) {
        throw new Error('Operation was cancelled by user');
      }

      const batchTexts = uniqueTexts.slice(batchStart, batchStart + batchSize);

      try {
        // Single multi-language API call for entire batch
        const result = await azureTranslationService.translateBatchMultiLanguage({
          texts: batchTexts,
          sourceLanguage,
          targetLanguages,
          contentType: undefined
        });

        // Process results and update database
        await this.processAzureTranslationResults(result, textGroups, translatedEntries);

        // Update progress
        const progress = progressStart + Math.round((batchStart + batchTexts.length) / uniqueTexts.length * progressRange);
        await adminOperationsService.updateOperation(operationId, {
          progress,
          processed: batchStart + batchTexts.length,
          data: {
            phase: 'translation_phase',
            message: `Multi-language batch translation... (${batchStart + batchTexts.length}/${uniqueTexts.length} unique texts)`,
            batchInfo: `${batchTexts.length} texts → ${targetLanguages.length} languages (batch size: ${batchSize})`
          }
        });

      } catch (error) {
        console.error(`Multi-language batch translation failed for batch starting at ${batchStart}:`, error);

        // Fallback: save original values to database for failed batch
        await this.processFailedBatchFallback(batchTexts, textGroups, translatedEntries);
      }
    }
  }

  /**
   * Process Azure translation results and update database
   */
  private async processAzureTranslationResults(
    result: any,
    textGroups: Map<string, TranslationEntry[]>,
    translatedEntries: TranslationEntry[]
  ): Promise<void> {
    for (const textResult of result.translations) {
      const originalText = textResult.originalText;
      const entriesForText = textGroups.get(originalText) || [];

      for (const entry of entriesForText) {
        const targetLang = entry.locale.split('-')[0];
        const translation = textResult.translations.find((t: any) => t.language === targetLang);

        if (translation) {
          // Update database
          await this.updateTranslationEntryValue(entry.id, translation.text, true);

          translatedEntries.push({
            ...entry,
            translatedValue: translation.text
          });
        } else {
          // Fallback to original value if translation not found
          await this.processTranslationFallback(entry, translatedEntries);
        }
      }
    }
  }

  /**
   * Process fallback for failed translation
   */
  private async processTranslationFallback(
    entry: TranslationEntry,
    translatedEntries: TranslationEntry[]
  ): Promise<void> {
    const fallbackValue = entry.originalValue || entry.value || '';

    // Update database with fallback value
    await this.updateTranslationEntryValue(entry.id, fallbackValue, true);

    translatedEntries.push({
      ...entry,
      translatedValue: fallbackValue,
      isTranslated: true
    });
  }

  /**
   * Process fallback for failed batch
   */
  private async processFailedBatchFallback(
    batchTexts: string[],
    textGroups: Map<string, TranslationEntry[]>,
    translatedEntries: TranslationEntry[]
  ): Promise<void> {
    for (const text of batchTexts) {
      const entriesForText = textGroups.get(text) || [];
      for (const entry of entriesForText) {
        const fallbackValue = entry.originalValue || entry.value || '';

        // Update database with fallback value
        await this.updateTranslationEntryValue(entry.id, fallbackValue);

        translatedEntries.push({
          ...entry,
          translatedValue: fallbackValue,
          isTranslated: true
        });
      }
    }
  }

  /**
   * Execute individual translation (DeepL or no AI)
   */
  private async executeIndividualTranslation(
    entries: TranslationEntry[],
    operationId: string,
    primaryLocale: string,
    isAIConfigured: boolean,
    shop: string,
    translatedEntries: TranslationEntry[],
    progressStart: number,
    progressRange: number
  ): Promise<void> {
    for (let i = 0; i < entries.length; i++) {
      // Check if operation has been cancelled
      const isCancelled = await adminOperationsService.isOperationCancelled(operationId);
      if (isCancelled) {
        throw new Error('Operation was cancelled by user');
      }

      const entry = entries[i];
      let translatedValue: string;

      try {
        if (entry.shouldTranslate && entry.originalValue && isAIConfigured) {
          // AI Translation for entries marked as translatable
          const sourceLanguage = primaryLocale.split('-')[0];
          const targetLanguage = entry.locale.split('-')[0];

          // Check if this is Rich Text JSON that needs special handling
          if (this.isRichTextJson(entry.originalValue, entry.contentType)) {
            // Use special Rich Text JSON translation
            translatedValue = await this.translateRichTextJson(
              entry.originalValue,
              sourceLanguage,
              targetLanguage,
              shop
            );
          } else {
            // Regular translation for non-Rich Text content
            const translationResult = await aiTranslationService.translateText({
              text: entry.originalValue,
              sourceLanguage,
              targetLanguage,
              contentType: entry.contentType || undefined,
              shop,
            });
            translatedValue = translationResult.translatedText;
          }
        } else {
          // Use original English value for non-translatable entries or when AI is not configured
          translatedValue = entry.originalValue || entry.value || '';
        }

        // Update database
        await this.updateTranslationEntryValue(entry.id, translatedValue);

        translatedEntries.push({
          ...entry,
          translatedValue
        });

        // Update progress
        const progress = progressStart + Math.round((i + 1) / entries.length * progressRange);
        await adminOperationsService.updateOperation(operationId, {
          progress,
          processed: i + 1,
          data: {
            phase: 'translation_phase',
            message: `Translating entries... (${i + 1}/${entries.length})`,
            currentEntry: entry.key
          }
        });
      } catch (error) {
        console.error(`Translation failed for entry ${entry.id}:`, error);
        // Mark entry as failed but continue with others
        translatedEntries.push({
          ...entry,
          translatedValue: entry.originalValue || entry.value || '',
          isTranslated: false
        });
      }
    }
  }

  /**
   * Helper method to update translation entry with translated value
   */
  private async updateTranslationEntryValue(
    entryId: string,
    translatedValue: string,
    resetRegistrationAttempts: boolean = false
  ): Promise<void> {
    const updateData: any = {
      translatedValue,
      isTranslated: true,
      isOutdated: false, // Reset outdated flag when translation is updated
      updatedAt: new Date(),
    };

    if (resetRegistrationAttempts) {
      updateData.registrationAttempts = 0;
      updateData.lastRegistrationError = null;
      updateData.isRegistered = false;
    }

    try {
      await this.db.translationEntry.update({
        where: { id: entryId },
        data: updateData,
      });
    } catch (err) {
      // Fixed: Properly handle and re-throw errors instead of silently failing
      console.error(`Failed to update translation entry ${entryId}:`, err);
      throw this.createContextualError(
        'Failed to update translation entry',
        {
          operation: 'updateTranslationEntryValue',
          entryCount: 1
        },
        err instanceof Error ? err : new Error(String(err))
      );
    }
  }

  /**
   * Helper method to update translation entry registration status
   */
  private async updateTranslationEntryRegistrationStatus(
    entryId: string,
    shop: string,
    registrationSuccess: boolean,
    errorDetails?: any
  ): Promise<void> {
    try {
      await this.db.translationEntry.update({
        where: { id: entryId, shop },
        data: {
          isRegistered: registrationSuccess,
          registrationAttempts: { increment: 1 },
          lastRegistrationError: errorDetails ? JSON.stringify(errorDetails) : null
        }
      });
    } catch (err) {
      // Fixed: Log error but don't throw to avoid breaking batch operations
      // Registration status updates are non-critical and shouldn't fail entire operations
      console.error(`Failed to update registration status for entry ${entryId}:`, err);
    }
  }

  /**
   * Execute Shopify registration for local translations (10% -> 100%)
   */
  private async executeRegistrationPhaseForLocalTranslations(
    admin: AdminApiContextWithoutRest,
    shop: string,
    translatedEntries: TranslationEntry[],
    operationId: string
  ): Promise<void> {
    // Group entries by resourceId for sequential processing
    const translationsByResource = await this.groupTranslationEntriesForLocalRegistration(
      translatedEntries, operationId
    );

    const resourceIds = Object.keys(translationsByResource);
    const progressStart = 10;
    const progressEnd = 100;
    const progressRange = progressEnd - progressStart;

    // Track cumulative translations processed during registration phase
    let cumulativeTranslationsProcessed = 0;

    for (let i = 0; i < resourceIds.length; i++) {
      // Check if operation has been cancelled
      const isCancelled = await adminOperationsService.isOperationCancelled(operationId);
      if (isCancelled) {
        // Translation registration operation was cancelled - stopping
        throw new Error('Operation was cancelled by user');
      }

      const resourceId = resourceIds[i];
      const translations = translationsByResource[resourceId];

      try {
        // CRITICAL: Register each translation ONE BY ONE - no batching
        for (let j = 0; j < translations.length; j++) {
          const translation = translations[j];

          // Register single translation with Shopify
          const result = await GraphQL.execute<RegisterTranslationsMutation, RegisterTranslationsMutationVariables>(
            admin,
            REGISTER_TRANSLATIONS,
            {
              variables: {
                resourceId,
                translations: [{
                  key: translation.key,
                  locale: translation.locale,
                  value: translation.value,
                  translatableContentDigest: translation.translatableContentDigest
                }]
              }
            }
          );

          // Track registration success/failure for this translation
          const hasErrors = result?.translationsRegister?.userErrors?.length && result.translationsRegister.userErrors.length > 0;
          const registrationSuccess = !hasErrors;

          if (hasErrors) {
            console.error(`Registration error for resource ${resourceId}, key ${translation.key}:`, result.translationsRegister?.userErrors);
          }

          // Update registration status for this translation
          if (translation.id) {
            await this.updateTranslationEntryRegistrationStatus(
              translation.id,
              shop,
              registrationSuccess,
              hasErrors ? result.translationsRegister?.userErrors : undefined
            );
          } else {
            // Fallback to finding the original translation (shouldn't happen with the fix)
            const originalTranslation = translatedEntries.find(t =>
              t.key === translation.key &&
              t.locale === translation.locale &&
              t.translatableResource?.resourceId === resourceId
            );

            if (originalTranslation) {
              await this.updateTranslationEntryRegistrationStatus(
                originalTranslation.id,
                shop,
                registrationSuccess,
                hasErrors ? result.translationsRegister?.userErrors : undefined
              );
            } else {
              console.warn(`Could not find translation entry to update registration status for:`, {
                key: translation.key,
                locale: translation.locale,
                resourceId
              });
            }
          }
        }

        // Update cumulative translations processed
        cumulativeTranslationsProcessed += translations.length;

        // Update progress
        const progress = progressStart + Math.round((i + 1) / resourceIds.length * progressRange);
        await adminOperationsService.updateOperation(operationId, {
          progress,
          processed: cumulativeTranslationsProcessed,
          data: {
            phase: 'registration_phase',
            message: `Registered ${i + 1}/${resourceIds.length} resources with Shopify (${translations.length} translations)`,
            currentResource: resourceId,
            translationsCount: translations.length,
            registrationOnly: true
          }
        });

      } catch (error) {
        console.error(`Failed to register translations for resource ${resourceId}:`, error);
        // Continue with next resource even if this one fails
      }
    }
  }

  /**
   * Group translated entries by resource for local registration phase
   */
  private async groupTranslationEntriesForLocalRegistration(
    entries: TranslationEntry[],
    operationId?: string
  ): Promise<Record<string, Array<{ id: string; key: string; value: string; locale: string; translatableContentDigest: string }>>> {
    const result = entries.reduce((acc, entry) => {
      const resourceId = entry.translatableResource?.resourceId;
      if (!resourceId || !entry.digest || !entry.translatedValue) return acc;

      if (!acc[resourceId]) {
        acc[resourceId] = [];
      }

      acc[resourceId].push({
        id: entry.id,  // Include the id for proper registration tracking
        key: entry.key,
        value: entry.translatedValue,
        locale: entry.locale,
        translatableContentDigest: entry.digest
      });

      return acc;
    }, {} as Record<string, Array<{ id: string; key: string; value: string; locale: string; translatableContentDigest: string }>>);

    if (operationId) {
      await adminOperationsService.logInfo(operationId, 'Local registration grouping completed', {
        totalEntries: entries.length,
        resourceGroups: Object.keys(result).length,
        translationsToRegister: Object.values(result).reduce((sum: number, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0),
        registrationOnly: true
      });
    }

    return result;
  }

  /**
   * Phase 2: Execute Shopify registration via sequential bulk mutations (50% -> 100%)
   */
  private async executeRegistrationPhase(
    admin: AdminApiContextWithoutRest,
    shop: string,
    translatedEntries: TranslationEntry[],
    operationId: string
  ): Promise<void> {
    await adminOperationsService.updateOperation(operationId, {
      progress: 50,
      data: {
        phase: 'registration_phase',
        message: 'Starting Shopify registration...',
        totalEntries: translatedEntries.length,
        entriesWithResource: translatedEntries.filter(e => e.translatableResource?.resourceId).length,
        entriesWithTranslatedValue: translatedEntries.filter(e => e.translatedValue).length,
        entriesWithDigest: translatedEntries.filter(e => e.digest).length
      }
    });

    // Group entries by resourceId for sequential processing
    const translationsByResource = await this.groupTranslationEntriesByResourceForRegistration(
      translatedEntries, operationId
    );

    const resourceIds = Object.keys(translationsByResource);
    const totalTranslationsToRegister = Object.values(translationsByResource).reduce((sum, arr) => sum + arr.length, 0);

    await adminOperationsService.updateOperation(operationId, {
      progress: 52,
      data: {
        phase: 'registration_phase',
        message: `Grouped ${totalTranslationsToRegister} translations across ${resourceIds.length} resources`,
        resourceCount: resourceIds.length,
        translationsToRegister: totalTranslationsToRegister
      }
    });

    const progressStart = 52;
    const progressEnd = 100;
    const progressRange = progressEnd - progressStart;

    // Track cumulative translations processed during registration phase
    let cumulativeTranslationsProcessed = 0;
    const registrationErrors: string[] = [];

    for (let i = 0; i < resourceIds.length; i++) {
      const resourceId = resourceIds[i];
      const translations = translationsByResource[resourceId];

      try {
        // CRITICAL: Register each translation ONE BY ONE - no batching
        for (let j = 0; j < translations.length; j++) {
          const translation = translations[j];

          // Register single translation with Shopify
          const result = await GraphQL.execute<RegisterTranslationsMutation, RegisterTranslationsMutationVariables>(
            admin,
            REGISTER_TRANSLATIONS,
            {
              variables: {
                resourceId,
                translations: [{
                  key: translation.key,
                  locale: translation.locale,
                  value: translation.value,
                  translatableContentDigest: translation.translatableContentDigest
                }]
              }
            }
          );

          // Track registration success/failure for this translation
          const hasErrors = result?.translationsRegister?.userErrors?.length && result.translationsRegister.userErrors.length > 0;
          const registrationSuccess = !hasErrors;

          if (hasErrors) {
            console.error(`Registration error for resource ${resourceId}, key ${translation.key}:`, result.translationsRegister?.userErrors);
          }

          // Update registration status for this translation
          if (translation.id) {
            await this.updateTranslationEntryRegistrationStatus(
              translation.id,
              shop,
              registrationSuccess,
              hasErrors ? result.translationsRegister?.userErrors : undefined
            );
          } else {
            // Fallback to finding the original translation (shouldn't happen with the fix)
            const originalTranslation = translatedEntries.find(t =>
              t.key === translation.key &&
              t.locale === translation.locale &&
              t.translatableResource?.resourceId === resourceId
            );

            if (originalTranslation) {
              await this.updateTranslationEntryRegistrationStatus(
                originalTranslation.id,
                shop,
                registrationSuccess,
                hasErrors ? result.translationsRegister?.userErrors : undefined
              );
            } else {
              console.warn(`Could not find translation entry to update registration status for:`, {
                key: translation.key,
                locale: translation.locale,
                resourceId
              });
            }
          }
        }

        // Update cumulative translations processed
        cumulativeTranslationsProcessed += translations.length;

        // Update progress
        const progress = progressStart + Math.round((i + 1) / resourceIds.length * progressRange);
        await adminOperationsService.updateOperation(operationId, {
          progress,
          processed: cumulativeTranslationsProcessed,
          data: {
            phase: 'registration_phase',
            message: `Registered ${i + 1}/${resourceIds.length} resources with Shopify (${translations.length} translations)`,
            currentResource: resourceId,
            translationsCount: translations.length
          }
        });

      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error(`Failed to register translations for resource ${resourceId}:`, error);
        registrationErrors.push(`Resource ${resourceId}: ${errorMessage}`);

        // Update operation with error
        await adminOperationsService.updateOperation(operationId, {
          data: {
            phase: 'registration_phase',
            message: `Error registering resource ${resourceId}`,
            error: errorMessage,
            registrationErrors: registrationErrors.slice(-5) // Keep last 5 errors
          }
        });
      }
    }

    await adminOperationsService.updateOperation(operationId, {
      progress: 100,
      data: {
        phase: 'registration_completed',
        message: registrationErrors.length > 0
          ? `Registration completed with ${registrationErrors.length} errors. Successfully registered ${cumulativeTranslationsProcessed} translations.`
          : `Successfully registered ${cumulativeTranslationsProcessed} translations.`,
        totalProcessed: cumulativeTranslationsProcessed,
        totalErrors: registrationErrors.length,
        errors: registrationErrors.length > 0 ? registrationErrors.slice(0, 10) : undefined
      }
    });
  }

  /**
   * Group translated entries by resource for registration phase
   */
  private async groupTranslationEntriesByResourceForRegistration(
    entries: TranslationEntry[],
    operationId?: string
  ): Promise<Record<string, Array<{ id?: string; key: string; value: string; locale: string; translatableContentDigest: string }>>> {
    return await this.groupTranslationEntriesByResource(
      entries.map(entry => ({
        id: entry.id,
        key: entry.key,
        digest: entry.digest,
        locale: entry.locale,
        translatedValue: entry.translatedValue,
        originalValue: entry.originalValue,
        value: entry.value,
        shouldTranslate: entry.shouldTranslate,
        isTranslated: entry.isTranslated,
        translatableResource: entry.translatableResource
      })),
      operationId,
      {
        useTranslatedValueOnly: true,
        logMessage: 'Registration grouping completed',
        includeId: true
      }
    );
  }

  /**
   * Delete all translation data for a specific locale, optionally filtered by resource types
   */
  async deleteLanguageData(
    shop: string,
    locale: string,
    resourceTypes?: TranslatableResourceType[]
  ): Promise<{ deletedResources: number; deletedEntries: number }> {
    try {
      // Build the where clause for translation entries
      const entriesWhere: {
        shop: string;
        locale: string;
        translatableResource?: { resourceType?: { in: TranslatableResourceType[] } };
      } = {
        shop,
        locale
      };

      // Add resource type filter if provided
      if (resourceTypes && resourceTypes.length > 0) {
        entriesWhere.translatableResource = {
          resourceType: {
            in: resourceTypes
          }
        };
      }

      // First, get all translation entries that will be deleted
      const entriesToDelete = await this.db.translationEntry.findMany({
        where: entriesWhere,
        select: { id: true, translatableResourceId: true }
      });

      const entryIds = entriesToDelete.map(e => e.id);
      const affectedResourceIds = Array.from(new Set(entriesToDelete.map(e => e.translatableResourceId)));

      // Delete translation entries for the specific locale
      const deletedEntries = await this.db.translationEntry.deleteMany({
        where: {
          id: {
            in: entryIds
          }
        }
      });

      // Check if there are any remaining translation entries for these resources in OTHER locales
      // We only delete resources if they have NO entries in any other locale
      const remainingEntries = await this.db.translationEntry.findMany({
        where: {
          translatableResourceId: {
            in: affectedResourceIds
          },
          locale: {
            not: locale // Only check for entries in OTHER locales
          }
        },
        select: { translatableResourceId: true },
        distinct: ['translatableResourceId']
      });

      const resourcesWithRemainingEntries = new Set(remainingEntries.map(e => e.translatableResourceId));
      const resourceIdsToDelete = affectedResourceIds.filter(id => !resourcesWithRemainingEntries.has(id));

      // Delete translatable resources that have no remaining translation entries
      const deletedResources = await this.db.translatableResource.deleteMany({
        where: {
          id: {
            in: resourceIdsToDelete
          }
        }
      });

      return {
        deletedResources: deletedResources.count,
        deletedEntries: deletedEntries.count
      };
    } catch (error) {
      console.error('Error deleting translation data by locale:', error);
      throw new Error(`Failed to delete translation data for locale ${locale}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Retry registration for failed translations
   */
  async retryFailedRegistrations(
    admin: AdminApiContextWithoutRest,
    shop: string,
    operationId: string,
    options?: {
      maxAttempts?: number;
      forceAll?: boolean;
    }
  ): Promise<void> {
    const { maxAttempts = 3, forceAll = false } = options || {};

    await adminOperationsService.updateOperation(operationId, {
      progress: 0,
      data: {
        phase: 'retry_registration_phase',
        message: 'Starting retry registration for failed translations...',
        totalEntries: 0
      }
    });

    // Find translations that need retry
    const whereClause = forceAll
      ? {
        shop,
        isTranslated: true,
        OR: [
          { isRegistered: false },
          { registrationAttempts: { lt: maxAttempts } }
        ]
      }
      : {
        shop,
        isTranslated: true,
        isRegistered: false,
        registrationAttempts: { lt: maxAttempts }
      };

    // MEMORY OPTIMIZATION: Count first, then process in batches
    const totalCount = await this.db.translationEntry.count({
      where: whereClause
    });

    if (totalCount === 0) {
      await adminOperationsService.updateOperation(operationId, {
        progress: 100,
        status: AdminOperationStatus.COMPLETED,
        data: {
          phase: 'retry_registration_phase',
          message: 'No failed translations found to retry',
          totalEntries: 0,
          processed: 0
        }
      });
      return;
    }

    await adminOperationsService.updateOperation(operationId, {
      data: {
        totalEntries: totalCount,
        message: `Found ${totalCount} translations to retry`
      }
    });

    // Process in batches to prevent memory issues
    const batchSize = 500; // Smaller batch size for safety
    let processedCount = 0;
    let successCount = 0;
    let failureCount = 0;
    let cursor: string | undefined;

    while (processedCount < totalCount) {
      // Fetch a batch of failed translations using cursor pagination
      const batch = await this.db.translationEntry.findMany({
        where: whereClause,
        include: {
          translatableResource: true
        },
        take: batchSize,
        ...(cursor ? {
          cursor: { id: cursor },
          skip: 1
        } : {}),
        orderBy: { id: 'asc' }
      });

      if (batch.length === 0) break;

      // Update cursor for next batch
      cursor = batch[batch.length - 1].id;

      // Group by resource for efficient processing
      const translationsByResource = await this.groupTranslationEntriesByResourceForRegistration(
        batch as TranslationEntry[], operationId
      );

      const resourceIds = Object.keys(translationsByResource);

      for (let i = 0; i < resourceIds.length; i++) {
        const resourceId = resourceIds[i];
        const translations = translationsByResource[resourceId];

        // CRITICAL: Process each translation ONE BY ONE - no batching
        for (let j = 0; j < translations.length; j++) {
          const translation = translations[j];

          try {
            // Register single translation with Shopify
            const result = await GraphQL.execute<RegisterTranslationsMutation, RegisterTranslationsMutationVariables>(
              admin,
              REGISTER_TRANSLATIONS,
              {
                variables: {
                  resourceId,
                  translations: [{
                    key: translation.key,
                    locale: translation.locale,
                    value: translation.value,
                    translatableContentDigest: translation.translatableContentDigest
                  }]
                }
              }
            );

            const hasErrors = result?.translationsRegister?.userErrors && result.translationsRegister.userErrors.length > 0;
            if (hasErrors) {
              throw new Error(`Registration failed: ${JSON.stringify(result?.translationsRegister?.userErrors)}`);
            }

            // Mark as registered
            if (translation.id) {
              await this.db.translationEntry.update({
                where: { id: translation.id },
                data: {
                  isRegistered: true,
                  lastRegistrationError: null,
                  updatedAt: new Date()
                }
              });
              successCount++;
            }
          } catch (error) {
            console.error(`Failed to register translation for resource ${resourceId}, key ${translation.key}:`, error);

            if (translation.id) {
              await this.db.translationEntry.update({
                where: { id: translation.id },
                data: {
                  registrationAttempts: { increment: 1 },
                  lastRegistrationError: error instanceof Error ? error.message : String(error),
                  updatedAt: new Date()
                }
              });
              failureCount++;
            }
          }

          processedCount++;

          // Update progress periodically (every 10 translations)
          if (processedCount % 10 === 0) {
            const progress = Math.round((processedCount / totalCount) * 100);
            await adminOperationsService.updateOperation(operationId, {
              progress,
              data: {
                phase: 'retry_registration_phase',
                message: `Processed ${processedCount}/${totalCount} translations`,
                processed: processedCount,
                successCount,
                failureCount
              }
            });
          }
        }
      }
    }

    // Mark operation as completed
    await adminOperationsService.updateOperation(operationId, {
      progress: 100,
      status: AdminOperationStatus.COMPLETED,
      data: {
        phase: 'retry_registration_phase',
        message: `Retry registration completed. Success: ${successCount}, Failed: ${failureCount}`,
        totalEntries: totalCount,
        processed: processedCount,
        successCount,
        failureCount
      }
    });
  }

  /**
   * Retry registration for failed translations in a specific locale
   */
  async retryFailedRegistrationsForLocale(
    admin: AdminApiContextWithoutRest,
    shop: string,
    locale: string,
    operationId: string,
    options?: {
      maxAttempts?: number;
      forceAll?: boolean;
    }
  ): Promise<void> {
    const { maxAttempts = 3, forceAll = false } = options || {};

    await adminOperationsService.updateOperation(operationId, {
      progress: 0,
      data: {
        phase: 'retry_registration_phase',
        message: `Starting retry registration for failed translations in ${locale}...`,
        totalEntries: 0,
        targetLocale: locale
      }
    });

    // Find translations that need retry for the specific locale
    const whereClause = forceAll
      ? {
        shop,
        locale,
        isTranslated: true,
        OR: [
          { isRegistered: false },
          { registrationAttempts: { lt: maxAttempts } }
        ]
      }
      : {
        shop,
        locale,
        isTranslated: true,
        isRegistered: false,
        registrationAttempts: { lt: maxAttempts }
      };

    // MEMORY OPTIMIZATION: Count first, then process in batches
    const totalCount = await this.db.translationEntry.count({
      where: whereClause
    });

    if (totalCount === 0) {
      await adminOperationsService.updateOperation(operationId, {
        progress: 100,
        status: AdminOperationStatus.COMPLETED,
        data: {
          phase: 'retry_registration_phase',
          message: `No failed translations found to retry for ${locale}`,
          totalEntries: 0,
          processed: 0,
          targetLocale: locale
        }
      });
      return;
    }

    await adminOperationsService.updateOperation(operationId, {
      data: {
        totalEntries: totalCount,
        message: `Found ${totalCount} translations to retry for ${locale}`,
        targetLocale: locale
      }
    });

    // Process in batches to prevent memory issues
    const batchSize = 500; // Smaller batch size for safety
    let processedCount = 0;
    let successCount = 0;
    let failureCount = 0;
    let cursor: string | undefined;

    while (processedCount < totalCount) {
      // Fetch a batch of failed translations using cursor pagination
      const batch = await this.db.translationEntry.findMany({
        where: whereClause,
        include: {
          translatableResource: true
        },
        take: batchSize,
        ...(cursor ? {
          cursor: { id: cursor },
          skip: 1
        } : {}),
        orderBy: { id: 'asc' }
      });

      if (batch.length === 0) break;

      // Update cursor for next batch
      cursor = batch[batch.length - 1].id;

      // Group by resource for efficient processing
      const translationsByResource = await this.groupTranslationEntriesByResourceForRegistration(
        batch as TranslationEntry[], operationId
      );

      const resourceIds = Object.keys(translationsByResource);

      for (let i = 0; i < resourceIds.length; i++) {
        const resourceId = resourceIds[i];
        const translations = translationsByResource[resourceId];

        // CRITICAL: Process each translation ONE BY ONE - no batching
        for (let j = 0; j < translations.length; j++) {
          const translation = translations[j];

          try {
            // Register single translation with Shopify
            const result = await GraphQL.execute<RegisterTranslationsMutation, RegisterTranslationsMutationVariables>(
              admin,
              REGISTER_TRANSLATIONS,
              {
                variables: {
                  resourceId,
                  translations: [{
                    key: translation.key,
                    locale: translation.locale,
                    value: translation.value,
                    translatableContentDigest: translation.translatableContentDigest
                  }]
                }
              }
            );

            const hasErrors = result?.translationsRegister?.userErrors && result.translationsRegister.userErrors.length > 0;
            if (hasErrors) {
              throw new Error(`Registration failed: ${JSON.stringify(result?.translationsRegister?.userErrors)}`);
            }

            // Mark as registered
            if (translation.id) {
              await this.db.translationEntry.update({
                where: { id: translation.id },
                data: {
                  isRegistered: true,
                  lastRegistrationError: null,
                  updatedAt: new Date()
                }
              });
              successCount++;
            }
          } catch (error) {
            console.error(`Failed to register translation for resource ${resourceId}, key ${translation.key}:`, error);

            if (translation.id) {
              await this.db.translationEntry.update({
                where: { id: translation.id },
                data: {
                  registrationAttempts: { increment: 1 },
                  lastRegistrationError: error instanceof Error ? error.message : String(error),
                  updatedAt: new Date()
                }
              });
              failureCount++;
            }
          }

          processedCount++;

          // Update progress periodically (every 10 translations)
          if (processedCount % 10 === 0) {
            const progress = Math.round((processedCount / totalCount) * 100);
            await adminOperationsService.updateOperation(operationId, {
              progress,
              data: {
                phase: 'retry_registration_phase',
                message: `Processed ${processedCount}/${totalCount} translations for ${locale}`,
                processed: processedCount,
                successCount,
                failureCount,
                targetLocale: locale
              }
            });
          }
        }
      }
    }

    // Mark operation as completed
    await adminOperationsService.updateOperation(operationId, {
      progress: 100,
      status: AdminOperationStatus.COMPLETED,
      data: {
        phase: 'retry_registration_phase',
        message: `Retry registration completed. Success: ${successCount}, Failed: ${failureCount}`,
        totalEntries: totalCount,
        processed: processedCount,
        successCount,
        failureCount,
        targetLocale: locale
      }
    });
  }


  /**
   * Get registration statistics for a shop
   */
  async getRegistrationStats(shop: string): Promise<{
    totalTranslated: number;
    registered: number;
    notRegistered: number;
    failedRegistrations: number;
    registrationRate: number;
  }> {
    const stats = await this.db.translationEntry.groupBy({
      by: ['isTranslated', 'isRegistered'],
      where: {
        shop,
        isTranslated: true
      },
      _count: {
        id: true
      }
    });

    const totalTranslated = stats.reduce((sum, stat) => sum + stat._count.id, 0);
    const registered = stats.find(stat => stat.isTranslated && stat.isRegistered)?._count.id || 0;
    const notRegistered = stats.find(stat => stat.isTranslated && !stat.isRegistered)?._count.id || 0;

    // Count failed registrations (have attempts but not registered)
    const failedRegistrations = await this.db.translationEntry.count({
      where: {
        shop,
        isTranslated: true,
        isRegistered: false,
        registrationAttempts: { gt: 0 }
      }
    });

    const registrationRate = totalTranslated > 0 ? (registered / totalTranslated) * 100 : 0;

    return {
      totalTranslated,
      registered,
      notRegistered,
      failedRegistrations,
      registrationRate: Math.round(registrationRate * 100) / 100
    };
  }
}

const translationService = new TranslationService(db);
export default translationService;
