import type { Session } from "@shopify/shopify-api";
import { initializeAttentiveFromSession } from "./attentive.server";
import attentiveService from "../services/attentive.server";
import {
  AttentiveSubscriberCreateRequest,
  AttentiveOptInMethod,
  AttentiveSubscriptionCreationStatus
} from "../types/Attentive";

export interface AttentiveSubscriptionOptions {
  phone: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  customAttributes?: Record<string, any>;
  source?: string;
  optInMethod?: AttentiveOptInMethod;
  signUpSourceId?: string;
  locale?: string;
}

/**
 * Subscribe a user to SMS marketing via Attentive
 * @param session - The Shopify session
 * @param options - Subscription options including phone, email, and profile data
 * @returns Promise<boolean> - Whether the subscription was successful
 */
export async function subscribeToSmsMarketing(
  session: Session,
  options: AttentiveSubscriptionOptions
): Promise<boolean> {
  try {
    // Initialize Attentive service
    const initialized = await initializeAttentiveFromSession(session);
    if (!initialized) {
      console.warn('Cannot subscribe to SMS: Attentive service not initialized');
      return false;
    }

    // Validate phone number format (basic validation)
    if (!options.phone || !isValidPhoneNumber(options.phone)) {
      console.warn('Cannot subscribe to SMS: Invalid phone number format');
      return false;
    }

    const apiClient = attentiveService.getApiClient();

    // Prepare subscription data
    const subscriptionData: AttentiveSubscriberCreateRequest = {
      phone: normalizePhoneNumber(options.phone),
      email: options.email,
      first_name: options.firstName,
      last_name: options.lastName,
      custom_attributes: {
        source: 'tmr_app',
        ...options.customAttributes
      },
      source: options.source || 'tmr_i_feel_lucky',
      opt_in_method: options.optInMethod || AttentiveOptInMethod.SINGLE_OPT_IN,
      signUpSourceId: options.signUpSourceId,
      locale: options.locale
    };

    // Create or update subscriber
    try {
      const response = await apiClient.subscribers.create(subscriptionData);

      // Check the response structure according to Attentive API documentation
      // API returns 202 Accepted with subscriptionResponses array
      if (response && response.subscriptionResponses && response.subscriptionResponses.length > 0) {
        const subscriptionStatus = response.subscriptionResponses[0].subscriptionCreationStatus;

        if (subscriptionStatus === AttentiveSubscriptionCreationStatus.NEWLY_CREATED) {
          console.log(`Successfully subscribed ${options.phone} to SMS marketing (newly created)`);
          return true;
        } else if (subscriptionStatus === AttentiveSubscriptionCreationStatus.ALREADY_EXISTS) {
          console.log(`Successfully subscribed ${options.phone} to SMS marketing (already exists)`);
          return true;
        } else {
          console.warn(`Unexpected subscription status: ${subscriptionStatus} for ${options.phone}`);
          return true; // Still consider it successful since we got a proper response
        }
      } else {
        console.error('Failed to subscribe to SMS: Invalid response structure', response);
        return false;
      }
    } catch (error: any) {
      // If subscriber already exists, try to update their information
      if (error.code === 'SUBSCRIBER_EXISTS' || error.statusCode === 409) {
        try {
          await apiClient.subscribers.update(subscriptionData.phone, {
            email: subscriptionData.email,
            first_name: subscriptionData.first_name,
            last_name: subscriptionData.last_name,
            custom_attributes: subscriptionData.custom_attributes
          });
          console.log(`Updated existing SMS subscriber ${options.phone}`);
          return true;
        } catch (updateError) {
          console.error('Failed to update existing SMS subscriber:', updateError);
          return false;
        }
      }

      throw error; // Re-throw if it's not a "subscriber exists" error
    }

  } catch (error) {
    // Enhanced error handling based on Attentive API documentation
    if (error instanceof Error && error.name === 'AttentiveApiError') {
      const attentiveError = error as any;
      const statusCode = attentiveError.statusCode;

      switch (statusCode) {
        case 400:
          console.error(`SMS subscription failed - Invalid parameter: ${error.message}. Reason: ${attentiveError.code}`);
          break;
        case 401:
          console.error(`SMS subscription failed - Unauthorized: ${error.message}. Check API credentials.`);
          break;
        case 403:
          console.error(`SMS subscription failed - Access Denied: ${error.message}. Check API permissions.`);
          break;
        case 404:
          console.error(`SMS subscription failed - Resource not found: ${error.message}. Check sign-up source ID.`);
          break;
        case 429:
          console.error(`SMS subscription failed - Rate limit exceeded: ${error.message}. Retry after some time.`);
          break;
        case 500:
          console.error(`SMS subscription failed - Internal server error: ${error.message}. Attentive API issue.`);
          break;
        default:
          console.error(`SMS subscription failed - AttentiveApiError (${statusCode}): ${error.message}. Reason: ${attentiveError.code}`);
      }
    } else {
      console.error('Error subscribing to SMS marketing (unexpected error):', error);
    }
    return false;
  }
}

/**
 * Unsubscribe a user from SMS marketing
 * @param session - The Shopify session  
 * @param phone - The phone number to unsubscribe
 * @returns Promise<boolean> - Whether the unsubscription was successful
 */
export async function unsubscribeFromSmsMarketing(
  session: Session,
  phone: string
): Promise<boolean> {
  try {
    const initialized = await initializeAttentiveFromSession(session);
    if (!initialized) {
      console.warn('Cannot unsubscribe from SMS: Attentive service not initialized');
      return false;
    }

    if (!isValidPhoneNumber(phone)) {
      console.warn('Cannot unsubscribe from SMS: Invalid phone number format');
      return false;
    }

    const apiClient = attentiveService.getApiClient();
    const normalizedPhone = normalizePhoneNumber(phone);

    await apiClient.subscribers.unsubscribe(normalizedPhone);
    console.log(`Successfully unsubscribed ${phone} from SMS marketing`);
    return true;

  } catch (error) {
    console.error('Error unsubscribing from SMS marketing:', error);
    return false;
  }
}

/**
 * Get subscriber information
 * @param session - The Shopify session
 * @param phone - The phone number to look up
 * @returns Promise<any | null> - Subscriber data or null if not found
 */
export async function getSubscriberInfo(
  session: Session,
  phone: string
): Promise<any | null> {
  try {
    const initialized = await initializeAttentiveFromSession(session);
    if (!initialized) {
      return null;
    }

    if (!isValidPhoneNumber(phone)) {
      return null;
    }

    const apiClient = attentiveService.getApiClient();
    const normalizedPhone = normalizePhoneNumber(phone);

    const response = await apiClient.subscribers.get(normalizedPhone);
    return response || null;

  } catch (error) {
    console.error('Error getting subscriber info:', error);
    return null;
  }
}

/**
 * Enhanced phone number validation for E.164 format
 * Based on Attentive API requirements: phone numbers must be in E.164 format
 * @param phone - Phone number to validate
 * @returns boolean - Whether the phone number appears valid for E.164 format
 */
function isValidPhoneNumber(phone: string): boolean {
  if (!phone || typeof phone !== 'string') {
    return false;
  }

  // Remove all non-digit characters for length check
  const digitsOnly = phone.replace(/\D/g, '');

  // E.164 format requirements:
  // - Total length: 7-15 digits (including country code)
  // - Must start with country code (1-3 digits)
  // - For US numbers: 11 digits total (+1 + 10 digits)
  if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    return false;
  }

  // Additional validation: if it looks like a US number (10 digits), it's valid
  // If it's 11 digits and starts with 1, it's likely a valid US number
  if (digitsOnly.length === 10 || (digitsOnly.length === 11 && digitsOnly.startsWith('1'))) {
    return true;
  }

  // For international numbers, accept 7-15 digits
  return digitsOnly.length >= 7 && digitsOnly.length <= 15;
}

/**
 * Normalize phone number to E.164 format
 * @param phone - Phone number to normalize
 * @returns string - Normalized phone number
 */
function normalizePhoneNumber(phone: string): string {
  if (!phone) return '';

  // Remove all non-digit characters
  let digitsOnly = phone.replace(/\D/g, '');

  // If it's a US number without country code, add +1
  if (digitsOnly.length === 10) {
    digitsOnly = '1' + digitsOnly;
  }

  // Add + prefix to create E.164 format
  return '+' + digitsOnly;
}
