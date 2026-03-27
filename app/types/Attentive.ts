/**
 * Attentive API TypeScript Definitions
 *
 * Types for integrating with Attentive SMS marketing platform
 * @see https://docs.attentivemobile.com/openapi/reference/
 */

// Base API Response Structure
export interface AttentiveApiResponse<T = any> {
  data?: T;
  errors?: AttentiveApiError[];
  meta?: {
    pagination?: {
      total: number;
      page: number;
      per_page: number;
      total_pages: number;
    };
  };
}

// Enums for Attentive API values
export enum AttentiveSubscriptionType {
  MARKETING = 'MARKETING',
  TRANSACTIONAL = 'TRANSACTIONAL'
}

export enum AttentiveSubscriptionChannel {
  TEXT = 'TEXT',
  EMAIL = 'EMAIL'
}

export enum AttentiveSubscriptionCreationStatus {
  NEWLY_CREATED = 'NEWLY_CREATED',
  ALREADY_EXISTS = 'ALREADY_EXISTS'
}

export enum AttentiveSubscriptionStatus {
  SUBSCRIBED = 'SUBSCRIBED',
  UNSUBSCRIBED = 'UNSUBSCRIBED',
  NEVER_SUBSCRIBED = 'NEVER_SUBSCRIBED'
}

export enum AttentiveOptInMethod {
  SINGLE_OPT_IN = 'SINGLE_OPT_IN',
  DOUBLE_OPT_IN = 'DOUBLE_OPT_IN',
  CONFIRMED_OPT_IN = 'CONFIRMED_OPT_IN'
}

export enum AttentiveEventStatus {
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED'
}

// Official API Response Types based on documentation
export interface AttentiveUserDto {
  phone: string;
  email?: string;
}

export interface AttentiveSubscriptionDto {
  type: AttentiveSubscriptionType;
  channel: AttentiveSubscriptionChannel;
}

export interface AttentiveSubscriptionResponseDto {
  subscription: AttentiveSubscriptionDto;
  subscriptionCreationStatus: AttentiveSubscriptionCreationStatus;
}

export interface AttentiveCreateSubscriptionResponse {
  user: AttentiveUserDto;
  externalIdentifiers?: {
    clientUserId?: string;
    shopifyId?: string;
    klaviyoId?: string;
    customIdentifiers?: Array<{
      name: string;
      value: string;
    }>;
  };
  subscriptionResponses: AttentiveSubscriptionResponseDto[];
}

// Subscriber Management Types
export interface AttentiveSubscriber {
  phone: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  custom_attributes?: Record<string, any>;
  subscribed_at?: string;
  unsubscribed_at?: string;
  subscription_status: AttentiveSubscriptionStatus;
}

/**
 * Attentive Subscriber Create Request
 * @see https://docs.attentive.com/openapi/reference/tag/Subscribers/
 * Note: Either signUpSourceId OR locale is required by the Attentive API
 */
export interface AttentiveSubscriberCreateRequest {
  phone: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  custom_attributes?: Record<string, any>;
  source?: string;
  opt_in_method?: AttentiveOptInMethod;
  /** Required if locale is not provided. Found in Sign-up Units tab (ID column) in Attentive platform */
  signUpSourceId?: string;
  /** Required if signUpSourceId is not provided. Format: en_US, es_ES, etc. */
  locale?: string;
}

// Use the official API response structure for subscription creation
export interface AttentiveSubscriberResponse extends AttentiveCreateSubscriptionResponse { }

// Event Tracking Types
export interface AttentiveCustomEvent {
  phone: string;
  email?: string;
  event_name: string;
  properties?: Record<string, any>;
  occurred_at?: string;
}

export interface AttentiveEventResponse extends AttentiveApiResponse<{
  event_id: string;
  status: AttentiveEventStatus;
}> { }

// Configuration Types for Shop Settings
export interface AttentiveSettings {
  /** Attentive API key */
  apiKey?: string | null;
  /** Whether Attentive integration is enabled */
  enabled?: boolean;
  /** Default source identifier for subscriptions */
  defaultSource?: string;
  /** Sign up source ID for API calls */
  signUpSourceId?: string;
  /** Default locale for subscriptions */
  locale?: string;
  /** Opt-in method preference */
  optInMethod?: AttentiveOptInMethod;
  /** Track events configuration */
  trackEvents?: {
    orderPlaced?: boolean;
    orderFulfilled?: boolean;
    orderCancelled?: boolean;
    orderRefunded?: boolean;
    productViewed?: boolean;
    productAddedToCart?: boolean;
    campaignSubmission?: boolean;
  };
  /** Rate limiting configuration */
  rateLimiting?: {
    requestsPerSecond?: number;
    burstLimit?: number;
  };
}

// API Client Types
export interface AttentiveApiClientConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
  retryAttempts?: number;
}

export interface AttentiveApiClient {
  subscribers: {
    create: (data: AttentiveSubscriberCreateRequest) => Promise<AttentiveSubscriberResponse>;
    get: (phone: string) => Promise<AttentiveSubscriberResponse>;
    update: (phone: string, data: Partial<AttentiveSubscriberCreateRequest>) => Promise<AttentiveSubscriberResponse>;
    unsubscribe: (phone: string) => Promise<AttentiveApiResponse>;
  };
  events: {
    track: (data: AttentiveCustomEvent) => Promise<AttentiveEventResponse>;
    trackBatch: (events: AttentiveCustomEvent[]) => Promise<AttentiveApiResponse<AttentiveEventResponse[]>>;
  };
}

// Rate Limiting Types
export interface AttentiveRateLimitInfo {
  limit: number;
  remaining: number;
  reset: number;
  retryAfter?: number;
}

// Error Types
export class AttentiveApiError extends Error {
  public readonly code: string;
  public readonly statusCode?: number;
  public readonly field?: string;
  public readonly rateLimitInfo?: AttentiveRateLimitInfo;

  constructor(
    message: string,
    code: string,
    statusCode?: number,
    field?: string,
    rateLimitInfo?: AttentiveRateLimitInfo
  ) {
    super(message);
    this.name = 'AttentiveApiError';
    this.code = code;
    this.statusCode = statusCode;
    this.field = field;
    this.rateLimitInfo = rateLimitInfo;
  }
}

// I Feel Lucky Campaign Specific Types
export interface IFeelLuckyAttentiveData {
  phone: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  campaignId: string;
  productId: string;
  variantId: string;
  submissionDate: string;
  userType: 'logged_in' | 'guest';
  customerId?: string;
  formData?: {
    occasion?: string;
    delivery_date?: string;
    has_gift_message?: boolean;
  };
}
