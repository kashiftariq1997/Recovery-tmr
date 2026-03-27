/**
 * Azure Translator API Documentation:
 * Official Docs: https://learn.microsoft.com/en-us/azure/ai-services/translator/
 * SDK Samples: https://github.com/Azure/azure-sdk-for-js/tree/main/sdk/translation/ai-translation-text-rest/samples-dev
 * REST API Reference: https://docs.microsoft.com/en-us/azure/cognitive-services/translator/reference/v3-0-reference
 */

import TextTranslationClient, {
  TranslatorCredential,
  InputTextItem,
  isUnexpected
} from '@azure-rest/ai-translation-text';
import { azureTranslationQueue, updateAzureTranslationQueue, getCurrentAzureTierInfo, AZURE_TIER_CONFIGS } from '../pqueue.server';
import { AzureTier } from '../types/AzureTier';

interface AzureTranslationRequest {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
  contentType?: string;
}

interface AzureTranslationResponse {
  translatedText: string;
  confidence: number;
  sourceLanguage: string;
  targetLanguage: string;
}

interface AzureLanguageDetectionRequest {
  text: string;
}

interface AzureLanguageDetectionResponse {
  language: string;
  confidence: number;
  isTranslationSupported: boolean;
  isTransliterationSupported: boolean;
}

interface AzureDictionaryLookupRequest {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
}

interface AzureDictionaryLookupResponse {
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
}

interface AzureTransliterationRequest {
  text: string;
  language: string;
  fromScript: string;
  toScript: string;
}

interface AzureTransliterationResponse {
  text: string;
  script: string;
}

interface AzureBatchTranslationRequest {
  texts: string[];
  sourceLanguage: string;
  targetLanguage: string;
  contentType?: string;
}

interface AzureMultiLanguageBatchRequest {
  texts: string[];
  sourceLanguage: string;
  targetLanguages: string[];
  contentType?: string;
}

interface AzureMultiLanguageBatchResponse {
  translations: Array<{
    originalText: string;
    translations: Array<{
      language: string;
      text: string;
      confidence: number;
    }>;
  }>;
  totalProcessed: number;
  errors: string[];
}

interface AzureBatchTranslationResponse {
  translations: AzureTranslationResponse[];
  totalProcessed: number;
  errors: string[];
}

// Azure Translation error types based on API documentation
interface AzureTranslationError {
  error: {
    code: string;
    message: string;
    details?: Array<{
      code: string;
      message: string;
      target?: string;
    }>;
  };
}

// Common Azure Translation error codes
enum AzureErrorCode {
  UNAUTHORIZED = '401000', // Invalid subscription key
  FORBIDDEN = '403000', // Subscription disabled or quota exceeded
  RATE_LIMITED = '429000', // Too many requests
  INVALID_REQUEST = '400000', // Bad request format
  UNSUPPORTED_LANGUAGE = '400001', // Language not supported
  CONTENT_TOO_LONG = '400002', // Text too long
  SERVER_ERROR = '500000', // Internal server error
  SERVICE_UNAVAILABLE = '503000' // Service temporarily unavailable
}

class AzureTranslationService {
  private client: any | null = null;
  private primaryApiKey: string | undefined;
  private secondaryApiKey: string | undefined;
  private currentApiKey: string | undefined;
  private region: string | undefined;
  private endpoint: string | undefined;
  private readonly maxRetries: number = 5;
  private readonly baseDelay: number = 2000;
  private readonly maxDelay: number = 60000; // 60 seconds max delay
  private consecutiveRateLimitErrors: number = 0;
  private lastRateLimitTime: number = 0;
  private usingSecondaryKey: boolean = false;
  private keyFailoverAttempted: boolean = false;

  constructor() {
    // Initialize with environment variables as fallback
    this.primaryApiKey = process.env.AZURE_TRANSLATION_KEY;
    this.secondaryApiKey = process.env.AZURE_TRANSLATION_KEY_SECONDARY;
    this.currentApiKey = this.primaryApiKey;
    this.region = process.env.AZURE_TRANSLATION_REGION || 'global';
    this.endpoint = process.env.AZURE_TRANSLATION_ENDPOINT || 'https://api.cognitive.microsofttranslator.com';

    if (this.currentApiKey) {
      this.initialize(this.currentApiKey, this.region, this.endpoint);
    }
  }

  initialize(apiKey: string, region?: string, endpoint?: string, secondaryKey?: string, tier?: AzureTier): void {
    try {
      this.primaryApiKey = apiKey;
      this.secondaryApiKey = secondaryKey;
      this.currentApiKey = this.primaryApiKey;
      this.region = region || 'global';
      this.endpoint = endpoint || 'https://api.cognitive.microsofttranslator.com';

      // Reset failover state when reinitializing
      this.usingSecondaryKey = false;
      this.keyFailoverAttempted = false;

      const credential: TranslatorCredential = {
        key: this.currentApiKey,
        region: this.region
      };
      this.client = TextTranslationClient(this.endpoint, credential);

      // Update queue configuration based on tier
      if (tier) {
        updateAzureTranslationQueue(tier);
        const tierConfig = AZURE_TIER_CONFIGS[tier];
        console.log(`Azure Translation client initialized with primary key for ${tierConfig.name} tier (${tier}). Secondary key ${secondaryKey ? 'available' : 'not provided'}.`);
        console.log(`Rate limits: ${tierConfig.charactersPerHour.toLocaleString()} chars/hour, ${tierConfig.charactersPerMinute.toLocaleString()} chars/minute`);
      } else {
        console.log(`Azure Translation client initialized with primary key. Secondary key ${secondaryKey ? 'available' : 'not provided'}.`);
      }
    } catch (error) {
      console.error('Failed to initialize Azure Translation client:', error);
      this.client = null;
    }
  }

  isInitialized(): boolean {
    return this.client !== null;
  }

  /**
   * Check if secondary key is available for failover
   */
  private hasSecondaryKey(): boolean {
    return !!this.secondaryApiKey && this.secondaryApiKey !== this.primaryApiKey;
  }

  /**
   * Attempt to failover to secondary key
   */
  private attemptKeyFailover(): boolean {
    if (!this.hasSecondaryKey() || this.keyFailoverAttempted) {
      return false;
    }

    console.warn('Attempting failover to secondary Azure Translation key due to authentication failure');

    this.usingSecondaryKey = true;
    this.keyFailoverAttempted = true;
    this.currentApiKey = this.secondaryApiKey;

    // Reinitialize client with secondary key
    this.initialize(this.currentApiKey!, this.region, this.endpoint);

    if (this.isInitialized()) {
      console.log('Successfully failed over to secondary Azure Translation key');
      return true;
    } else {
      console.error('Failed to initialize client with secondary key');
      return false;
    }
  }

  /**
   * Reset key failover state (for testing or manual reset)
   */
  public resetKeyFailover(): void {
    this.usingSecondaryKey = false;
    this.keyFailoverAttempted = false;
    this.currentApiKey = this.primaryApiKey;

    if (this.currentApiKey) {
      this.initialize(this.currentApiKey, this.region, this.endpoint);
    }
  }

  /**
   * Get current key status for debugging
   */
  public getKeyStatus(): {
    hasPrimaryKey: boolean;
    hasSecondaryKey: boolean;
    usingSecondaryKey: boolean;
    keyFailoverAttempted: boolean;
  } {
    return {
      hasPrimaryKey: !!this.primaryApiKey,
      hasSecondaryKey: !!this.secondaryApiKey,
      usingSecondaryKey: this.usingSecondaryKey,
      keyFailoverAttempted: this.keyFailoverAttempted
    };
  }

  /**
   * Execute API call with retry logic for rate limiting and transient errors
   */
  private async executeWithRetry<T>(
    apiCall: () => Promise<T>,
    retriesLeft: number = this.maxRetries
  ): Promise<T> {
    try {
      const result = await apiCall();
      // Reset consecutive rate limit errors on success
      this.consecutiveRateLimitErrors = 0;
      return result;
    } catch (error: any) {
      const errorInfo = this.parseAzureError(error);

      // Log detailed error information
      console.error('Azure Translation API Error:', {
        status: errorInfo.status,
        code: errorInfo.code,
        message: errorInfo.message,
        isRetryable: errorInfo.isRetryable,
        retriesLeft,
        headers: error.response?.headers
      });

      // Handle 401 Unauthorized errors - attempt key failover first
      if (errorInfo.status === 401) {
        // Try failover to secondary key if available and not already attempted
        if (this.attemptKeyFailover()) {
          console.log('Retrying with secondary key after authentication failure');
          // Reset consecutive rate limit errors since we're using a new key
          this.consecutiveRateLimitErrors = 0;
          // Retry with secondary key
          return await this.executeWithRetry(apiCall, retriesLeft);
        }

        // No secondary key available or failover already attempted
        const keyStatus = this.getKeyStatus();
        const authError = new Error(
          `Azure Translation authentication failed: ${errorInfo.message}. ` +
          `Key status: Primary=${keyStatus.hasPrimaryKey}, Secondary=${keyStatus.hasSecondaryKey}, ` +
          `Using secondary=${keyStatus.usingSecondaryKey}, Failover attempted=${keyStatus.keyFailoverAttempted}. ` +
          `Please check your API keys and region configuration.`
        );
        authError.name = 'AzureAuthenticationError';
        throw authError;
      }

      // Handle 403 Forbidden errors - quota exceeded or service disabled
      if (errorInfo.status === 403) {
        const quotaError = new Error(`Azure Translation access forbidden: ${errorInfo.message}. Check your subscription status and quota.`);
        quotaError.name = 'AzureQuotaError';
        throw quotaError;
      }

      // Handle 429 rate limit errors with special backoff strategy
      if (errorInfo.status === 429 && retriesLeft > 0) {
        this.consecutiveRateLimitErrors++;
        this.lastRateLimitTime = Date.now();

        // Try to extract Retry-After header from error response
        let waitTime = this.calculateRateLimitBackoff(this.maxRetries - retriesLeft);

        if (error.response?.headers) {
          const retryAfterHeader = error.response.headers['retry-after'] || error.response.headers['Retry-After'];
          if (retryAfterHeader) {
            const retryAfterSeconds = parseInt(retryAfterHeader);
            if (!isNaN(retryAfterSeconds)) {
              waitTime = Math.max(waitTime, retryAfterSeconds * 1000);
              console.warn(`Azure Translation rate limit hit. Using Retry-After header: ${retryAfterSeconds}s`);
            }
          }
        }

        console.warn(`Azure Translation rate limit hit (consecutive: ${this.consecutiveRateLimitErrors}). Retrying after ${waitTime}ms. Retries left: ${retriesLeft - 1}`);

        await new Promise(resolve => setTimeout(resolve, waitTime));
        return await this.executeWithRetry(apiCall, retriesLeft - 1);
      }

      // Handle other retryable errors (5xx server errors, network issues)
      if (retriesLeft > 0 && errorInfo.isRetryable) {
        const waitTime = this.calculateBackoffDelay(this.maxRetries - retriesLeft);
        console.warn(`Azure Translation request failed (${errorInfo.status}: ${errorInfo.message}). Retrying after ${waitTime}ms. Retries left: ${retriesLeft - 1}`);

        await new Promise(resolve => setTimeout(resolve, waitTime));
        return await this.executeWithRetry(apiCall, retriesLeft - 1);
      }

      // Create a more informative error for non-retryable cases
      const finalError = new Error(`Translation failed with status: ${errorInfo.status} - ${errorInfo.message}`);
      finalError.name = 'AzureTranslationError';
      throw finalError;
    }
  }

  /**
   * Calculate exponential backoff delay with jitter for regular errors
   */
  private calculateBackoffDelay(attempt: number): number {
    const exponentialDelay = this.baseDelay * Math.pow(2, attempt);
    const jitter = Math.random() * 0.1 * exponentialDelay;
    return Math.min(exponentialDelay + jitter, 30000); // Cap at 30 seconds
  }

  /**
   * Calculate aggressive backoff delay specifically for rate limit errors
   */
  private calculateRateLimitBackoff(attempt: number): number {
    // Base delay starts higher for rate limits
    const baseRateLimitDelay = 5000; // 5 seconds base

    // Factor in consecutive rate limit errors for even more aggressive backoff
    const consecutiveMultiplier = Math.min(this.consecutiveRateLimitErrors, 10);

    // Exponential backoff with consecutive error multiplier
    const exponentialDelay = baseRateLimitDelay * Math.pow(2, attempt) * (1 + consecutiveMultiplier * 0.5);

    // Add significant jitter (20-30% of delay)
    const jitter = Math.random() * 0.3 * exponentialDelay + 0.2 * exponentialDelay;

    // Cap at 60 seconds but allow longer delays for rate limits
    return Math.min(exponentialDelay + jitter, this.maxDelay);
  }

  /**
   * Check if we're in a rate limit cooldown period
   */
  private isInRateLimitCooldown(): boolean {
    if (this.consecutiveRateLimitErrors === 0) return false;

    const timeSinceLastRateLimit = Date.now() - this.lastRateLimitTime;
    const cooldownDuration = Math.min(this.consecutiveRateLimitErrors * 10000, 60000); // 10s per error, max 60s

    return timeSinceLastRateLimit < cooldownDuration;
  }

  /**
   * Get remaining cooldown time in milliseconds
   */
  private getRemainingCooldownTime(): number {
    if (!this.isInRateLimitCooldown()) return 0;

    const timeSinceLastRateLimit = Date.now() - this.lastRateLimitTime;
    const cooldownDuration = Math.min(this.consecutiveRateLimitErrors * 10000, 60000);

    return cooldownDuration - timeSinceLastRateLimit;
  }

  /**
   * Parse Azure Translation API error to extract useful information
   */
  private parseAzureError(error: any): {
    status: number;
    code: string;
    message: string;
    isRetryable: boolean;
  } {
    let status = 0;
    let code = 'UNKNOWN';
    let message = 'Unknown error';
    let isRetryable = false;

    // Check for HTTP response status - Azure SDK uses different response structures
    if (error.status) {
      status = parseInt(error.status) || 0;
    } else if (error.response?.status) {
      status = error.response.status;
    } else if (error.statusCode) {
      status = error.statusCode;
    }

    // Check for Azure-specific error structure
    if (error.body?.error) {
      code = error.body.error.code || code;
      message = error.body.error.message || message;
    } else if (error.error?.error) {
      code = error.error.error.code || code;
      message = error.error.error.message || message;
    } else if (error.body?.message) {
      message = error.body.message;
    } else if (error.message) {
      message = error.message;
    }

    // For Azure SDK errors, try to extract more detailed information
    if (error.details) {
      message = `${message}. Details: ${JSON.stringify(error.details)}`;
    }

    // Log the full error structure for debugging
    console.error('Full Azure error structure:', {
      status: error.status,
      statusCode: error.statusCode,
      response: error.response ? {
        status: error.response.status,
        statusText: error.response.statusText,
        data: error.response.data
      } : undefined,
      body: error.body,
      message: error.message,
      name: error.name,
      code: error.code
    });

    // Determine if error is retryable based on status and code
    isRetryable = this.isRetryableError(error, status, code);

    return { status, code, message, isRetryable };
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: any, status?: number, code?: string): boolean {
    if (!error) return false;

    // Network errors
    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND') {
      return true;
    }

    // HTTP status-based retryability
    if (status) {
      // 401, 403 are not retryable (auth/permission issues)
      if (status === 401 || status === 403) {
        return false;
      }
      // 429 rate limit is retryable
      if (status === 429) {
        return true;
      }
      // 5xx server errors are retryable
      if (status >= 500 && status < 600) {
        return true;
      }
      // 4xx client errors (except 429) are generally not retryable
      if (status >= 400 && status < 500) {
        return false;
      }
    }

    // Azure-specific error codes
    if (code) {
      switch (code) {
        case AzureErrorCode.UNAUTHORIZED:
        case AzureErrorCode.FORBIDDEN:
        case AzureErrorCode.INVALID_REQUEST:
        case AzureErrorCode.UNSUPPORTED_LANGUAGE:
        case AzureErrorCode.CONTENT_TOO_LONG:
          return false; // Not retryable
        case AzureErrorCode.RATE_LIMITED:
        case AzureErrorCode.SERVER_ERROR:
        case AzureErrorCode.SERVICE_UNAVAILABLE:
          return true; // Retryable
      }
    }

    // Check error message for common retryable patterns
    const errorMessage = error.message?.toLowerCase() || '';
    if (errorMessage.includes('timeout') || errorMessage.includes('connection') || errorMessage.includes('network')) {
      return true;
    }

    return false;
  }


  async testConnection(): Promise<{ success: boolean; message: string }> {
    const keyStatus = this.getKeyStatus();

    if (!this.isInitialized()) {
      return {
        success: false,
        message: `Azure Translation service is not initialized. Key status: Primary=${keyStatus.hasPrimaryKey}, Secondary=${keyStatus.hasSecondaryKey}. Please check your API key configuration.`,
      };
    }

    try {
      // Test with a simple translation using current key
      const testText = 'Hello';
      const result = await this.executeWithRetry(async () => {
        return await this.client!.path('/translate').post({
          body: [{ text: testText }],
          queryParameters: {
            'api-version': '3.0',
            to: 'es'
          }
        });
      });

      if (isUnexpected(result)) {
        return {
          success: false,
          message: `Connection test failed with status: ${result.status}. Using ${this.usingSecondaryKey ? 'secondary' : 'primary'} key.`,
        };
      }

      return {
        success: true,
        message: `Connection successful using ${this.usingSecondaryKey ? 'secondary' : 'primary'} key. Azure Translation service is working correctly. Key status: Primary=${keyStatus.hasPrimaryKey}, Secondary=${keyStatus.hasSecondaryKey}, Failover=${keyStatus.keyFailoverAttempted}.`,
      };
    } catch (error) {
      return {
        success: false,
        message: `Connection failed using ${this.usingSecondaryKey ? 'secondary' : 'primary'} key: ${error}. Key status: Primary=${keyStatus.hasPrimaryKey}, Secondary=${keyStatus.hasSecondaryKey}, Failover attempted=${keyStatus.keyFailoverAttempted}.`,
      };
    }
  }


  async translateText(request: AzureTranslationRequest): Promise<AzureTranslationResponse> {
    if (!this.isInitialized()) {
      throw new Error('Azure Translation service is not initialized. Please configure your API key.');
    }

    // Check if we're in a rate limit cooldown period
    if (this.isInRateLimitCooldown()) {
      const cooldownTime = this.getRemainingCooldownTime();
      console.warn(`Azure Translation in cooldown period. Waiting ${cooldownTime}ms before proceeding.`);
      await new Promise(resolve => setTimeout(resolve, cooldownTime));
    }

    // Use queue to respect configured tier rate limits
    return azureTranslationQueue.add(async () => {
      return await this.executeWithRetry<AzureTranslationResponse>(async (): Promise<AzureTranslationResponse> => {
        const targetLanguage = this.mapToTargetLanguage(request.targetLanguage);
        const sourceLanguage = this.mapToSourceLanguage(request.sourceLanguage);

        const inputText: InputTextItem = { text: request.text };

        const queryParams: any = {
          'api-version': '3.0',
          to: targetLanguage
        };

        // Only add 'from' parameter if we have a specific source language
        if (sourceLanguage && sourceLanguage !== 'auto') {
          queryParams.from = sourceLanguage;
        }

        // Add text type if specified
        if (request.contentType === 'HTML') {
          queryParams.textType = 'html';
        }

        const result = await this.client!.path('/translate').post({
          body: [inputText],
          queryParameters: queryParams
        });

        // Check if the response is unexpected (error)
        if (isUnexpected(result)) {
          throw new Error(`Translation failed with status: ${result.status}`);
        }

        const response = result.body;
        const translation = response[0]?.translations?.[0];

        if (!translation) {
          throw new Error('No translation returned from Azure service');
        }

        return {
          translatedText: translation.text,
          confidence: translation.confidence || 0.95,
          sourceLanguage: response[0]?.detectedLanguage?.language || request.sourceLanguage,
          targetLanguage: request.targetLanguage,
        };
      });
    }) as Promise<AzureTranslationResponse>;
  }

  async translateBatch(request: AzureBatchTranslationRequest): Promise<AzureBatchTranslationResponse> {
    if (!this.isInitialized()) {
      throw new Error('Azure Translation service is not initialized. Please configure your API key.');
    }

    // Check if we're in a rate limit cooldown period
    if (this.isInRateLimitCooldown()) {
      const cooldownTime = this.getRemainingCooldownTime();
      console.warn(`Azure Translation in cooldown period. Waiting ${cooldownTime}ms before proceeding.`);
      await new Promise(resolve => setTimeout(resolve, cooldownTime));
    }

    // Use queue to respect F0 tier rate limits and batch size limits (max 1000 elements)
    return azureTranslationQueue.add(async () => {
      return await this.executeWithRetry<AzureBatchTranslationResponse>(async (): Promise<AzureBatchTranslationResponse> => {
        const translations: AzureTranslationResponse[] = [];
        const errors: string[] = [];

        const targetLanguage = this.mapToTargetLanguage(request.targetLanguage);
        const sourceLanguage = this.mapToSourceLanguage(request.sourceLanguage);

        const inputTexts: InputTextItem[] = request.texts.map(text => ({ text }));

        const queryParams: any = {
          'api-version': '3.0',
          to: targetLanguage
        };

        if (sourceLanguage && sourceLanguage !== 'auto') {
          queryParams.from = sourceLanguage;
        }

        if (request.contentType === 'HTML') {
          queryParams.textType = 'html';
        }

        const result = await this.client!.path('/translate').post({
          body: inputTexts,
          queryParameters: queryParams
        });

        if (result.status !== '200') {
          throw new Error(`Batch translation failed with status: ${result.status}`);
        }

        const response = result.body as any;

        response.forEach((item: any, index: number) => {
          try {
            const translation = item.translations?.[0];
            if (translation) {
              translations.push({
                translatedText: translation.text,
                confidence: translation.confidence || 0.95,
                sourceLanguage: item.detectedLanguage?.language || request.sourceLanguage,
                targetLanguage: request.targetLanguage,
              });
            } else {
              errors.push(`No translation returned for text ${index + 1}`);
            }
          } catch (error) {
            errors.push(`Failed to process translation ${index + 1}: ${error}`);
          }
        });

        return {
          translations,
          totalProcessed: translations.length,
          errors,
        };
      });
    }) as Promise<AzureBatchTranslationResponse>;
  }

  /**
   * Translate batch of texts to multiple target languages in a single API call
   * This is much more efficient than individual calls for each language
   */
  async translateBatchMultiLanguage(request: AzureMultiLanguageBatchRequest): Promise<AzureMultiLanguageBatchResponse> {
    if (!this.isInitialized()) {
      throw new Error('Azure Translation service is not initialized. Please configure your API key.');
    }

    // Validate request parameters to prevent 400 errors
    if (!request.texts || request.texts.length === 0) {
      throw new Error('No texts provided for translation');
    }

    if (!request.targetLanguages || request.targetLanguages.length === 0) {
      throw new Error('No target languages provided for translation');
    }

    // Check for empty texts which can cause 400 errors
    const emptyTexts = request.texts.filter(text => !text || text.trim().length === 0);
    if (emptyTexts.length > 0) {
      throw new Error(`Found ${emptyTexts.length} empty texts in batch. Azure Translation API requires non-empty text strings.`);
    }

    // Check for excessively long texts (Azure limit is 50,000 characters per text)
    const longTexts = request.texts.filter(text => text.length > 50000);
    if (longTexts.length > 0) {
      throw new Error(`Found ${longTexts.length} texts exceeding 50,000 character limit. Maximum text length for Azure Translation is 50,000 characters.`);
    }

    // Check batch size limits (Azure allows up to 1000 texts per request)
    if (request.texts.length > 1000) {
      throw new Error(`Batch size ${request.texts.length} exceeds Azure Translation limit of 1000 texts per request.`);
    }

    // Check if we're in a rate limit cooldown period
    if (this.isInRateLimitCooldown()) {
      const cooldownTime = this.getRemainingCooldownTime();
      console.warn(`Azure Translation in cooldown period. Waiting ${cooldownTime}ms before proceeding.`);
      await new Promise(resolve => setTimeout(resolve, cooldownTime));
    }

    return azureTranslationQueue.add(async () => {
      return await this.executeWithRetry<AzureMultiLanguageBatchResponse>(async (): Promise<AzureMultiLanguageBatchResponse> => {
        const results: Array<{
          originalText: string;
          translations: Array<{
            language: string;
            text: string;
            confidence: number;
          }>;
        }> = [];
        const errors: string[] = [];

        const sourceLanguage = this.mapToSourceLanguage(request.sourceLanguage);
        const mappedTargetLanguages = request.targetLanguages.map(lang => this.mapToTargetLanguage(lang));

        // Validate that all target languages are supported
        const supportedLanguages = this.getSupportedLanguages();
        const unsupportedLanguages = request.targetLanguages.filter(lang =>
          !supportedLanguages.includes(lang.toLowerCase())
        );

        if (unsupportedLanguages.length > 0) {
          throw new Error(`Unsupported target languages: [${unsupportedLanguages.join(', ')}]. Supported languages: [${supportedLanguages.join(', ')}]`);
        }

        const inputTexts: InputTextItem[] = request.texts.map(text => ({ text }));

        const queryParams: any = {
          'api-version': '3.0',
          to: mappedTargetLanguages // Multiple target languages in one call!
        };

        // Always set source language since we know it's English
        if (sourceLanguage && sourceLanguage !== 'auto') {
          queryParams.from = sourceLanguage;
        }

        if (request.contentType === 'HTML') {
          queryParams.textType = 'html';
        }

        const result = await this.client!.path('/translate').post({
          body: inputTexts,
          queryParameters: queryParams
        });

        // Check if the response is unexpected (error)
        if (isUnexpected(result)) {
          // Extract more detailed error information
          let errorMessage = `Multi-language batch translation failed with status: ${result.status}`;

          if (result.body?.error) {
            errorMessage += ` - ${result.body.error.message || 'Unknown error'}`;
            if (result.body.error.code) {
              errorMessage += ` (Code: ${result.body.error.code})`;
            }
          }

          // Add request details for debugging 400 errors
          if (result.status === '400') {
            errorMessage += `. Request details: ${inputTexts.length} texts, target languages: [${mappedTargetLanguages.join(', ')}], source: ${sourceLanguage}`;
          }

          throw new Error(errorMessage);
        }

        const response = result.body as any;

        response.forEach((item: any, index: number) => {
          try {
            const originalText = request.texts[index];
            const translations: Array<{
              language: string;
              text: string;
              confidence: number;
            }> = [];

            if (item.translations && Array.isArray(item.translations)) {
              item.translations.forEach((translation: any) => {
                translations.push({
                  language: translation.to || 'unknown',
                  text: translation.text,
                  confidence: translation.confidence || 0.95,
                });
              });
            }

            results.push({
              originalText,
              translations
            });
          } catch (error) {
            errors.push(`Failed to process multi-language translation ${index + 1}: ${error}`);
          }
        });

        return {
          translations: results,
          totalProcessed: results.length,
          errors,
        };
      });
    }) as Promise<AzureMultiLanguageBatchResponse>;
  }

  private mapToSourceLanguage(code: string): string {
    // Azure supports auto-detection, so we can return 'auto' or the specific language code
    const sourceLanguageMap: Record<string, string> = {
      'en': 'en',
      'fr': 'fr',
      'es': 'es',
      'de': 'de',
      'it': 'it',
      'pt': 'pt',
      'ru': 'ru',
      'ja': 'ja',
      'ko': 'ko',
      'zh': 'zh-Hans',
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

    return sourceLanguageMap[code.toLowerCase()] || 'auto';
  }

  private mapToTargetLanguage(code: string): string {
    const targetLanguageMap: Record<string, string> = {
      'en': 'en',
      'fr': 'fr',
      'es': 'es',
      'de': 'de',
      'it': 'it',
      'pt': 'pt',
      'ru': 'ru',
      'ja': 'ja',
      'ko': 'ko',
      'zh': 'zh-Hans',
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

    return targetLanguageMap[code.toLowerCase()] || 'en';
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

  /**
   * Detect language with confidence scoring and capability information
   */
  async detectLanguage(request: AzureLanguageDetectionRequest): Promise<AzureLanguageDetectionResponse> {
    if (!this.isInitialized()) {
      throw new Error('Azure Translation service is not initialized. Please configure your API key.');
    }

    return azureTranslationQueue.add(async () => {
      return await this.executeWithRetry<AzureLanguageDetectionResponse>(async (): Promise<AzureLanguageDetectionResponse> => {
        const result = await this.client!.path('/detect').post({
          body: [{ text: request.text }],
          queryParameters: {
            'api-version': '3.0'
          }
        });

        if (isUnexpected(result)) {
          throw new Error(`Language detection failed with status: ${result.status}`);
        }

        const response = result.body;
        const detection = response[0];

        if (!detection) {
          throw new Error('No language detection returned from Azure service');
        }

        return {
          language: detection.language,
          confidence: detection.score || 1.0,
          isTranslationSupported: detection.isTranslationSupported || true,
          isTransliterationSupported: detection.isTransliterationSupported || false,
        };
      });
    }) as Promise<AzureLanguageDetectionResponse>;
  }

  /**
   * Get dictionary lookup with alternative translations and examples
   */
  async dictionaryLookup(request: AzureDictionaryLookupRequest): Promise<AzureDictionaryLookupResponse> {
    if (!this.isInitialized()) {
      throw new Error('Azure Translation service is not initialized. Please configure your API key.');
    }

    return azureTranslationQueue.add(async () => {
      return await this.executeWithRetry<AzureDictionaryLookupResponse>(async (): Promise<AzureDictionaryLookupResponse> => {
        const sourceLanguage = this.mapToSourceLanguage(request.sourceLanguage);
        const targetLanguage = this.mapToTargetLanguage(request.targetLanguage);

        const result = await this.client!.path('/dictionary/lookup').post({
          body: [{ text: request.text }],
          queryParameters: {
            'api-version': '3.0',
            from: sourceLanguage,
            to: targetLanguage
          }
        });

        if (isUnexpected(result)) {
          throw new Error(`Dictionary lookup failed with status: ${result.status}`);
        }

        const response = result.body;
        const lookup = response[0];

        if (!lookup) {
          throw new Error('No dictionary lookup returned from Azure service');
        }

        return {
          normalizedSource: lookup.normalizedSource || request.text,
          displaySource: lookup.displaySource || request.text,
          translations: lookup.translations?.map((t: any) => ({
            normalizedTarget: t.normalizedTarget || '',
            displayTarget: t.displayTarget || '',
            confidence: t.confidence || 0,
            prefixWord: t.prefixWord || '',
            backTranslations: t.backTranslations?.map((bt: any) => ({
              normalizedText: bt.normalizedText || '',
              displayText: bt.displayText || '',
              numExamples: bt.numExamples || 0,
              frequencyCount: bt.frequencyCount || 0,
            })) || []
          })) || []
        };
      });
    }) as Promise<AzureDictionaryLookupResponse>;
  }

  /**
   * Transliterate text between different scripts
   */
  async transliterate(request: AzureTransliterationRequest): Promise<AzureTransliterationResponse> {
    if (!this.isInitialized()) {
      throw new Error('Azure Translation service is not initialized. Please configure your API key.');
    }

    return azureTranslationQueue.add(async () => {
      return await this.executeWithRetry<AzureTransliterationResponse>(async (): Promise<AzureTransliterationResponse> => {
        const result = await this.client!.path('/transliterate').post({
          body: [{ text: request.text }],
          queryParameters: {
            'api-version': '3.0',
            language: request.language,
            fromScript: request.fromScript,
            toScript: request.toScript
          }
        });

        if (isUnexpected(result)) {
          throw new Error(`Transliteration failed with status: ${result.status}`);
        }

        const response = result.body;
        const transliteration = response[0];

        if (!transliteration) {
          throw new Error('No transliteration returned from Azure service');
        }

        return {
          text: transliteration.text,
          script: transliteration.script || request.toScript,
        };
      });
    }) as Promise<AzureTransliterationResponse>;
  }

  /**
   * Get supported languages for translation with detailed capabilities
   */
  async getSupportedLanguagesDetailed(): Promise<{
    translation: Record<string, { name: string; nativeName: string; dir: string }>;
    transliteration: Record<string, { name: string; nativeName: string; scripts: Array<{ code: string; name: string; nativeName: string; dir: string }> }>;
    dictionary: Record<string, { name: string; nativeName: string; dir: string; translations: Array<{ code: string; name: string; nativeName: string; dir: string }> }>;
  }> {
    if (!this.isInitialized()) {
      throw new Error('Azure Translation service is not initialized. Please configure your API key.');
    }

    return azureTranslationQueue.add(async () => {
      return await this.executeWithRetry(async () => {
        const result = await this.client!.path('/languages').get({
          queryParameters: {
            'api-version': '3.0',
            scope: 'translation,transliteration,dictionary'
          }
        });

        if (isUnexpected(result)) {
          throw new Error(`Get supported languages failed with status: ${result.status}`);
        }

        return result.body;
      });
    });
  }

  async getUsage(): Promise<{ character: { count: number; limit: number | null } }> {
    // Azure doesn't provide usage statistics in the same way as DeepL
    // This is a placeholder that could be implemented with Azure's billing API
    return {
      character: {
        count: 0,
        limit: null,
      },
    };
  }
}

const azureTranslationService = new AzureTranslationService();
export default azureTranslationService;
