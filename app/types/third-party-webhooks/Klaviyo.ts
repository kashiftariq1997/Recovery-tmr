export interface KlaviyoAbandonedCheckoutPayload {
  email: string;
  customer_locale: string;
  collections: string;
  discount_codes: string;
  item_count: string;
  items: string;
  source_name: string;
  total_discounts: string;
  extra: {
    full_landing_site: string;
    referring_site: string;
    token: string;
    webhook_id: string;
    checkout_url: string;
    responsive_checkout_url: string;
    webhook_topic: string;
    presentment_currency: string;
  };
  note_attributes: string;
}

export enum KlaviyoWebhookTopic {
  SHOPIFY_ABANDONED_CHECKOUT = "shopify-abandoned-checkout"
}

export enum ThirdPartyProvider {
  KLAVIYO = "klaviyo"
}