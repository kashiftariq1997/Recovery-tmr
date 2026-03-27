import axios, { AxiosInstance, AxiosResponse, AxiosError } from 'axios';
import { attentiveQueue } from '../pqueue.server';
import {
  AttentiveApiClient,
  AttentiveApiClientConfig,
  AttentiveSubscriberCreateRequest,
  AttentiveSubscriberResponse,
  AttentiveCustomEvent,
  AttentiveEventResponse,
  AttentiveApiResponse,
  AttentiveApiError,
  AttentiveRateLimitInfo,
  AttentiveOptInMethod,
  AttentiveSubscriptionType
} from '../types/Attentive';


/**
 * AttentiveService provides methods to interact with the Attentive API
 * for managing SMS subscriptions and tracking events.
 */
class AttentiveService {
  private client: AxiosInstance | null = null;
  private apiKey: string | null = null;
  private baseUrl: string = 'https://api.attentivemobile.com/v1';
  private isInitializedFlag: boolean = false;

  /**
   * Initialize the Attentive service with an API key
   * @param apiKey - The Attentive API key
   * @param config - Optional configuration
   */
  initialize(apiKey: string, config?: Partial<AttentiveApiClientConfig>): void {
    if (!apiKey) {
      console.error('Attentive API key is required for initialization');
      this.client = null;
      this.apiKey = null;
      this.isInitializedFlag = false;
      return;
    }

    this.apiKey = apiKey;
    this.baseUrl = config?.baseUrl || this.baseUrl;

    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: config?.timeout || 30000,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'TMR-App/1.0'
      }
    });

    // Add response interceptor for rate limiting and error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        const rateLimitInfo = this.extractRateLimitInfo(error.response);

        if (error.response?.status === 429) {
          throw new AttentiveApiError(
            'Rate limit exceeded',
            'RATE_LIMIT_EXCEEDED',
            429,
            undefined,
            rateLimitInfo
          );
        }

        if (error.response?.data) {
          const errorData = error.response.data as any;
          throw new AttentiveApiError(
            errorData.message || error.message,
            errorData.code || 'API_ERROR',
            error.response.status,
            errorData.field
          );
        }

        throw new AttentiveApiError(
          error.message,
          'NETWORK_ERROR',
          error.response?.status
        );
      }
    );

    this.isInitializedFlag = true;
  }

  /**
   * Check if the service is properly initialized
   */
  isInitialized(): boolean {
    return this.isInitializedFlag && this.client !== null && this.apiKey !== null;
  }

  /**
   * Execute a request with rate limiting
   */
  async executeWithRateLimit<T>(operation: () => Promise<T>): Promise<T> {
    if (!this.isInitialized()) {
      throw new AttentiveApiError('Attentive service not initialized', 'NOT_INITIALIZED');
    }

    const result = await attentiveQueue.add(async () => {
      try {
        return await operation();
      } catch (error) {
        if (error instanceof AttentiveApiError && error.rateLimitInfo && error.rateLimitInfo.retryAfter) {
          // Add delay for rate limit retry
          const retryAfter = error.rateLimitInfo.retryAfter;
          await new Promise(resolve => setTimeout(resolve, retryAfter * 1000));
          return await operation();
        }
        throw error;
      }
    });

    if (result === undefined) {
      throw new AttentiveApiError('Queue operation returned undefined result', 'QUEUE_ERROR');
    }

    return result;
  }

  /**
   * Extract rate limit information from response headers
   */
  private extractRateLimitInfo(response?: AxiosResponse): AttentiveRateLimitInfo | undefined {
    if (!response?.headers) return undefined;

    const limit = response.headers['x-ratelimit-limit'];
    const remaining = response.headers['x-ratelimit-remaining'];
    const reset = response.headers['x-ratelimit-reset'];
    const retryAfter = response.headers['retry-after'];

    if (limit || remaining || reset) {
      return {
        limit: parseInt(limit) || 0,
        remaining: parseInt(remaining) || 0,
        reset: parseInt(reset) || 0,
        retryAfter: retryAfter ? parseInt(retryAfter) : undefined
      };
    }

    return undefined;
  }

  /**
   * Get the API client interface
   */
  getApiClient(): AttentiveApiClient {
    if (!this.isInitialized()) {
      throw new AttentiveApiError('Attentive service not initialized', 'NOT_INITIALIZED');
    }

    return {
      subscribers: {
        create: (data: AttentiveSubscriberCreateRequest) =>
          this.executeWithRateLimit(() => this.createSubscriber(data)),

        get: (phone: string) =>
          this.executeWithRateLimit(() => this.getSubscriber(phone)),

        update: (phone: string, data: Partial<AttentiveSubscriberCreateRequest>) =>
          this.executeWithRateLimit(() => this.updateSubscriber(phone, data)),

        unsubscribe: (phone: string) =>
          this.executeWithRateLimit(() => this.unsubscribeSubscriber(phone))
      },
      events: {
        track: (data: AttentiveCustomEvent) =>
          this.executeWithRateLimit(() => this.trackEvent(data)),

        trackBatch: (events: AttentiveCustomEvent[]) =>
          this.executeWithRateLimit(() => this.trackEventBatch(events))
      }
    };
  }

  /**
   * Create a new subscriber
   * @see https://docs.attentive.com/openapi/reference/tag/Subscribers/
   * Note: Either signUpSourceId OR locale is required by the Attentive API
   * Returns 202 Accepted for successful requests
   */
  private async createSubscriber(data: AttentiveSubscriberCreateRequest): Promise<AttentiveSubscriberResponse> {
    const requestBody: any = {
      user: {
        phone: data.phone,
        email: data.email
      },
      subscriptionType: AttentiveSubscriptionType.MARKETING,
      singleOptIn: data.opt_in_method === AttentiveOptInMethod.SINGLE_OPT_IN
    };

    // Prepare external identifiers for name and custom attributes
    const customIdentifiers: Array<{ name: string; value: string }> = [];

    // Add first_name and last_name if provided
    if (data.first_name) {
      customIdentifiers.push({
        name: 'first_name',
        value: data.first_name
      });
    }

    if (data.last_name) {
      customIdentifiers.push({
        name: 'last_name',
        value: data.last_name
      });
    }

    // Add custom attributes
    if (data.custom_attributes && Object.keys(data.custom_attributes).length > 0) {
      Object.entries(data.custom_attributes).forEach(([name, value]) => {
        customIdentifiers.push({
          name,
          value: String(value)
        });
      });
    }

    // Add externalIdentifiers if we have any
    if (customIdentifiers.length > 0) {
      requestBody.externalIdentifiers = {
        customIdentifiers
      };
    }

    // Add signUpSourceId or locale as required by the API
    if (data.signUpSourceId) {
      requestBody.signUpSourceId = data.signUpSourceId;
    } else if (data.locale) {
      // Parse locale string (e.g., 'en_US') into language and country
      const [language, country] = data.locale.split('_');
      if (language && country) {
        requestBody.locale = {
          language: language.toLowerCase(),
          country: country.toUpperCase()
        };
      } else {
        // Fallback to default locale structure
        requestBody.locale = {
          language: 'en',
          country: 'US'
        };
      }
    } else {
      // Default fallback - use a default locale object if neither is provided
      requestBody.locale = {
        language: 'en',
        country: 'US'
      };
    }

    const response = await this.client!.post('/subscriptions', requestBody);

    // API returns 202 Accepted with the subscription response structure
    if (response.status === 202) {
      return response.data as AttentiveSubscriberResponse;
    }

    // This should not happen with the current API, but handle unexpected responses
    throw new AttentiveApiError(
      `Unexpected response status: ${response.status}`,
      'UNEXPECTED_RESPONSE',
      response.status
    );
  }

  /**
   * Get subscriber information
   */
  private async getSubscriber(phone: string): Promise<AttentiveSubscriberResponse> {
    const response = await this.client!.get(`/subscriptions?phone=${encodeURIComponent(phone)}`);
    return response.data;
  }

  /**
   * Update subscriber information
   */
  private async updateSubscriber(phone: string, data: Partial<AttentiveSubscriberCreateRequest>): Promise<AttentiveSubscriberResponse> {
    // Since there's no direct update endpoint, we re-subscribe with updated information
    const requestBody: any = {
      user: {
        phone: phone,
        email: data.email
      },
      subscriptionType: AttentiveSubscriptionType.MARKETING,
      singleOptIn: data.opt_in_method === AttentiveOptInMethod.SINGLE_OPT_IN
    };

    // Prepare external identifiers for name and custom attributes
    const customIdentifiers: Array<{ name: string; value: string }> = [];

    // Add first_name and last_name if provided
    if (data.first_name) {
      customIdentifiers.push({
        name: 'first_name',
        value: data.first_name
      });
    }

    if (data.last_name) {
      customIdentifiers.push({
        name: 'last_name',
        value: data.last_name
      });
    }

    // Add custom attributes
    if (data.custom_attributes && Object.keys(data.custom_attributes).length > 0) {
      Object.entries(data.custom_attributes).forEach(([name, value]) => {
        customIdentifiers.push({
          name,
          value: String(value)
        });
      });
    }

    // Add externalIdentifiers if we have any
    if (customIdentifiers.length > 0) {
      requestBody.externalIdentifiers = {
        customIdentifiers
      };
    }

    // Add signUpSourceId or locale as required by the API
    if (data.signUpSourceId) {
      requestBody.signUpSourceId = data.signUpSourceId;
    } else if (data.locale) {
      // Parse locale string (e.g., 'en_US') into language and country
      const [language, country] = data.locale.split('_');
      if (language && country) {
        requestBody.locale = {
          language: language.toLowerCase(),
          country: country.toUpperCase()
        };
      } else {
        // Fallback to default locale structure
        requestBody.locale = {
          language: 'en',
          country: 'US'
        };
      }
    } else {
      // Default fallback - use a default locale object if neither is provided
      requestBody.locale = {
        language: 'en',
        country: 'US'
      };
    }

    const response = await this.client!.post('/subscriptions', requestBody);

    return response.data;
  }

  /**
   * Unsubscribe a subscriber
   */
  private async unsubscribeSubscriber(phone: string): Promise<AttentiveApiResponse> {
    const response = await this.client!.post('/subscriptions/unsubscribe', {
      user: {
        phone: phone
      },
      subscriptions: [
        {
          type: 'MARKETING',
          channel: 'TEXT'
        }
      ]
    });
    return response.data;
  }

  /**
   * Track a custom event
   */
  private async trackEvent(data: AttentiveCustomEvent): Promise<AttentiveEventResponse> {
    const response = await this.client!.post('/events', {
      phone: data.phone,
      email: data.email,
      event_name: data.event_name,
      properties: data.properties,
      occurred_at: data.occurred_at || new Date().toISOString()
    });

    return response.data;
  }

  /**
   * Track multiple events in batch
   */
  private async trackEventBatch(events: AttentiveCustomEvent[]): Promise<AttentiveApiResponse<AttentiveEventResponse[]>> {
    const response = await this.client!.post('/events/batch', {
      events: events.map(event => ({
        phone: event.phone,
        email: event.email,
        event_name: event.event_name,
        properties: event.properties,
        occurred_at: event.occurred_at || new Date().toISOString()
      }))
    });

    return response.data;
  }

  /**
   * Test the API connection
   */
  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      if (!this.isInitialized()) {
        return {
          success: false,
          message: "Attentive service not initialized. Please check your API configuration."
        };
      }

      // Test with a simple API call - try to get subscriptions for a test phone
      // This will return 200 even if no subscriptions exist, confirming API access
      const response = await this.client!.get('/subscriptions?phone=%2B10000000000');

      return {
        success: true,
        message: `Connection successful. API responded with status ${response.status}`
      };
    } catch (error) {
      console.error('Attentive connection test failed:', error);

      if (error instanceof AttentiveApiError) {
        return {
          success: false,
          message: `API Error: ${error.message} (Code: ${error.code})`
        };
      }

      return {
        success: false,
        message: `Connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }
}

// Export singleton instance
const attentiveService = new AttentiveService();
export default attentiveService;
