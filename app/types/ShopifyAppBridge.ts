/**
 * Comprehensive TypeScript types for Shopify App Bridge
 *
 * These types define the window.shopify object available in embedded Shopify apps.
 * The App Bridge provides APIs for interacting with the Shopify admin interface
 * from within an embedded iframe context.
 *
 * @see https://shopify.dev/docs/apps/build/javascript/app-bridge
 */

/**
 * Shopify App Bridge Context
 * Available on window.shopify in embedded apps
 */
export interface ShopifyAppBridge {
  config: ShopifyConfig;
  idToken: () => Promise<string>;
  sessionToken: () => Promise<string>;
  environment: ShopifyEnvironment;

  // Ready state - resolves when App Bridge is fully initialized
  ready: Promise<void>;

  // Loading state API
  loading: (isLoading: boolean) => Promise<void>;

  // Toast notifications
  toast: {
    show: (message: string, options?: ToastOptions) => void;
    hide: () => void;
  };

  // Modal APIs
  modal: {
    show: (options: ModalShowOptions) => Promise<void>;
    hide: () => Promise<void>;
  };

  // Save Bar API
  saveBar: {
    show: (options: SaveBarOptions) => Promise<void>;
    hide: () => Promise<void>;
  };

  // Permission/Scope Management
  scopes: {
    query: () => Promise<string[]>;
    request: (scopes: string[]) => Promise<void>;
    revoke: (scopes: string[]) => Promise<void>;
  };

  // Resource Picker
  resourcePicker: <T = any>(options: ResourcePickerOptions) => Promise<T[]>;

  // Scanner API
  scanner: {
    capture: () => Promise<string>;
  };

  // Web Vitals Reporting
  webVitals: {
    onReport: (callback: (vitals: WebVitals) => void) => Promise<void>;
  };

  // Navigation
  navigate: {
    dispatch: (action: NavigationAction) => void;
  };

  // Feature detection
  features: {
    [key: string]: boolean;
  };
}

/**
 * Shopify Configuration
 */
export interface ShopifyConfig {
  shop: string;
  apiKey: string;
  appUrl: string;
  locale: string;
  theme: 'light' | 'dark';
  version: string;
}

/**
 * Shopify Environment Information
 */
export interface ShopifyEnvironment {
  embedded: boolean;
  mobile: boolean;
  pos: boolean;
  development: boolean;
}

/**
 * Toast Notification Options
 */
export interface ToastOptions {
  duration?: number;
  isError?: boolean;
}

/**
 * Modal Show Options
 */
export interface ModalShowOptions {
  title?: string;
  message?: string;
  primaryAction?: {
    content: string;
    onAction: () => void;
  };
  secondaryAction?: {
    content: string;
    onAction: () => void;
  };
  width?: number | string;
  height?: number | string;
  fullScreen?: boolean;
}

/**
 * Modal Options (deprecated - use ModalShowOptions)
 * @deprecated Use ModalShowOptions instead
 */
export interface ModalOptions extends ModalShowOptions {}

/**
 * Navigation Actions
 */
export type NavigationAction =
  | { type: 'APP'; payload: { path: string } }
  | { type: 'ADMIN_SECTION'; payload: { section: AdminSection } }
  | { type: 'ADMIN_PATH'; payload: { path: string } }
  | { type: 'REMOTE'; payload: { url: string; newContext?: boolean } };

/**
 * Admin Sections
 */
export type AdminSection =
  | 'products'
  | 'orders'
  | 'customers'
  | 'analytics'
  | 'marketing'
  | 'discounts'
  | 'apps'
  | 'settings';

/**
 * Save Bar Options
 */
export interface SaveBarOptions {
  message?: string;
  saveAction: () => void | Promise<void>;
  discardAction: () => void | Promise<void>;
}

/**
 * Resource Picker Options
 */
export interface ResourcePickerOptions {
  type: 'product' | 'collection' | 'customer' | 'variant' | 'productvariant';
  multiple?: boolean;
  action?: 'select' | 'add';
  filter?: {
    variants?: boolean;
    archived?: boolean;
    draft?: boolean;
    hidden?: boolean;
  };
  selectionIds?: Array<{ id: string }>;
}

/**
 * Web Vitals Data
 */
export interface WebVitals {
  name: string;
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
  delta: number;
  id: string;
  navigationType: 'navigate' | 'reload' | 'back-forward' | 'back-forward-cache' | 'prerender';
}

/**
 * Loading API Types
 */
export interface LoadingAPI {
  start: () => void;
  stop: () => void;
}

/**
 * App Bridge Features
 */
export interface AppBridgeFeatures {
  sessionToken: boolean;
  idToken: boolean;
  navigation: boolean;
  loading: boolean;
  toast: boolean;
  modal: boolean;
  titleBar: boolean;
  contextualSaveBar: boolean;
}

/**
 * Extended Window Interface
 * Adds Shopify App Bridge to the global window object
 */
declare global {
  interface Window {
    shopify?: ShopifyAppBridge;
  }
}

/**
 * Utility type for App Bridge action creators
 */
export type ActionCreator<T = any> = {
  (...args: any[]): T;
  type: string;
};

/**
 * App Bridge Action Types
 */
export interface AppBridgeAction {
  type: string;
  payload?: any;
  meta?: {
    [key: string]: any;
  };
}

/**
 * Session Token Payload
 */
export interface SessionTokenPayload {
  iss: string;
  dest: string;
  aud: string;
  sub: string;
  exp: number;
  nbf: number;
  iat: number;
  jti: string;
  sid: string;
}

/**
 * ID Token Payload
 */
export interface IDTokenPayload extends SessionTokenPayload {
  email: string;
  email_verified: boolean;
  account_number: string;
  locale: string;
}

/**
 * App Bridge Error Types
 */
export class AppBridgeError extends Error {
  public readonly code: string;
  public readonly action?: string;

  constructor(message: string, code: string, action?: string) {
    super(message);
    this.name = 'AppBridgeError';
    this.code = code;
    this.action = action;
  }
}

/**
 * Common App Bridge Error Codes
 */
export enum AppBridgeErrorCode {
  INVALID_CONFIG = 'INVALID_CONFIG',
  MISSING_API_KEY = 'MISSING_API_KEY',
  INVALID_ACTION = 'INVALID_ACTION',
  NETWORK_ERROR = 'NETWORK_ERROR',
  AUTHENTICATION_ERROR = 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR = 'AUTHORIZATION_ERROR'
}

/**
 * Title Bar Configuration
 */
export interface TitleBarConfig {
  title?: string;
  breadcrumbs?: Breadcrumb[];
  primaryAction?: PrimaryAction;
  secondaryActions?: SecondaryAction[];
}

/**
 * Breadcrumb Configuration
 */
export interface Breadcrumb {
  content: string;
  url?: string;
  target?: 'APP' | 'ADMIN_PATH' | 'REMOTE';
}

/**
 * Primary Action Configuration
 */
export interface PrimaryAction {
  content: string;
  disabled?: boolean;
  loading?: boolean;
  onAction?: () => void;
}

/**
 * Secondary Action Configuration
 */
export interface SecondaryAction {
  content: string;
  disabled?: boolean;
  destructive?: boolean;
  onAction?: () => void;
}
