/**
 * * Checkout Create Webhook
 * Occurs whenever a checkout is created.
 * @requires {@link https://shopify.dev/api/usage/access-scopes#authenticated-access-scopes|checkouts}
 * @resource {@link https://shopify.dev/api/admin-graphql/2024-10/objects/Checkout|Checkout}
 */
export interface CheckoutCreateWebhook {
  id: number;
  token: string;
  cart_token: string;
  email: string;
  gateway: string | null;
  buyer_accepts_marketing: boolean;
  created_at: string;
  updated_at: string;
  landing_site: string | null;
  note: string | null;
  note_attributes: any[];
  referring_site: string | null;
  shipping_lines: any[];
  taxes_included: boolean;
  total_weight: number;
  currency: string;
  completed_at: string | null;
  closed_at: string | null;
  user_id: number | null;
  location_id: number | null;
  source_identifier: string | null;
  source_url: string | null;
  device_id: number | null;
  phone: string | null;
  customer_locale: string | null;
  line_items: LineItem[];
  name: string;
  source: string | null;
  abandoned_checkout_url: string;
  discount_codes: any[];
  tax_lines: TaxLine[];
  source_name: string;
  presentment_currency: string;
  buyer_accepts_sms_marketing: boolean;
  sms_marketing_phone: string | null;
  total_discounts: string;
  total_line_items_price: string;
  total_price: string;
  total_tax: string;
  subtotal_price: string;
  total_duties: string | null;
  reservation_token: string | null;
  billing_address: Address;
  shipping_address: Address;
  customer: Customer;
}

export interface Address {
  first_name: string;
  address1: string;
  phone: string;
  city: string;
  zip: string;
  province: string;
  country: string;
  last_name: string;
  address2: string | null;
  company: string;
  latitude: number | null;
  longitude: number | null;
  name: string;
  country_code: string;
  province_code: string;
}

export interface Customer {
  id: number;
  email: string;
  created_at: string | null;
  updated_at: string | null;
  first_name: string;
  last_name: string;
  orders_count: number;
  state: string;
  total_spent: string;
  last_order_id: number | null;
  note: string | null;
  verified_email: boolean;
  multipass_identifier: string | null;
  tax_exempt: boolean;
  tags: string;
  last_order_name: string | null;
  currency: string;
  phone: string | null;
  tax_exemptions: any[];
  email_marketing_consent: EmailMarketingConsent;
  sms_marketing_consent: any;
  admin_graphql_api_id: string;
  default_address: DefaultAddress;
}

export interface DefaultAddress {
  id: number | null;
  customer_id: number;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  address1: string;
  address2: string | null;
  city: string;
  province: string;
  country: string;
  zip: string;
  phone: string;
  name: string;
  province_code: string;
  country_code: string;
  country_name: string;
  default: boolean;
}

export interface EmailMarketingConsent {
  state: string;
  opt_in_level: string | null;
  consent_updated_at: string | null;
}

export interface LineItem {
  applied_discounts: any[];
  discount_allocations: any[];
  key: string;
  destination_location_id: number;
  fulfillment_service: string;
  gift_card: boolean;
  grams: number;
  origin_location_id: number;
  presentment_title: string;
  presentment_variant_title: string;
  product_id: number;
  properties: any;
  quantity: number;
  requires_shipping: boolean;
  sku: string;
  tax_lines: LineItemTaxLine[];
  taxable: boolean;
  title: string;
  variant_id: number;
  variant_title: string;
  variant_price: string;
  vendor: string;
  user_id: number | null;
  unit_price_measurement: UnitPriceMeasurement;
  rank: number | null;
  compare_at_price: string | null;
  line_price: string;
  price: string;
}

export interface LineItemTaxLine {
  price: string;
  position: number;
  rate: number;
  title: string;
  source: string;
  zone: string;
  jurisdiction_id: string | null;
  jurisdiction_type: string | null;
  jurisdiction_source: string | null;
  reporting_taxable_amount: string | null;
  reporting_non_taxable_amount: string | null;
  reporting_exempt_amount: string | null;
  reporting_jurisdiction_name: string | null;
  reporting_jurisdiction_type: string | null;
  reporting_jurisdiction_code: string | null;
  tax_api_client_id: string | null;
  tax_calculation_price: string;
  tax_registration_id: string | null;
  compare_at: number;
  channel_liable: boolean;
}

export interface TaxLine {
  price: string;
  rate: number;
  title: string;
  channel_liable: boolean;
}

export interface UnitPriceMeasurement {
  measured_type: string | null;
  quantity_value: number | null;
  quantity_unit: string | null;
  reference_value: number | null;
  reference_unit: string | null;
}

/**
 * * Checkout Delete Webhook
 * Occurs whenever a checkout is deleted.
 * @requires {@link https://shopify.dev/api/usage/access-scopes#authenticated-access-scopes|checkouts}
 * @resource {@link https://shopify.dev/api/admin-graphql/2024-10/objects/Checkout|Checkout}
 */
export interface CheckoutDeleteWebhook {
  id: number;
  presentment_currency: string;
  buyer_accepts_sms_marketing: boolean;
  sms_marketing_phone: string | null;
  total_discounts: string;
  total_line_items_price: string;
  total_price: string;
  total_tax: string;
  subtotal_price: string;
  cart_token: string;
  total_duties: string | null;
  reservation_token: string | null;
}

/**
 * * Checkout Update Webhook
 * Occurs whenever a checkout is updated.
 * @requires {@link https://shopify.dev/api/usage/access-scopes#authenticated-access-scopes|checkouts}
 * @resource {@link https://shopify.dev/api/admin-graphql/2024-10/objects/Checkout|Checkout}
 */
export interface CheckoutUpdateWebhook extends CheckoutCreateWebhook { }