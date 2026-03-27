import type { Session } from "@shopify/shopify-api";
import { getShopSettings } from "../utils.server";
import attentiveService from "../services/attentive.server";

/**
 * Initialize Attentive service with API key from session settings
 * @param session - The Shopify session
 * @returns Promise<boolean> - Whether initialization was successful
 */
export async function initializeAttentiveFromSession(session: Session): Promise<boolean> {
  try {
    const settings = await getShopSettings(session.shop);
    const attentiveSettings = settings?.attentive;

    if (!attentiveSettings?.enabled || !attentiveSettings?.apiKey) {
      console.log('Attentive is not enabled or API key is missing');
      return false;
    }

    attentiveService.initialize(attentiveSettings.apiKey);
    return attentiveService.isInitialized();
  } catch (error) {
    console.error('Error initializing Attentive from session:', error);
    return false;
  }
}

/**
 * Get Attentive settings from session
 * @param session - The Shopify session
 * @returns Promise<ShopSettings['attentive'] | null>
 */
export async function getAttentiveSettings(session: Session) {
  try {
    const settings = await getShopSettings(session.shop);
    return settings?.attentive || null;
  } catch (error) {
    console.error('Error getting Attentive settings:', error);
    return null;
  }
}

/**
 * Check if Attentive is enabled for the session
 * @param session - The Shopify session
 * @returns Promise<boolean>
 */
export async function isAttentiveEnabled(session: Session): Promise<boolean> {
  try {
    const settings = await getAttentiveSettings(session);
    return settings?.enabled === true && !!settings?.apiKey;
  } catch (error) {
    console.error('Error checking Attentive status:', error);
    return false;
  }
}
