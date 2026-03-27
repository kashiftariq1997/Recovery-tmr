
export interface FulfillmentLineItem {
  id: number;
  variant_id: number;
  title: string;
  quantity: number;
  sku: string;
  variant_title: string;
  vendor: string;
  fulfillment_service: string;
  product_id: number;
  requires_shipping: boolean;
  taxable: boolean;
  gift_card: boolean;
  name: string;
  variant_inventory_management: string;
  properties: Array<{
    name: string;
    value: string;
  }>;
  product_exists: boolean;
  fulfillable_quantity: number;
  grams: number;
  price: string;
  total_discount: string;
  fulfillment_status: string | null;
  price_set: {
    shop_money: {
      amount: string;
      currency_code: string;
    };
    presentment_money: {
      amount: string;
      currency_code: string;
    };
  };
  total_discount_set: {
    shop_money: {
      amount: string;
      currency_code: string;
    };
    presentment_money: {
      amount: string;
      currency_code: string;
    };
  };
  discount_allocations: Array<{
    amount: string;
    amount_set: {
      shop_money: {
        amount: string;
        currency_code: string;
      };
      presentment_money: {
        amount: string;
        currency_code: string;
      };
    };
    discount_application_index: number;
  }>;
  admin_graphql_api_id: string;
  tax_lines: Array<{
    channel_liable: boolean;
    price: string;
    price_set: {
      shop_money: {
        amount: string;
        currency_code: string;
      };
      presentment_money: {
        amount: string;
        currency_code: string;
      };
    };
    rate: number;
    title: string;
  }>;
  origin_location: {
    id: number;
    country_code: string;
    province_code: string;
    name: string;
    address1: string;
    address2: string;
    city: string;
    zip: string;
  };
}

export interface FulfillmentTrackingInfo {
  number: string | null;
  url: string | null;
  company: string | null;
}

export interface FulfillmentDestination {
  first_name: string;
  address1: string;
  phone: string;
  city: string;
  zip: string;
  province: string;
  country: string;
  last_name: string;
  address2: string | null;
  company: string | null;
  latitude: number | null;
  longitude: number | null;
  name: string;
  country_code: string;
  province_code: string;
}

export interface BaseFulfillmentWebhook {
  id: number;
  order_id: number;
  status: string;
  created_at: string;
  service: string;
  updated_at: string;
  tracking_company: string | null;
  shipment_status: string | null;
  location_id: number | null;
  line_items: Array<FulfillmentLineItem>;
  tracking_number: string | null;
  tracking_numbers: Array<string>;
  tracking_url: string | null;
  tracking_urls: Array<string>;
  receipt: {
    testcase: boolean;
    authorization: string;
  };
  name: string;
  admin_graphql_api_id: string;
  destination: FulfillmentDestination | null;
  tracking_info: FulfillmentTrackingInfo;
  email: string | null;
  variant_inventory_management: string;
}

export interface FulfillmentCreateWebhook extends BaseFulfillmentWebhook {}

export interface FulfillmentUpdateWebhook extends BaseFulfillmentWebhook {}
