export enum FlowTopic {
  MARKETS_UNLIST_PRODUCT = "markets-unlist-product",
  ABANDONED_CHECKOUT = "abandoned-checkout",
  TRANSLATION_OPERATION = "translation-operation",
  RETRY_REGISTRATION = "retry-registration"
}

export interface FlowPayload<T extends FlowTopic> {
  shop_id: number;
  shopify_domain: string;
  action_run_id: string;
  action_definition_id: string;
  handle: string;
  properties: TopicProperties[T];
}

export interface TopicProperties {
  [FlowTopic.MARKETS_UNLIST_PRODUCT]: MarketsUnlistProductProperties;
  [FlowTopic.ABANDONED_CHECKOUT]: AbandonedCheckoutProperties;
  [FlowTopic.TRANSLATION_OPERATION]: TranslationOperationProperties;
  [FlowTopic.RETRY_REGISTRATION]: RetryRegistrationProperties;
}

export interface MarketsUnlistProductProperties {
  product_id: string;
  market_id: string;
}

export interface AbandonedCheckoutProperties {
  abandonment_id: string;
  alternative_shop: string;
}

export interface TranslationOperationProperties {
  'operation type': 'sync' | 'translation';
  'target locale'?: string;
  'resource types'?: string;
  'mark existing as outdated'?: string;
}

export interface RetryRegistrationProperties {
  'force all': boolean;
}