export enum TranslationProviderType {
  DEEPL = 'deepl',
  AZURE = 'azure'
}

export interface TranslationRequest {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
  contentType?: string;
}

export interface TranslationResponse {
  translatedText: string;
  confidence: number;
  sourceLanguage: string;
  targetLanguage: string;
}

export interface BatchTranslationRequest {
  texts: string[];
  sourceLanguage: string;
  targetLanguage: string;
  contentType?: string;
}

export interface BatchTranslationResponse {
  translations: TranslationResponse[];
  totalProcessed: number;
  errors: string[];
}

export interface TranslationProviderConfig {
  type: TranslationProviderType;
  enabled: boolean;
  config: {
    // DeepL config
    apiKey?: string;
    formalityPreference?: 'default' | 'more' | 'less';
    preserveFormatting?: boolean;

    // Azure config
    subscriptionKey?: string;
    subscriptionKeySecondary?: string;
    region?: string;
    endpoint?: string;
    tier?: 'F0' | 'S1' | 'S2' | 'S3' | 'S4' | 'C2' | 'C3' | 'C4';
  };
}
