import type { ProtectionSettings } from './types';

// Default/fallback settings when Shopify extension settings are not available
export const defaultSettings: ProtectionSettings = {
  // UI/UX Settings
  control_type: "switch",
  default_checked: false,
  file_claim_url: "",
  privacy_url: "",
  terms_url: "",

  // Debug Settings
  debug_enabled: false, // Set to true to enable debug logging

  // Performance Settings
  enable_loading_state: false,

  // UI Settings
  modal_size: "large",
  checkbox_spacing: "tight",
  info_button_size: "small",

  // Protection Settings
  exempt_tag: "tmr-app-protection-exempt",
};
