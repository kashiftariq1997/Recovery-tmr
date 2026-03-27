/**
 * TypeScript types for Shopify Abandoned Checkout Bulk Operation results
 * Based on actual API response structure from Shopify Admin API
 */

export interface AbandonedCheckoutBulkResult {
  id: string;
  abandonedCheckoutUrl: string;
  customer: {
    id: string;
    defaultEmailAddress: {
      emailAddress: string;
    } | null;
    defaultPhoneNumber: {
      phoneNumber: string;
    } | null;
  } | null;
  totalPriceSet: {
    shopMoney: {
      amount: string;
      currencyCode: string;
    };
  };
  subtotalPriceSet: {
    shopMoney: {
      amount: string;
      currencyCode: string;
    };
  };
  shippingAddress: {
    firstName: string | null;
    lastName: string | null;
    address1: string | null;
    address2: string | null;
    city: string | null;
    province: string | null;
    country: string | null;
    zip: string | null;
    phone: string | null;
  } | null;
  billingAddress: {
    firstName: string | null;
    lastName: string | null;
    address1: string | null;
    address2: string | null;
    city: string | null;
    province: string | null;
    country: string | null;
    zip: string | null;
    phone: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface AbandonedCheckoutLineItemBulkResult {
  id: string;
  title: string;
  quantity: number;
  variant: {
    id: string;
    title: string;
    product: {
      id: string;
      title: string;
      handle: string;
    };
  } | null;
  __parentId: string;
}

export interface ProcessedAbandonedCheckout {
  checkoutId: string;
  checkoutToken: string | null;
  shop: string;
  email: string | null;
  phone: string | null;
  totalPrice: string;
  subtotalPrice: string;
  lineItems: ProcessedLineItem[];
  shippingAddress: AbandonedCheckoutBulkResult['shippingAddress'];
  billingAddress: AbandonedCheckoutBulkResult['billingAddress'];
  abandonedAt: Date;
  updatedAt: Date;
}

export interface ProcessedLineItem {
  id: string;
  title: string;
  quantity: number;
  variant: {
    id: string;
    title: string;
    product: {
      id: string;
      title: string;
      handle: string;
    } | null;
  } | null;
}

/**
 * Type guard to check if a bulk result is an abandoned checkout
 */
export function isAbandonedCheckout(result: any): result is AbandonedCheckoutBulkResult {
  return result?.id?.includes('AbandonedCheckout') &&
    !result?.id?.includes('AbandonedCheckoutLineItem') &&
    result?.abandonedCheckoutUrl !== undefined;
}

/**
 * Type guard to check if a bulk result is an abandoned checkout line item
 */
export function isAbandonedCheckoutLineItem(result: any): result is AbandonedCheckoutLineItemBulkResult {
  return result?.id?.includes('AbandonedCheckoutLineItem') &&
    result?.__parentId !== undefined &&
    result?.title !== undefined;
}
