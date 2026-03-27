import deeplService from './deepl.server';
import azureTranslationService from './azure-translation.server';
import {
  TranslationProviderType,
  type TranslationRequest,
  type TranslationResponse,
  type BatchTranslationRequest,
  type BatchTranslationResponse,
  type TranslationProviderConfig
} from '../types/Translation';

export interface TranslationProvider {
  initialize(config: any): void;
  isInitialized(): boolean;
  testConnection(): Promise<{ success: boolean; message: string }>;
  translateText(request: TranslationRequest): Promise<TranslationResponse>;
  translateBatch(request: BatchTranslationRequest): Promise<BatchTranslationResponse>;
  getSupportedLanguages(): string[];
  getLanguageName(code: string): string;
  getUsage?(): Promise<{ character: { count: number; limit: number | null } }>;

  // Advanced Azure-specific features
  detectLanguage?(request: { text: string }): Promise<{
    language: string;
    confidence: number;
    isTranslationSupported: boolean;
    isTransliterationSupported: boolean;
  }>;
  dictionaryLookup?(request: {
    text: string;
    sourceLanguage: string;
    targetLanguage: string;
  }): Promise<{
    normalizedSource: string;
    displaySource: string;
    translations: Array<{
      normalizedTarget: string;
      displayTarget: string;
      confidence: number;
      prefixWord: string;
      backTranslations: Array<{
        normalizedText: string;
        displayText: string;
        numExamples: number;
        frequencyCount: number;
      }>;
    }>;
  }>;
  transliterate?(request: {
    text: string;
    language: string;
    fromScript: string;
    toScript: string;
  }): Promise<{
    text: string;
    script: string;
  }>;
  getSupportedLanguagesDetailed?(): Promise<{
    translation: Record<string, { name: string; nativeName: string; dir: string }>;
    transliteration: Record<string, { name: string; nativeName: string; scripts: Array<{ code: string; name: string; nativeName: string; dir: string }> }>;
    dictionary: Record<string, { name: string; nativeName: string; dir: string; translations: Array<{ code: string; name: string; nativeName: string; dir: string }> }>;
  }>;
}

// Re-export types for convenience
export { TranslationProviderType, type TranslationProviderConfig };

class TranslationProviderManager {
  private providers: Map<TranslationProviderType, TranslationProvider> = new Map();

  constructor() {
    // Register available providers
    this.providers.set(TranslationProviderType.DEEPL, deeplService);
    this.providers.set(TranslationProviderType.AZURE, azureTranslationService);
  }

  getProvider(type: TranslationProviderType): TranslationProvider | null {
    return this.providers.get(type) || null;
  }

  getAllProviders(): Map<TranslationProviderType, TranslationProvider> {
    return this.providers;
  }

  getAvailableProviderTypes(): TranslationProviderType[] {
    return Array.from(this.providers.keys());
  }

  getProviderInfo(type: TranslationProviderType): { name: string; description: string } {
    const providerInfo: Record<TranslationProviderType, { name: string; description: string }> = {
      [TranslationProviderType.DEEPL]: {
        name: 'DeepL',
        description: 'High-quality neural machine translation service with excellent accuracy for European languages'
      },
      [TranslationProviderType.AZURE]: {
        name: 'Azure AI Translation',
        description: 'Microsoft Azure Cognitive Services translation with broad language support and enterprise features'
      }
    };

    return providerInfo[type] || { name: type, description: 'Unknown provider' };
  }

  async initializeProvider(type: TranslationProviderType, config: TranslationProviderConfig['config']): Promise<boolean> {
    const provider = this.getProvider(type);
    if (!provider) {
      throw new Error(`Provider ${type} not found`);
    }

    try {
      switch (type) {
        case TranslationProviderType.DEEPL:
          if (config.apiKey) {
            provider.initialize(config.apiKey);
          }
          break;

        case TranslationProviderType.AZURE:
          if (config.subscriptionKey) {
            (provider as any).initialize(
              config.subscriptionKey,
              config.region,
              config.endpoint,
              config.subscriptionKeySecondary, // Pass secondary key
              config.tier // Pass tier configuration
            );
          }
          break;

        default:
          throw new Error(`Unknown provider type: ${type}`);
      }

      return provider.isInitialized();
    } catch (error) {
      console.error(`Failed to initialize provider ${type}:`, error);
      return false;
    }
  }

  async testProvider(type: TranslationProviderType): Promise<{ success: boolean; message: string }> {
    const provider = this.getProvider(type);
    if (!provider) {
      return { success: false, message: `Provider ${type} not found` };
    }

    if (!provider.isInitialized()) {
      return { success: false, message: `Provider ${type} is not initialized` };
    }

    return provider.testConnection();
  }

  getProviderCapabilities(type: TranslationProviderType): {
    supportsBatch: boolean;
    supportsUsageStats: boolean;
    supportsFormality: boolean;
    supportsHtml: boolean;
    supportsLanguageDetection: boolean;
    supportsDictionaryLookup: boolean;
    supportsTransliteration: boolean;
    supportsDetailedLanguageInfo: boolean;
  } {
    const capabilities: Record<TranslationProviderType, any> = {
      [TranslationProviderType.DEEPL]: {
        supportsBatch: true,
        supportsUsageStats: true,
        supportsFormality: true,
        supportsHtml: true,
        supportsLanguageDetection: false,
        supportsDictionaryLookup: false,
        supportsTransliteration: false,
        supportsDetailedLanguageInfo: false,
      },
      [TranslationProviderType.AZURE]: {
        supportsBatch: true,
        supportsUsageStats: false,
        supportsFormality: false,
        supportsHtml: true,
        supportsLanguageDetection: true,
        supportsDictionaryLookup: true,
        supportsTransliteration: true,
        supportsDetailedLanguageInfo: true,
      }
    };

    return capabilities[type] || {
      supportsBatch: false,
      supportsUsageStats: false,
      supportsFormality: false,
      supportsHtml: false,
      supportsLanguageDetection: false,
      supportsDictionaryLookup: false,
      supportsTransliteration: false,
      supportsDetailedLanguageInfo: false,
    };
  }
}

const translationProviderManager = new TranslationProviderManager();
export default translationProviderManager;
