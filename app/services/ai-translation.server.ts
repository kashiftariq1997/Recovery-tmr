import translationProviderManager from './translation-providers.server';
import {
  TranslationProviderType,
  type TranslationRequest as BaseTranslationRequest,
  type TranslationResponse,
  type BatchTranslationRequest as BaseBatchTranslationRequest,
  type BatchTranslationResponse
} from '../types/Translation';
import { getShopSettings } from '../utils.server';

interface TranslationRequest extends BaseTranslationRequest {
  shop?: string;
}

interface BatchTranslationRequest extends BaseBatchTranslationRequest {
  shop?: string;
}

class AITranslationService {
  private providerCache = new Map<string, { provider: any; type: TranslationProviderType; timestamp: number }>();
  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutes cache

  private async getConfiguredProvider(shop?: string): Promise<{ provider: any; type: TranslationProviderType } | null> {
    if (!shop) {
      return null;
    }

    // Check cache first
    const cacheKey = shop;
    const cached = this.providerCache.get(cacheKey);
    const now = Date.now();

    if (cached && (now - cached.timestamp) < this.CACHE_DURATION) {
      // Verify provider is still initialized
      if (cached.provider.isInitialized()) {
        return { provider: cached.provider, type: cached.type };
      }
    }

    // Cache miss or expired - fetch fresh configuration
    const settings = await getShopSettings(shop);

    // Check for translation configuration
    if (settings?.translation?.enabled) {
      const providerType = settings.translation.provider as TranslationProviderType;
      const provider = translationProviderManager.getProvider(providerType);

      if (provider && settings.translation.config) {
        // Initialize the provider with the stored configuration
        await translationProviderManager.initializeProvider(providerType, settings.translation.config);

        if (provider.isInitialized()) {
          // Cache the initialized provider
          this.providerCache.set(cacheKey, {
            provider,
            type: providerType,
            timestamp: now
          });
          return { provider, type: providerType };
        }
      }
    }

    // Fallback to legacy DeepL configuration for backward compatibility
    if (settings?.deepl?.enabled && settings.deepl.apiKey) {
      const provider = translationProviderManager.getProvider(TranslationProviderType.DEEPL);
      if (provider) {
        await translationProviderManager.initializeProvider(TranslationProviderType.DEEPL, {
          apiKey: settings.deepl.apiKey,
          formalityPreference: settings.deepl.formalityPreference,
          preserveFormatting: settings.deepl.preserveFormatting
        });

        if (provider.isInitialized()) {
          // Cache the initialized provider
          this.providerCache.set(cacheKey, {
            provider,
            type: TranslationProviderType.DEEPL,
            timestamp: now
          });
          return { provider, type: TranslationProviderType.DEEPL };
        }
      }
    }

    return null;
  }

  /**
   * Clear the provider cache for a specific shop or all shops
   */
  clearProviderCache(shop?: string): void {
    if (shop) {
      this.providerCache.delete(shop);
    } else {
      this.providerCache.clear();
    }
  }

  async translateText(request: TranslationRequest): Promise<TranslationResponse> {
    const configuredProvider = await this.getConfiguredProvider(request.shop);

    if (!configuredProvider) {
      throw new Error('Translation service not configured. Please configure a translation provider in setup.');
    }

    try {
      const result = await configuredProvider.provider.translateText({
        text: request.text,
        sourceLanguage: request.sourceLanguage,
        targetLanguage: request.targetLanguage,
        contentType: request.contentType,
      });

      return result;
    } catch (error) {
      console.error('Translation error:', error);
      throw new Error(`Translation failed: ${error}`);
    }
  }

  async translateBatch(request: BatchTranslationRequest): Promise<BatchTranslationResponse> {
    const configuredProvider = await this.getConfiguredProvider(request.shop);

    if (!configuredProvider) {
      throw new Error('Translation service not configured. Please configure a translation provider in setup.');
    }

    try {
      const result = await configuredProvider.provider.translateBatch({
        texts: request.texts,
        sourceLanguage: request.sourceLanguage,
        targetLanguage: request.targetLanguage,
        contentType: request.contentType,
      });

      return result;
    } catch (error) {
      console.error('Batch translation error:', error);
      throw new Error(`Batch translation failed: ${error}`);
    }
  }

  async isConfigured(shop?: string): Promise<boolean> {
    const configuredProvider = await this.getConfiguredProvider(shop);
    return configuredProvider !== null;
  }

  async getSupportedLanguages(shop?: string): Promise<string[]> {
    const configuredProvider = await this.getConfiguredProvider(shop);
    if (configuredProvider) {
      return configuredProvider.provider.getSupportedLanguages();
    }

    // Return a default set of common languages if no provider is configured
    return ['en', 'fr', 'es', 'de', 'it', 'pt', 'ru', 'ja', 'ko', 'zh', 'nl', 'pl'];
  }

  async getLanguageName(code: string, shop?: string): Promise<string> {
    const configuredProvider = await this.getConfiguredProvider(shop);
    if (configuredProvider) {
      return configuredProvider.provider.getLanguageName(code);
    }

    // Fallback language names
    const fallbackNames: Record<string, string> = {
      'en': 'English', 'fr': 'French', 'es': 'Spanish', 'de': 'German',
      'it': 'Italian', 'pt': 'Portuguese', 'ru': 'Russian', 'ja': 'Japanese',
      'ko': 'Korean', 'zh': 'Chinese', 'nl': 'Dutch', 'pl': 'Polish'
    };

    return fallbackNames[code.toLowerCase()] || code.toUpperCase();
  }

  async getProviderInfo(shop?: string): Promise<{ type: TranslationProviderType; name: string; description: string } | null> {
    const configuredProvider = await this.getConfiguredProvider(shop);
    if (configuredProvider) {
      const info = translationProviderManager.getProviderInfo(configuredProvider.type);
      return {
        type: configuredProvider.type,
        name: info.name,
        description: info.description
      };
    }
    return null;
  }
}

const aiTranslationService = new AITranslationService();
export default aiTranslationService;
