// Enum for attribute key used in the checkout extension
export enum AttributeKey {
  ABANDONED_CHECKOUT_QUALIFIED = '__ABANDONED_CHECKOUT_QUALIFIED',
  ABANDONED_CART_OFFER = '__ABANDONED_CART_OFFER'
}

// Enum for attribute values
export enum AttributeValue {
  TRUE = 'true',
  FALSE = 'false',
  PENDING = 'pending',
  CLAIMED = 'claimed',
  EXPIRED = 'expired'
}

// Configuration from JSON metafield (includes all metadata)
export interface AbandonedCheckoutConfigJSON {
  enabled: boolean;
  variantIds: string[];
  discountCode: string;
  regexTest?: string;
  excludedProducts?: string;
  marketsConfig?: Array<{
    iso: string;
    min_cart_value: number;
  }>;
  metaobjectHandle: string;
  lastUpdated: string;
  metaobjectId: string;
}

// Metafield entry structure
export interface AppMetafieldEntry {
  metafield: {
    key: string;
    namespace: string;
    value: string;
    type: string;
    valueType: string;
  };
}

export interface FetchVariantsResponse {
  data: FetchVariantsResponseData;
}

export interface FetchVariantsResponseData {
  variants: Variant[];
}

// Updated to match the actual API response structure
export interface AbandonedCheckoutResponse {
  success: boolean;
  data: {
    id: string;
    checkoutToken: string;
    email: string | null;
    phone: string | null;
    totalPrice: string;
    subtotalPrice: string;
    lineItems: any; // JSON field from database
    shippingAddress: {
      firstName: string;
      lastName: string;
      address1: string;
      address2: string | null;
      city: string;
      province: string | null;
      country: string;
      zip: string;
      phone: string | null;
    } | null;
    billingAddress: {
      firstName: string;
      lastName: string;
      address1: string;
      address2: string | null;
      city: string;
      province: string | null;
      country: string;
      zip: string;
      phone: string | null;
    } | null;
    abandonedAt: string;
    source: string;
    isValid: boolean;
  } | null;
  meta?: {
    debug: {
      searchToken: string;
      foundCheckout: boolean;
      isValidCheckout: boolean;
      checkoutSource?: string;
      errorMessage?: string;
    };
  };
}

export interface Variant {
  id: string;
  title: string;
  availableForSale: boolean;
  price: Price;
  compareAtPrice: Price | null;
  product: Product;
}

export interface Image {
  url: string;
  altText: string | null;
}

export interface Price {
  amount: string;
  currencyCode: string;
}

export interface Product {
  id: string;
  title: string;
  featuredImage: Image | null;
}

// UI/Styling settings from extension settings (not metaobject)
export interface Settings {
  max_products_display: number;
  scroll_direction: 'horizontal' | 'vertical';
  card_width: number;
  peek_amount: number;
  max_title_length: number;
  scroll_height: number;
  enable_debug_logs: boolean;
  app_domain: string;
}

export interface ProgressBarProps {
  currentValue: number;
  targetValue: number;
  currency: string;
  isClaimed?: boolean;
}

export interface ProductSelectorProps {
  variants: Variant[];
  selectedVariantId: string | null;
  onVariantSelect: (variantId: string) => void;
  maxDisplay: number;
  scrollDirection: 'horizontal' | 'vertical';
  isCollapsed: boolean;
  isQualified?: boolean;
  cardWidth?: number;
  peekAmount?: number;
  maxTitleLength?: number;
  scrollHeight?: number;
}

// Cart line interface for checkout operations
export interface CartLine {
  merchandise: {
    id: string;
    title: string;
  };
  cost: {
    totalAmount: {
      amount: string | number;
    };
  };
  attributes: Array<{
    key: string;
    value: string;
  }>;
}
