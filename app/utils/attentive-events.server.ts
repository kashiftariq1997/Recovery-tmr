import type { Session } from "@shopify/shopify-api";
import { initializeAttentiveFromSession } from "./attentive.server";
import attentiveService from "../services/attentive.server";
import { AttentiveCustomEvent, IFeelLuckyAttentiveData } from "../types/Attentive";

/**
 * Track a custom event in Attentive
 * @param session - The Shopify session
 * @param phone - Customer phone number
 * @param eventName - Name of the event to track
 * @param properties - Event properties
 * @param email - Optional customer email
 * @returns Promise<boolean> - Whether the event was tracked successfully
 */
export async function trackCustomEvent(
  session: Session,
  phone: string,
  eventName: string,
  properties: Record<string, any> = {},
  email?: string
): Promise<boolean> {
  try {
    const initialized = await initializeAttentiveFromSession(session);
    if (!initialized) {
      console.warn('Cannot track event: Attentive service not initialized');
      return false;
    }

    if (!phone || !isValidPhoneNumber(phone)) {
      console.warn('Cannot track event: Invalid phone number');
      return false;
    }

    const apiClient = attentiveService.getApiClient();

    const eventData: AttentiveCustomEvent = {
      phone: normalizePhoneNumber(phone),
      email: email,
      event_name: eventName,
      properties: {
        source: 'tmr_app',
        ...properties
      },
      occurred_at: new Date().toISOString()
    };

    const response = await apiClient.events.track(eventData);

    if (response.data) {
      console.log(`Successfully tracked event "${eventName}" for ${phone}`);
      return true;
    } else {
      console.error('Failed to track event: No data in response');
      return false;
    }

  } catch (error) {
    console.error(`Error tracking event "${eventName}":`, error);
    return false;
  }
}

/**
 * Track I Feel Lucky campaign submission event
 * @param session - The Shopify session
 * @param data - Campaign submission data
 * @returns Promise<boolean> - Whether the event was tracked successfully
 */
export async function trackIFeelLuckyCampaignEvent(
  session: Session,
  data: IFeelLuckyAttentiveData
): Promise<boolean> {
  return trackCustomEvent(
    session,
    data.phone,
    'I Feel Lucky Campaign Submission',
    {
      campaign_id: data.campaignId,
      product_id: data.productId,
      variant_id: data.variantId,
      submission_date: data.submissionDate,
      user_type: data.userType,
      ...(data.customerId && { customer_id: data.customerId }),
      form_data: data.formData,
      sms_consent: true, // They consented to SMS by submitting with SMS checkbox
      source: 'tmr_app_i_feel_lucky'
    },
    data.email
  );
}

/**
 * Track order placed event
 * @param session - The Shopify session
 * @param phone - Customer phone number
 * @param orderData - Order information
 * @param email - Optional customer email
 * @returns Promise<boolean> - Whether the event was tracked successfully
 */
export async function trackOrderPlaced(
  session: Session,
  phone: string,
  orderData: {
    orderId: string;
    orderNumber: string;
    totalPrice: number;
    currency: string;
    items?: Array<{
      productId: string;
      variantId: string;
      quantity: number;
      price: number;
    }>;
  },
  email?: string
): Promise<boolean> {
  return trackCustomEvent(
    session,
    phone,
    'Order Placed',
    {
      order_id: orderData.orderId,
      order_number: orderData.orderNumber,
      total_price: orderData.totalPrice,
      currency: orderData.currency,
      items: orderData.items || [],
      source: 'tmr_app_order'
    },
    email
  );
}

/**
 * Track order fulfilled event
 * @param session - The Shopify session
 * @param phone - Customer phone number
 * @param orderData - Order fulfillment information
 * @param email - Optional customer email
 * @returns Promise<boolean> - Whether the event was tracked successfully
 */
export async function trackOrderFulfilled(
  session: Session,
  phone: string,
  orderData: {
    orderId: string;
    orderNumber: string;
    trackingNumber?: string;
    trackingUrl?: string;
  },
  email?: string
): Promise<boolean> {
  return trackCustomEvent(
    session,
    phone,
    'Order Fulfilled',
    {
      order_id: orderData.orderId,
      order_number: orderData.orderNumber,
      ...(orderData.trackingNumber && { tracking_number: orderData.trackingNumber }),
      ...(orderData.trackingUrl && { tracking_url: orderData.trackingUrl }),
      source: 'tmr_app_fulfillment'
    },
    email
  );
}

/**
 * Track batch events for better performance
 * @param session - The Shopify session
 * @param events - Array of events to track
 * @returns Promise<boolean> - Whether the batch was processed successfully
 */
export async function trackEventBatch(
  session: Session,
  events: Array<{
    phone: string;
    email?: string;
    eventName: string;
    properties?: Record<string, any>;
  }>
): Promise<boolean> {
  try {
    const initialized = await initializeAttentiveFromSession(session);
    if (!initialized) {
      console.warn('Cannot track batch events: Attentive service not initialized');
      return false;
    }

    const apiClient = attentiveService.getApiClient();

    const validEvents: AttentiveCustomEvent[] = events
      .filter(event => event.phone && isValidPhoneNumber(event.phone))
      .map(event => ({
        phone: normalizePhoneNumber(event.phone),
        email: event.email,
        event_name: event.eventName,
        properties: {
          source: 'tmr_app',
          ...event.properties
        },
        occurred_at: new Date().toISOString()
      }));

    if (validEvents.length === 0) {
      console.warn('No valid events to track in batch');
      return false;
    }

    const response = await apiClient.events.trackBatch(validEvents);

    if (response.data) {
      console.log(`Successfully tracked ${validEvents.length} events in batch`);
      return true;
    } else {
      console.error('Failed to track batch events: No data in response');
      return false;
    }

  } catch (error) {
    console.error('Error tracking batch events:', error);
    return false;
  }
}

/**
 * Basic phone number validation
 * @param phone - Phone number to validate
 * @returns boolean - Whether the phone number appears valid
 */
function isValidPhoneNumber(phone: string): boolean {
  if (!phone || typeof phone !== 'string') {
    return false;
  }

  // Remove all non-digit characters
  const digitsOnly = phone.replace(/\D/g, '');

  // Check for reasonable phone number length (10-15 digits)
  return digitsOnly.length >= 10 && digitsOnly.length <= 15;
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

  // Add + prefix if not present
  if (!digitsOnly.startsWith('+')) {
    return '+' + digitsOnly;
  }

  return digitsOnly;
}
