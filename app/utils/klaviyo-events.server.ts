import klaviyoService from "~/services/klaviyo.server";
import type { Session } from "@shopify/shopify-api";
import { initializeKlaviyoFromSession } from "./klaviyo.server";
import { EventCreateQueryV2ResourceObject } from "klaviyo-api";

/**
 * Base function to track any event to Klaviyo with rate limiting
 */
async function trackEvent(
  metricName: string,
  customerEmail: string,
  properties: Record<string, any> = {},
  profileProperties: Record<string, any> = {},
  profileId?: string
) {
  try {
    if (!klaviyoService.isInitialized()) {
      console.warn(`Cannot track event "${metricName}": Klaviyo service not initialized`);
      return false;
    }

    const eventsApi = klaviyoService.getEventsApi();

    const eventData = {
      type: 'event',
      attributes: {
        profile: profileId ? {
          data: {
            type: 'profile',
            id: profileId
          }
        } : {
          data: {
            type: 'profile',
            attributes: {
              email: customerEmail,
              ...profileProperties
            }
          }
        },
        metric: {
          data: {
            type: 'metric',
            attributes: {
              name: metricName,
              service: 'api'
            }
          }
        },
        properties: {
          ...properties
        },
        time: new Date()
      }
    } as EventCreateQueryV2ResourceObject;

    await klaviyoService.executeWithRateLimit(() =>
      eventsApi.createEvent({
        data: eventData
      })
    );
    return true;

  } catch (error) {
    console.error(`Failed to track event "${metricName}":`, error);
    return false;
  }
}

/**
 * Track when a customer places an order
 */
export async function trackOrderPlaced(
  session: Session,
  customerEmail: string,
  orderData: {
    orderId: string;
    total: number;
    currency: string;
    lineItems: Array<{
      productId: string;
      variantId: string;
      productName: string;
      quantity: number;
      price: number;
    }>;
  }
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    'Placed Order',
    customerEmail,
    {
      '$value': orderData.total,
      'order_id': orderData.orderId,
      'currency': orderData.currency,
      'line_items': orderData.lineItems.map(item => ({
        'product_id': item.productId,
        'variant_id': item.variantId,
        'product_name': item.productName,
        'quantity': item.quantity,
        'price': item.price
      }))
    }
  );
}

/**
 * Track when a customer views a product
 */
export async function trackProductViewed(
  session: Session,
  customerEmail: string,
  productData: {
    productId: string;
    productName: string;
    price: number;
    currency: string;
    category?: string;
  }
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    'Viewed Product',
    customerEmail,
    {
      'product_id': productData.productId,
      'product_name': productData.productName,
      'price': productData.price,
      'currency': productData.currency,
      'category': productData.category
    }
  );
}

/**
 * Track when a customer adds a product to cart
 */
export async function trackAddedToCart(
  session: Session,
  customerEmail: string,
  productData: {
    productId: string;
    variantId: string;
    productName: string;
    quantity: number;
    price: number;
    currency: string;
  }
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    'Added to Cart',
    customerEmail,
    {
      'product_id': productData.productId,
      'variant_id': productData.variantId,
      'product_name': productData.productName,
      'quantity': productData.quantity,
      'price': productData.price,
      'currency': productData.currency,
      '$value': productData.price * productData.quantity
    }
  );
}

/**
 * Track when a customer starts checkout
 */
export async function trackStartedCheckout(
  session: Session,
  customerEmail: string,
  cartData: {
    cartTotal: number;
    currency: string;
    lineItems: Array<{
      productId: string;
      variantId: string;
      productName: string;
      quantity: number;
      price: number;
    }>;
  }
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    'Started Checkout',
    customerEmail,
    {
      '$value': cartData.cartTotal,
      'currency': cartData.currency,
      'line_items': cartData.lineItems
    }
  );
}

/**
 * Track custom campaign events (like "I Feel Lucky")
 */
export async function trackCustomCampaignEvent(
  session: Session,
  customerEmail: string,
  campaignName: string,
  customProperties: Record<string, any> = {},
  profileProperties: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    [key: string]: any;
  } = {},
  profileId?: string
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    campaignName,
    customerEmail,
    {
      'campaign_type': 'custom',
      'timestamp': new Date().toISOString(),
      ...customProperties
    },
    {
      firstName: profileProperties.firstName || '',
      lastName: profileProperties.lastName || '',
      phone: profileProperties.phone || '',
      ...profileProperties
    },
    profileId
  );
}

/**
 * Track subscription events
 */
export async function trackSubscriptionEvent(
  session: Session,
  customerEmail: string,
  eventType: 'subscribed' | 'unsubscribed',
  listId?: string
) {
  await initializeKlaviyoFromSession(session);

  const metricName = eventType === 'subscribed' ? 'Subscribed to List' : 'Unsubscribed from List';

  return trackEvent(
    metricName,
    customerEmail,
    {
      'list_id': listId,
      'subscription_method': 'API'
    }
  );
}

/**
 * Track order payment (when order is paid)
 */
export async function trackOrderPaid(
  session: Session,
  customerEmail: string,
  orderData: {
    orderId: string;
    total: number;
    currency: string;
    paymentMethod?: string;
    financialStatus: string;
  }
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    'Order Paid',
    customerEmail,
    {
      '$value': orderData.total,
      'order_id': orderData.orderId,
      'currency': orderData.currency,
      'payment_method': orderData.paymentMethod,
      'financial_status': orderData.financialStatus
    }
  );
}

/**
 * Track order fulfillment (when order is fulfilled)
 */
export async function trackOrderFulfilled(
  session: Session,
  customerEmail: string,
  orderData: {
    orderId: string;
    total: number;
    currency: string;
    fulfillmentStatus: string;
    trackingNumber?: string;
    trackingCompany?: string;
    shippingAddress?: {
      name: string;
      address1: string;
      city: string;
      province: string;
      country: string;
      zip: string;
    };
  }
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    'Order Fulfilled',
    customerEmail,
    {
      '$value': orderData.total,
      'order_id': orderData.orderId,
      'currency': orderData.currency,
      'fulfillment_status': orderData.fulfillmentStatus,
      'tracking_number': orderData.trackingNumber,
      'tracking_company': orderData.trackingCompany,
      'shipping_address': orderData.shippingAddress
    }
  );
}

/**
 * Track partial order fulfillment
 */
export async function trackOrderPartiallyFulfilled(
  session: Session,
  customerEmail: string,
  orderData: {
    orderId: string;
    total: number;
    currency: string;
    fulfillmentStatus: string;
    fulfilledItems: Array<{
      productId: string;
      variantId: string;
      productName: string;
      quantity: number;
    }>;
    trackingNumber?: string;
    trackingCompany?: string;
  }
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    'Order Partially Fulfilled',
    customerEmail,
    {
      '$value': orderData.total,
      'order_id': orderData.orderId,
      'currency': orderData.currency,
      'fulfillment_status': orderData.fulfillmentStatus,
      'fulfilled_items': orderData.fulfilledItems,
      'tracking_number': orderData.trackingNumber,
      'tracking_company': orderData.trackingCompany
    }
  );
}

/**
 * Track fulfillment creation
 */
export async function trackFulfillmentCreated(
  session: Session,
  customerEmail: string,
  fulfillmentData: {
    fulfillmentId: string;
    orderId: string;
    status: string;
    trackingNumber?: string;
    trackingCompany?: string;
    trackingUrl?: string;
    service: string;
    lineItems: Array<{
      productId: string;
      variantId: string;
      productName: string;
      quantity: number;
    }>;
  }
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    'Fulfillment Created',
    customerEmail,
    {
      'fulfillment_id': fulfillmentData.fulfillmentId,
      'order_id': fulfillmentData.orderId,
      'status': fulfillmentData.status,
      'tracking_number': fulfillmentData.trackingNumber,
      'tracking_company': fulfillmentData.trackingCompany,
      'tracking_url': fulfillmentData.trackingUrl,
      'service': fulfillmentData.service,
      'line_items': fulfillmentData.lineItems
    }
  );
}

/**
 * Track fulfillment updates (including UPS tracking status changes)
 */
export async function trackFulfillmentUpdated(
  session: Session,
  customerEmail: string,
  fulfillmentData: {
    fulfillmentId: string;
    orderId: string;
    status: string;
    shipmentStatus?: string;
    trackingNumber?: string;
    trackingCompany?: string;
    trackingUrl?: string;
    service: string;
    upsTrackingDetails?: {
      statusCode: string;
      statusDescription: string;
      location?: string;
      estimatedDelivery?: string;
    };
  }
) {
  await initializeKlaviyoFromSession(session);

  return trackEvent(
    'Fulfillment Updated',
    customerEmail,
    {
      'fulfillment_id': fulfillmentData.fulfillmentId,
      'order_id': fulfillmentData.orderId,
      'status': fulfillmentData.status,
      'shipment_status': fulfillmentData.shipmentStatus,
      'tracking_number': fulfillmentData.trackingNumber,
      'tracking_company': fulfillmentData.trackingCompany,
      'tracking_url': fulfillmentData.trackingUrl,
      'service': fulfillmentData.service,
      'ups_tracking_details': fulfillmentData.upsTrackingDetails
    }
  );
}
