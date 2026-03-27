import type { AzureTier } from "./AzureTier";
import type { StagedUploadTargetGenerateUploadResource } from "./codegen/admin/admin.types";

export interface ProxyParams {
  shop: string;
  path_prefix: string;
  logged_in_customer_id: string;
  signature: string;
  timestamp: string;

  [key: string]: string;
}

export interface LoaderSearchParams {
  embedded: string;
  hmac: string;
  host: string;
  id_token: string;
  locale: string;
  session: string;
  shop: string;
  timestamp: string;
}

export enum GID {
  ABANDONEDCHECKOUT = "gid://shopify/AbandonedCheckout/",
  ARTICLE = "gid://shopify/Article/",
  BLOG = "gid://shopify/Blog/",
  COLLECTION = "gid://shopify/Collection/",
  PRODUCT = "gid://shopify/Product/",
  PRODUCTVARIANT = "gid://shopify/ProductVariant/",
  SHOP = "gid://shopify/Shop/",
  CUSTOMER = "gid://shopify/Customer/",
  METAFIELD = "gid://shopify/Metafield/",
  MARKET = "gid://shopify/Market/",
  DELIVERYCARRIERSERVICE = "gid://shopify/DeliveryCarrierService/",
  METAFIELDDEFINITION = "gid://shopify/MetafieldDefinition/",
  METAOBJECT = "gid://shopify/Metaobject/",
  METAOBJECTDEFINITION = "gid://shopify/MetaobjectDefinition/",
  MENU = "gid://shopify/Menu/",
  PUBLICATION = "gid://shopify/Publication/",
  ORDER = "gid://shopify/Order/",
}

export type ShopifyIdParsed = {
  id: string;
  gid: string;
  type: GID;
};

export interface MediaUploadOptions {
  alt?: string;
  contentType?: string;
  resource?: StagedUploadTargetGenerateUploadResource;
  fileSize?: string | number;
  skipProcessing?: boolean; // If true, returns ID without waiting for processing
}

export type CustomResponseData = {
  operation: CustomResponseOperation;
  message: CustomResponseMessage | null;

  data?: any;
  error?: any;
  meta?: any;

  form?: CustomResponseDataFormError;
};

export type CustomResponseDataFormError = {
  posted_successfully: boolean;
  errors?: CustomResponseDataFormFieldError[] | null;
};

export type CustomResponseDataFormFieldError = {
  field: string;
  messages: ValidationFieldError[];
};

export enum CustomResponseOperation {
  FAILURE = "failure",
  SUCCESS = "success",
  LOADING = "loading",
}

export enum CustomResponseMessage {
  VALIDATION = "validation",
  UNAUTHORIZED = "unauthorized",
  DATABASE = "database",
  UNKNOWN = "unknown",
  SHOPIFY_GRAPHQL_ERROR = "shopify_graphql_error",
  INVALID_REQUEST_BODY = "invalid_request_body",

  // Variant-related messages
  VARIANT_NOT_FOUND = "variant_not_found",

  // Product-related messages
  PRODUCT_NOT_FOUND = "product_not_found",

  // Customer-related messages
  CUSTOMER_NOT_FOUND = "customer_not_found",

  // Model application-related messages
  MODEL_APPLICATION_ALREADY_EXISTS = "model_application_already_exists",
  MODEL_APPLICATION_CREATE_SUCCESS = "model_application_create_success",
  MODEL_NOT_FOUND = "model_not_found",

  // File-related messages
  FILE_CREATE_SUCCESS = "file_create_success",
  FILE_CREATE_FAIL = "file_create_fail",
  FILE_DELETE_SUCCESS = "file_delete_success",
  FILE_UPLOAD_FAIL = "file_upload_fail",
  FILE_UPLOAD_SUCCESS = "file_upload_success",

  // Campaign-related messages
  // Campaign: I Feel Lucky
  I_FEEL_LUCKY_SUBMIT_SUCCESS = "i_feel_lucky_submit_success",
  I_FEEL_LUCKY_SUBMIT_FAIL = "i_feel_lucky_submit_fail",
  I_FEEL_LUCKY_ALREADY_SUBMITTED = "i_feel_lucky_already_submitted",
  I_FEEL_LUCKY_CREATE_FAILURE = "i_feel_lucky_create_failure",
}

export enum ValidationFieldError {
  // General validation errors
  REQUIRED = "required",
  INVALID = "invalid",
  NOT_UNIQUE = "not_unique",
  NOT_FOUND = "not_found",
  NOT_AUTHORIZED = "not_authorized",
  NOT_ALLOWED = "not_allowed",
  NOT_MATCHING = "not_matching",

  // File-related validation errors
  UNSUPPORTED_FILE_TYPE = "unsupported_file_type",
  UNSUPPORTED_FILE_SIZE = "unsupported_file_size",

  // Format-specific validation errors
  INVALID_EMAIL = "invalid_email",
  INVALID_PHONE = "invalid_phone",
  INVALID_URL = "invalid_url",
  INVALID_DATE = "invalid_date",
  INVALID_TIME = "invalid_time",
  INVALID_CURRENCY = "invalid_currency",

  // Length-related validation errors
  MIN_LENGTH_3 = "min_length_3",
  MIN_LENGTH_5 = "min_length_5",
  MIN_LENGTH_8 = "min_length_8",
  MAX_LENGTH_30 = "max_length_30",
  MAX_LENGTH_40 = "max_length_40",
  MAX_LENGTH_255 = "max_length_255",
  MAX_LENGTH_500 = "max_length_500",

  // Array-related validation errors
  ARRAY_MAX_LENGTH_5 = "array_max_length_5",
  ARRAY_MIN_LENGTH_1 = "array_min_length_1",
  ARRAY_DUPLICATE_VALUES_NOT_ALLOWED = "array_duplicate_values_not_allowed",

  // String-related validation errors
  REQUIRES_UPPERCASE = "requires_uppercase",
  REQUIRES_LOWERCASE = "requires_lowercase",
  REQUIRES_NUMBER = "requires_number",
  REQUIRES_SPECIAL_CHAR = "requires_special_char",

  // Date-related validation errors
  DATE_IN_PAST = "date_in_past",
  DATE_IN_FUTURE = "date_in_future",
  DATE_NOT_IN_RANGE = "date_not_in_range",
  MIN_AGE_18 = "min_age_18",
  MIN_AGE_21 = "min_age_21",
  MAX_AGE_100 = "max_age_100",

  // Campaign-related messages
  // Campaign: I Feel Lucky
  MARKETING_CONSENT_REQUIRED = "marketing_consent_required",
  SMS_CONSENT_REQUIRED = "sms_consent_required",
}

export enum AuthenticateAppProxyType {
  PUBLIC = "public",
  PROTECTED = "protected",
  PUBLIC_API = "public_api",
  PROTECTED_API = "protected_api",
}

/**
 * Standard HTTP methods
 */
export enum HttpMethod {
  GET = "GET",
  POST = "POST",
  PUT = "PUT",
  PATCH = "PATCH",
  DELETE = "DELETE",
  HEAD = "HEAD",
  OPTIONS = "OPTIONS",
}

export enum AdminOperationType {
  // Export operations
  EXPORT_PRODUCT_STANDARD = "EXPORT_PRODUCT_STANDARD",
  // Publication operations - Products
  PUBLICATION_PUBLISH_ALL_PRODUCTS = "PUBLICATION_PUBLISH_ALL_PRODUCTS",
  PUBLICATION_UNPUBLISH_ALL_PRODUCTS = "PUBLICATION_UNPUBLISH_ALL_PRODUCTS",
  PUBLICATION_PUBLISH_PRODUCTS_EXECUTION = "PUBLICATION_PUBLISH_PRODUCTS_EXECUTION",
  PUBLICATION_UNPUBLISH_PRODUCTS_EXECUTION = "PUBLICATION_UNPUBLISH_PRODUCTS_EXECUTION",
  // Publication operations - Collections
  PUBLICATION_PUBLISH_ALL_COLLECTIONS = "PUBLICATION_PUBLISH_ALL_COLLECTIONS",
  PUBLICATION_UNPUBLISH_ALL_COLLECTIONS = "PUBLICATION_UNPUBLISH_ALL_COLLECTIONS",
  PUBLICATION_PUBLISH_COLLECTIONS_EXECUTION = "PUBLICATION_PUBLISH_COLLECTIONS_EXECUTION",
  PUBLICATION_UNPUBLISH_COLLECTIONS_EXECUTION = "PUBLICATION_UNPUBLISH_COLLECTIONS_EXECUTION",
  // Abandoned checkout operations
  ABANDONED_CHECKOUTS_SYNC = "ABANDONED_CHECKOUTS_SYNC",
  // Inventory operations
  INVENTORY_GET_ALL_ITEMS = "INVENTORY_GET_ALL_ITEMS",
  INVENTORY_BULK_TOGGLE_ACTIVATION = "INVENTORY_BULK_TOGGLE_ACTIVATION",
  // Package protection operations
  PACKAGE_PROTECTION_BULK_FULFILLMENT = "PACKAGE_PROTECTION_BULK_FULFILLMENT",
  // Translation operations
  TRANSLATION_SYNC_RESOURCES = "TRANSLATION_SYNC_RESOURCES",
  TRANSLATION_CREATE_ENTRIES = "TRANSLATION_CREATE_ENTRIES",
  TRANSLATION_RETRY_REGISTRATION = "TRANSLATION_RETRY_REGISTRATION",
  TRANSLATION_FORCE_REGISTER_ALL = "TRANSLATION_FORCE_REGISTER_ALL",
  // Okendo recovery operations
  OKENDO_RECOVERY_GET_ALL_PRODUCTS = "OKENDO_RECOVERY_GET_ALL_PRODUCTS",
  // Price management operations
  PRICE_SYNC = "PRICE_SYNC",
  PRICE_UPDATE = "PRICE_UPDATE",
  PRICE_ROLLBACK = "PRICE_ROLLBACK",
  PRICE_RULE_APPLICATION = "PRICE_RULE_APPLICATION",
  PRICE_HISTORY_EXPORT = "PRICE_HISTORY_EXPORT",
  COST_SYNC = "COST_SYNC",
  // Example to follow.
  // ROUTE_NAME_OPERATION_NAME = 'ROUTE_NAME_OPERATION_NAME',
  CUSTOM_OPERATION = "CUSTOM_OPERATION",
}

/**
 * Interface representing the structure of the XML response from a staged upload
 */
export type StagedUploadXmlResponse = {
  PostResponse: {
    Location: string; // URL of the uploaded file
    Bucket: string; // Storage bucket name
    Key: string; // File path/key in the bucket
    ETag: string; // Entity tag (hash) for the uploaded file
  };
};

export type ShopSettings = {
  ups?: {
    auth_method?: "AUTH_CODE" | "CLIENT_CREDENTIALS" | null;
    client_access_token?: {
      app_name?: string | null;
      token_type?: string | null;
      issued_at?: string | null;
      client_id?: string | null;
      access_token?: string | null;
      scope?: string | null;
      expires_in?: number | null;
      refresh_count?: number | null;
      status?: string | null;
    };
    access_token?: {
      code?: string | null;
      app_name?: string | null;
      refresh_token_expires_in?: number | null;
      refresh_token_status?: string | null;
      token_type?: string | null;
      issued_at?: string | null;
      refresh_token_issued_at?: string | null;
      client_id?: string | null;
      access_token?: string | null;
      refresh_token?: string | null;
      scope?: string | null;
      expires_in?: number | null;
      refresh_count?: number | null;
      status?: string | null;
    };
  };
  carrier_service?: {
    /** Default callback URL for carrier service */
    defaultCallbackUrl?: string;
    /** Standard service name prefix */
    serviceNamePrefix?: string;
    /** Whether to automatically apply to all shipping profiles */
    autoApplyToProfiles?: boolean;
    /** Custom service parameters */
    customParameters?: Record<string, any>;
  };
  klaviyo?: {
    /** Klaviyo private API key */
    apiKey?: string | null;
    /** Whether Klaviyo integration is enabled */
    enabled?: boolean;
    /** Newsletter list ID for email marketing */
    emailListId?: string | null;
    /** Newsletter list ID for SMS marketing */
    smsListId?: string | null;
    /** Track events configuration */
    trackEvents?: {
      orderPlaced?: boolean;
      orderFulfilled?: boolean;
      orderCancelled?: boolean;
      orderRefunded?: boolean;
      productViewed?: boolean;
      productAddedToCart?: boolean;
    };
  };
  attentive?: {
    /** Attentive API key */
    apiKey?: string | null;
    /** Whether Attentive integration is enabled */
    enabled?: boolean;
    /** Sign up source ID for API calls */
    signUpSourceId?: string;
    /** Default locale for subscriptions */
    locale?: string;
    /** Opt-in method for SMS subscriptions */
    optInMethod?: "SINGLE_OPT_IN" | "DOUBLE_OPT_IN" | "CONFIRMED_OPT_IN";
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
  };
  deepl?: {
    /** Whether DeepL translation is enabled */
    enabled?: boolean;
    /** DeepL API key */
    apiKey?: string | null;
    /** Formality preference for translations */
    formalityPreference?: "default" | "more" | "less";
    /** Whether to preserve formatting in translations */
    preserveFormatting?: boolean;
  };
  translation?: {
    /** Whether translation service is enabled */
    enabled?: boolean;
    /** Translation provider type */
    provider?: "deepl" | "azure";
    /** Provider-specific configuration */
    config?: {
      /** DeepL API key */
      apiKey?: string;
      /** DeepL formality preference */
      formalityPreference?: "default" | "more" | "less";
      /** DeepL preserve formatting */
      preserveFormatting?: boolean;
      /** Azure primary subscription key */
      subscriptionKey?: string;
      /** Azure secondary subscription key (for failover) */
      subscriptionKeySecondary?: string;
      /** Azure region */
      region?: string;
      /** Azure endpoint */
      endpoint?: string;
      /** Azure subscription tier for rate limiting optimization */
      tier?: AzureTier;
    };
    /** Translation operation configuration */
    operations?: {
      /** Maximum retries for failed operations */
      maxRetries?: number;
      /** Retry delay in milliseconds (for rate limit recovery) */
      retryDelay?: number;
    };
  };
  packageProtection?: {
    /** Whether package protection is enabled */
    enabled?: boolean;
    /** Implementation type: plus for Shopify Plus, standard for other plans */
    implementationType?: "plus" | "standard";
    /** Product ID for the package protection product */
    productId?: string | null;
    /** Default variant ID for the package protection product (mainly for Plus) */
    variantId?: string | null;
    /** Protection percentage (0-100) */
    protectionPercentage?: number;
    /** Markets configuration with ISO codes and max order values */
    marketsConfig?: Array<{
      /** Country ISO code (e.g., 'US', 'CA', 'GB') */
      iso: string;
      /** Maximum order value that can be covered by protection for this market */
      maxOrderValue: number;
    }>;
    /** Configuration for standard plan implementation */
    standardConfig?: {
      /** Minimum price for variants */
      minPrice?: number;
      /** Maximum price for variants */
      maxPrice?: number;
      /** Number of variants to create */
      variantCount?: number;
    };
  };
  abandonedCheckout?: {
    /** Whether abandoned checkout offers are enabled */
    enabled?: boolean;
    /** Array of product variant IDs to offer as free items */
    variantIds?: string[];
    /** Discount code to apply when a product is selected */
    discountCode?: string;
    /** Regex pattern to test cart items (optional) */
    regexTest?: string;
    /** Regex pattern to exclude products (optional) */
    excludedProducts?: string;
    /** Markets configuration with ISO codes and minimum cart values */
    marketsConfig?: Array<{
      /** Country ISO code (e.g., 'US', 'CA', 'GB') */
      iso: string;
      /** Minimum cart value required for this market (also serves as progress bar threshold) */
      min_cart_value: number;
    }>;
  };
  productsDiscounter?: {
    /** Whether the products discounter is enabled */
    enabled?: boolean;
    /** Product variant GID to offer and discount */
    variantId?: string;
    /** Minimum cart total to trigger the discount */
    minCartTotal?: number;
    /** Target discounted price */
    discountedPrice?: number;
    /** Original price to display as compare-at (strikethrough) in the checkout UI */
    originalPrice?: number;
  };
};
