// Configuration for the Total Savings extension

export const config = {
  // Default settings for development environment
  defaultSettings: {
    enable_debug_logs: true,
  },

  // Display settings
  CURRENCY_DISPLAY: "narrowSymbol" as const,
  CURRENCY_SIGN: "standard" as const,
};

