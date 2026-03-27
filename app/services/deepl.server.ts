import * as deepl from 'deepl-node';

interface DeepLTranslationRequest {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
  contentType?: string;
}

interface DeepLTranslationResponse {
  translatedText: string;
  confidence: number;
  sourceLanguage: string;
  targetLanguage: string;
}

interface DeepLBatchTranslationRequest {
  texts: string[];
  sourceLanguage: string;
  targetLanguage: string;
  contentType?: string;
}

interface DeepLBatchTranslationResponse {
  translations: DeepLTranslationResponse[];
  totalProcessed: number;
  errors: string[];
}

class DeepLService {
  private translator: deepl.Translator | null = null;
  private apiKey: string | undefined;

  constructor() {
    this.apiKey = process.env.DEEPL_API_KEY;
    if (this.apiKey) {
      this.initialize(this.apiKey);
    }
  }

  initialize(apiKey: string): void {
    try {
      this.apiKey = apiKey;
      this.translator = new deepl.Translator(apiKey);
    } catch (error) {
      console.error('Failed to initialize DeepL translator:', error);
      this.translator = null;
    }
  }

  isInitialized(): boolean {
    return this.translator !== null;
  }

  async testConnection(): Promise<{ success: boolean; message: string }> {
    if (!this.isInitialized()) {
      return {
        success: false,
        message: 'DeepL service is not initialized. Please check your API key.',
      };
    }

    try {
      const usage = await this.translator!.getUsage();
      return {
        success: true,
        message: `Connection successful. Usage: ${usage.character?.count || 0}/${usage.character?.limit || 'unlimited'} characters`,
      };
    } catch (error) {
      return {
        success: false,
        message: `Connection failed: ${error}`,
      };
    }
  }

  async translateText(request: DeepLTranslationRequest): Promise<DeepLTranslationResponse> {
    if (!this.isInitialized()) {
      throw new Error('DeepL service is not initialized. Please configure your API key.');
    }

    try {
      const targetLanguage = this.mapToTargetLanguage(request.targetLanguage);

      // Use explicit source language since we know it's always English
      const sourceLanguage = request.sourceLanguage === 'en' ? 'en' : null;

      const result = await this.translator!.translateText(
        request.text,
        sourceLanguage, // Use explicit 'en' when source is English, auto-detect otherwise
        targetLanguage,
        {
          tagHandling: request.contentType === 'HTML' ? 'html' : undefined,
          preserveFormatting: true,
        }
      );

      return {
        translatedText: Array.isArray(result) ? result[0].text : result.text,
        confidence: 0.95, // DeepL doesn't provide confidence scores, using high default
        sourceLanguage: request.sourceLanguage,
        targetLanguage: request.targetLanguage,
      };
    } catch (error) {
      console.error('DeepL translation error:', error);
      throw new Error(`Translation failed: ${error}`);
    }
  }

  async translateBatch(request: DeepLBatchTranslationRequest): Promise<DeepLBatchTranslationResponse> {
    if (!this.isInitialized()) {
      throw new Error('DeepL service is not initialized. Please configure your API key.');
    }

    try {
      const translations: DeepLTranslationResponse[] = [];
      const errors: string[] = [];

      const targetLanguage = this.mapToTargetLanguage(request.targetLanguage);

      // Use explicit source language since we know it's always English
      const sourceLanguage = request.sourceLanguage === 'en' ? 'en' : null;

      const results = await this.translator!.translateText(
        request.texts,
        sourceLanguage, // Use explicit 'en' when source is English, auto-detect otherwise
        targetLanguage,
        {
          tagHandling: request.contentType === 'HTML' ? 'html' : undefined,
          preserveFormatting: true,
        }
      );

      const resultArray = Array.isArray(results) ? results : [results];

      resultArray.forEach((result, index) => {
        try {
          translations.push({
            translatedText: result.text,
            confidence: 0.95,
            sourceLanguage: request.sourceLanguage,
            targetLanguage: request.targetLanguage,
          });
        } catch (error) {
          errors.push(`Failed to translate text ${index + 1}: ${error}`);
        }
      });

      return {
        translations,
        totalProcessed: translations.length,
        errors,
      };
    } catch (error) {
      console.error('DeepL batch translation error:', error);
      throw new Error(`Batch translation failed: ${error}`);
    }
  }

  private mapToTargetLanguage(code: string): deepl.TargetLanguageCode {
    const targetLanguageMap: Record<string, deepl.TargetLanguageCode> = {
      'en': 'en-US',
      'fr': 'fr',
      'es': 'es',
      'de': 'de',
      'it': 'it',
      'pt': 'pt-PT',
      'ru': 'ru',
      'ja': 'ja',
      'ko': 'ko',
      'zh': 'zh',
      'nl': 'nl',
      'pl': 'pl',
      'sv': 'sv',
      'da': 'da',
      'fi': 'fi',
      'no': 'nb',
      'bg': 'bg',
      'cs': 'cs',
      'et': 'et',
      'hu': 'hu',
      'lv': 'lv',
      'lt': 'lt',
      'ro': 'ro',
      'sk': 'sk',
      'sl': 'sl',
      'el': 'el',
      'uk': 'uk',
      'id': 'id',
      'tr': 'tr',
    };

    return targetLanguageMap[code.toLowerCase()] || 'en-US';
  }

  getSupportedLanguages(): string[] {
    return [
      'en', 'fr', 'es', 'de', 'it', 'pt', 'ru', 'ja', 'ko', 'zh',
      'nl', 'pl', 'sv', 'da', 'fi', 'no', 'bg', 'cs', 'et', 'hu',
      'lv', 'lt', 'ro', 'sk', 'sl', 'el', 'uk', 'id', 'tr'
    ];
  }

  getLanguageName(code: string): string {
    const languageNames: Record<string, string> = {
      'en': 'English',
      'fr': 'French',
      'es': 'Spanish',
      'de': 'German',
      'it': 'Italian',
      'pt': 'Portuguese',
      'ru': 'Russian',
      'ja': 'Japanese',
      'ko': 'Korean',
      'zh': 'Chinese',
      'nl': 'Dutch',
      'pl': 'Polish',
      'sv': 'Swedish',
      'da': 'Danish',
      'fi': 'Finnish',
      'no': 'Norwegian',
      'bg': 'Bulgarian',
      'cs': 'Czech',
      'et': 'Estonian',
      'hu': 'Hungarian',
      'lv': 'Latvian',
      'lt': 'Lithuanian',
      'ro': 'Romanian',
      'sk': 'Slovak',
      'sl': 'Slovenian',
      'el': 'Greek',
      'uk': 'Ukrainian',
      'id': 'Indonesian',
      'tr': 'Turkish',
    };

    return languageNames[code.toLowerCase()] || code.toUpperCase();
  }

  async getUsage(): Promise<{ character: { count: number; limit: number | null } }> {
    if (!this.isInitialized()) {
      throw new Error('DeepL service is not initialized');
    }

    try {
      const usage = await this.translator!.getUsage();
      return {
        character: {
          count: usage.character?.count || 0,
          limit: usage.character?.limit || null,
        },
      };
    } catch (error) {
      console.error('Error getting DeepL usage:', error);
      throw error;
    }
  }
}

const deeplService = new DeepLService();
export default deeplService;
