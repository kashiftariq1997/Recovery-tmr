// Configuration for the Compare At Price extension

export const CONFIG = {
  // Debug settings
  DEBUG_ENABLED: false, // Set to true to enable debug logging

  // Cart line attribute key for compare at price (stored per unit, not total)
  COMPARE_AT_PRICE_ATTRIBUTE_KEY: "__COMPARE_AT_PRICE",

  // Performance settings
  ENABLE_LOADING_STATE: false,

  // Display settings
  CURRENCY_DISPLAY: "narrowSymbol" as const,
  CURRENCY_SIGN: "standard" as const,

  // Currency validation: Extension will not render if contextual response
  // currency doesn't match cart line currency
} as const;
