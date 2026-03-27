import { ApiKeySession, EventsApi, ProfilesApi, ListsApi } from 'klaviyo-api';
import { klaviyoQueue } from '../pqueue.server';

/**
 * KlaviyoService provides methods to interact with the Klaviyo API
 * for tracking events and managing customer profiles.
 */
class KlaviyoService {
  private session: ApiKeySession | null = null;
  private eventsApi: EventsApi | null = null;
  private profilesApi: ProfilesApi | null = null;
  private listsApi: ListsApi | null = null;

  /**
   * Initialize the Klaviyo service with an API key
   * @param apiKey - The Klaviyo private API key
   */
  initialize(apiKey: string): void {
    if (!apiKey) {
      console.error('Klaviyo API key is required for initialization');
      this.session = null;
      this.eventsApi = null;
      this.profilesApi = null;
      this.listsApi = null;
      return;
    }

    this.session = new ApiKeySession(apiKey);
    this.eventsApi = new EventsApi(this.session);
    this.profilesApi = new ProfilesApi(this.session);
    this.listsApi = new ListsApi(this.session);
  }

  /**
   * Check if the service is properly initialized
   */
  isInitialized(): boolean {
    return this.session !== null && this.eventsApi !== null && this.profilesApi !== null && this.listsApi !== null;
  }

  /**
   * Get the events API instance
   * Throws an error if the service is not initialized
   */
  getEventsApi(): EventsApi {
    if (!this.eventsApi) {
      throw new Error('KlaviyoService is not initialized. Call initialize() with an API key first.');
    }
    return this.eventsApi;
  }

  /**
   * Get the profiles API instance
   * Throws an error if the service is not initialized
   */
  getProfilesApi(): ProfilesApi {
    if (!this.profilesApi) {
      throw new Error('KlaviyoService is not initialized. Call initialize() with an API key first.');
    }
    return this.profilesApi;
  }

  /**
   * Get the lists API instance
   * Throws an error if the service is not initialized
   */
  getListsApi(): ListsApi {
    if (!this.listsApi) {
      throw new Error('KlaviyoService is not initialized. Call initialize() with an API key first.');
    }
    return this.listsApi;
  }

  /**
   * Execute any Klaviyo API call with rate limiting through the queue system
   * @param apiCall - Function that makes the Klaviyo API call
   * @param retries - Number of retries for 429 errors (default: 3)
   * @returns Promise resolving to the API call result
   *
   * @example
   * ```typescript
   * const result = await klaviyoService.executeWithRateLimit(() =>
   *   eventsApi.createEvent({ data: eventData })
   * );
   * ```
   */
  async executeWithRateLimit<T>(
    apiCall: () => Promise<T>,
    retries: number = 3
  ): Promise<T> {
    const response = await klaviyoQueue.add(() =>
      this.executeWithRetry<T>(apiCall, retries)
    );

    return response as T;
  }

  /**
   * Internal method to handle API call execution with retry logic for 429 errors
   * @param apiCall - The API call function to execute
   * @param retriesLeft - Number of retries remaining
   * @returns Promise resolving to the API call result
   * @private
   */
  private async executeWithRetry<T>(
    apiCall: () => Promise<T>,
    retriesLeft: number
  ): Promise<T> {
    try {
      const result = await apiCall();
      return result;
    } catch (error: any) {
      // Handle 429 rate limit errors
      if (error.status === 429 && retriesLeft > 0) {
        // Get retry delay from Retry-After header or use exponential backoff
        const retryAfter = error.headers?.['retry-after'] || error.response?.headers?.['retry-after'];
        const waitTime = retryAfter
          ? parseInt(retryAfter) * 1000
          : this.calculateBackoffDelay(3 - retriesLeft);

        console.warn(`Klaviyo rate limit hit. Retrying after ${waitTime}ms. Retries left: ${retriesLeft - 1}`);

        await new Promise(resolve => setTimeout(resolve, waitTime));
        return this.executeWithRetry(apiCall, retriesLeft - 1);
      }

      // Handle other retryable errors (5xx server errors, network issues)
      if (retriesLeft > 0 && this.isRetryableError(error)) {
        const waitTime = this.calculateBackoffDelay(3 - retriesLeft);
        console.warn(`Klaviyo request failed. Retrying after ${waitTime}ms. Retries left: ${retriesLeft - 1}`, error);

        await new Promise(resolve => setTimeout(resolve, waitTime));
        return this.executeWithRetry(apiCall, retriesLeft - 1);
      }

      // Re-throw error if not retryable or no retries left
      throw error;
    }
  }

  /**
   * Calculates exponential backoff delay with jitter
   * @param attempt - The attempt number (0-based)
   * @returns Delay in milliseconds
   * @private
   */
  private calculateBackoffDelay(attempt: number): number {
    // Exponential backoff: 1s, 2s, 4s with jitter
    const baseDelay = Math.pow(2, attempt) * 1000;
    const jitter = Math.random() * 0.3 * baseDelay; // Up to 30% jitter
    return Math.min(baseDelay + jitter, 30000); // Cap at 30 seconds
  }

  /**
   * Determines if an error is retryable
   * @param error - The error to check
   * @returns True if the error should be retried
   * @private
   */
  private isRetryableError(error: any): boolean {
    // Retry on network errors, timeouts, and 5xx server errors
    const status = error.status || error.response?.status;

    // 5xx server errors
    if (status >= 500 && status < 600) return true;

    // Network/connection errors
    if (error.code === 'ECONNRESET' || error.code === 'ENOTFOUND' ||
      error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') return true;

    // Timeout errors
    if (error.name === 'AbortError' || error.message?.includes('timeout')) return true;

    return false;
  }
}

// Export a singleton instance
const klaviyoService = new KlaviyoService();
export default klaviyoService;