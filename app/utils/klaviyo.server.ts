import type { Session } from "@shopify/shopify-api";
import { getShopSettings } from "../utils.server";
import klaviyoService from "../services/klaviyo.server";

/**
 * Initialize Klaviyo service with API key from session settings
 * @param session - The Shopify session
 * @returns Promise<boolean> - Whether initialization was successful
 */
export async function initializeKlaviyoFromSession(session: Session): Promise<boolean> {
  try {
    const settings = await getShopSettings(session.shop);
    const klaviyoSettings = settings?.klaviyo;

    if (!klaviyoSettings?.enabled || !klaviyoSettings?.apiKey) {
      console.log('Klaviyo is not enabled or API key is missing');
      return false;
    }

    klaviyoService.initialize(klaviyoSettings.apiKey);
    return klaviyoService.isInitialized();
  } catch (error) {
    console.error('Error initializing Klaviyo from session:', error);
    return false;
  }
}

/**
 * Get Klaviyo settings from session
 * @param session - The Shopify session
 * @returns Promise<ShopSettings['klaviyo'] | null>
 */
export async function getKlaviyoSettings(session: Session) {
  try {
    const settings = await getShopSettings(session.shop);
    return settings?.klaviyo || null;
  } catch (error) {
    console.error('Error getting Klaviyo settings:', error);
    return null;
  }
}

/**
 * Check if Klaviyo is properly configured and enabled
 * @param session - The Shopify session
 * @returns Promise<boolean>
 */
export async function isKlaviyoConfigured(session: Session): Promise<boolean> {
  const klaviyoSettings = await getKlaviyoSettings(session);
  return Boolean(klaviyoSettings?.enabled && klaviyoSettings?.apiKey);
}
