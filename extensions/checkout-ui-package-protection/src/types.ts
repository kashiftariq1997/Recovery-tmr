export interface AppMetafieldEntry {
  target: {
    type: string;
    id: string;
  };
  metafield: {
    key: string;
    namespace: string;
    value: string;
    type: string;
    valueType: string;
  };
}

export interface PackageProtectionConfigJSON {
  enabled: boolean;
  implementationType: 'plus' | 'standard';
  productId: string;
  variantId: string;
  protectionPercentage: number;
  marketsConfig: Array<{
    iso: string;
    maxOrderValue: number;
  }>;
  standardConfig: any | null;
  metaobjectHandle: string;
  lastUpdated: string;
  metaobjectId: string;
}

export interface ProtectionSettings {
  // UI/UX Settings
  control_type: 'switch' | 'checkbox';
  default_checked: boolean;
  file_claim_url?: string;
  privacy_url?: string;
  terms_url?: string;

  // Debug Settings
  debug_enabled: boolean;

  // Performance Settings
  enable_loading_state: boolean;

  // UI Settings
  modal_size: 'large';
  checkbox_spacing: 'tight';
  info_button_size: 'small';

  // Protection Settings
  exempt_tag: string; // Tag to exclude products from protection calculations
}

export interface CartLineChangeResult {
  type: 'success' | 'error';
  message?: string;
}

export interface ProtectionExtensionState {
  isProtectionSelected: boolean;
  isLoading: boolean;
  error?: string;
}
