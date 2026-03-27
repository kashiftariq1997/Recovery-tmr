/**
 * Represents the payload for the "I Feel Lucky" POST API.
 */
export interface PostIFeelLucky {
  product_id: string;
  variant_id: string;
  properties: PostIFeelLuckyProperties;
}

export interface PostIFeelLuckyProperties {
  customer_id?: string;
  name?: string;
  email?: string;
  phone: string;
  address: string;
  address2?: string;
  city: string;
  province?: string;
  zip: string;
  country: string;
  delivery_date?: string;
  occasion?: string;
  gift_message?: string;
  sms_consent?: boolean;
  marketing_consent?: boolean;
}

/**
 * Response structure for the "I Feel Lucky" API
 */
export interface IFeelLuckyResponse {
  operation: string;
  message: string;
  data: Record<string, any>;
}

/**
 * Validation interface for I Feel Lucky form data
 */
export interface IFeelLuckyValidation {
  isValid: boolean;
  errors: {
    product_id?: string[];
    variant_id?: string[];
    name?: string[];
    email?: string[];
    phone?: string[];
    address?: string[];
    city?: string[];
    zip?: string[];
    country?: string[];
    delivery_date?: string[];
    general?: string[];
  };
}

/**
 * Customer data extracted from I Feel Lucky submission
 */
export interface IFeelLuckyCustomerData {
  customerId?: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: {
    address1: string;
    city: string;
    province?: string;
    zip: string;
    country: string;
  };
}

/**
 * Order data for I Feel Lucky submission
 */
export interface IFeelLuckyOrderData {
  productId: string;
  variantId: string;
  quantity: number;
  deliveryDate?: string;
  occasion?: string;
  giftMessage?: string;
  smsConsent: boolean;
}

/**
 * Campaign tracking data for I Feel Lucky
 */
export interface IFeelLuckyCampaignData {
  campaignId: string;
  source: string;
  submissionDate: string;
  userType: 'guest' | 'logged_in';
  customerLocale: string;
}

/**
 * Complete I Feel Lucky submission data
 */
export interface IFeelLuckySubmission {
  customer: IFeelLuckyCustomerData;
  order: IFeelLuckyOrderData;
  campaign: IFeelLuckyCampaignData;
}

/**
 * Processing status for I Feel Lucky submission
 */
export interface IFeelLuckyProcessingStatus {
  klaviyoStatus: 'pending' | 'success' | 'failed';
  attentiveStatus: 'pending' | 'success' | 'failed' | 'skipped';
  orderCreationStatus: 'pending' | 'success' | 'failed';
  errors: string[];
}

/**
 * Configuration for I Feel Lucky campaign
 */
export interface IFeelLuckyCampaignConfig {
  enabled: boolean;
  productId?: string;
  variantId?: string;
  maxSubmissionsPerDay?: number;
  requiredFields: string[];
  optionalFields: string[];
  klaviyoIntegration: {
    enabled: boolean;
    listId?: string;
  };
  attentiveIntegration: {
    enabled: boolean;
    signUpSourceId?: string;
  };
}

/**
 * Analytics data for I Feel Lucky submissions
 */
export interface IFeelLuckyAnalytics {
  totalSubmissions: number;
  successfulSubmissions: number;
  failedSubmissions: number;
  conversionRate: number;
  topCountries: Array<{
    country: string;
    count: number;
  }>;
  topProducts: Array<{
    productId: string;
    productTitle: string;
    count: number;
  }>;
  submissionsByDate: Array<{
    date: string;
    count: number;
  }>;
}

/**
 * Type guard to validate I Feel Lucky payload
 */
export function isValidIFeelLuckyPayload(data: any): data is PostIFeelLucky {
  return (
    typeof data === 'object' &&
    data !== null &&
    typeof data.product_id === 'string' &&
    typeof data.variant_id === 'string' &&
    typeof data.properties === 'object' &&
    data.properties !== null &&
    typeof data.properties.phone === 'string' &&
    typeof data.properties.address === 'string' &&
    typeof data.properties.city === 'string' &&
    typeof data.properties.zip === 'string' &&
    typeof data.properties.country === 'string'
  );
}

/**
 * Helper function to extract customer name from properties
 */
export function extractCustomerName(properties: PostIFeelLuckyProperties): { firstName: string; lastName: string } {
  if (properties.name) {
    const nameParts = properties.name.trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';
    return { firstName, lastName };
  }
  return { firstName: '', lastName: '' };
}

/**
 * Helper function to format phone number for display
 */
export function formatPhoneForDisplay(phone: string): string {
  // Remove all non-digit characters
  const digits = phone.replace(/\D/g, '');

  // Format US phone numbers as (XXX) XXX-XXXX
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }

  // Format US phone numbers with country code as +1 (XXX) XXX-XXXX
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }

  // Return original for international numbers
  return phone;
}

/**
 * Helper function to validate email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Helper function to validate phone number format
 */
export function isValidPhoneNumber(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

// Constants for form validation
export const COUNTRY_LIST = [
  'United States',
  'Canada',
  'United Kingdom',
  'Australia',
  'Germany',
  'France',
  'Italy',
  'Spain',
  'Netherlands',
  'Belgium',
  'Switzerland',
  'Austria',
  'Sweden',
  'Norway',
  'Denmark',
  'Finland',
  'Portugal',
  'Ireland',
  'Luxembourg',
  'Japan',
  'South Korea',
  'Singapore',
  'Hong Kong',
  'New Zealand'
];

export const COUNTRY_PROVINCE_MAP: Record<string, string[]> = {
  'United States': [
    'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut',
    'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa',
    'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan',
    'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire',
    'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio',
    'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota',
    'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia',
    'Wisconsin', 'Wyoming', 'District of Columbia', 'Armed Forces Americas', 'Armed Forces Europe',
    'Armed Forces Pacific'
  ],
  'Canada': [
    'Alberta', 'British Columbia', 'Manitoba', 'New Brunswick', 'Newfoundland and Labrador',
    'Northwest Territories', 'Nova Scotia', 'Nunavut', 'Ontario', 'Prince Edward Island',
    'Quebec', 'Saskatchewan', 'Yukon'
  ]
};

export const ALLOWED_OCCASIONS = [
  'birthday',
  'anniversary',
  'wedding',
  'thank_you',
  'just_because'
];
