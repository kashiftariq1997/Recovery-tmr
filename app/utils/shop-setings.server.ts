import { ShopSettings } from "../types/Utils";
import prisma from "../db.server";
import { ActionProcessor, createErrorResponse, createSuccessResponse } from "./remix-extension.server";

/**
 * Type definition for settings update parameters
 */
export type SettingsUpdateInput = {
  settings: Partial<ShopSettings>;
};

/**
 * Type definition for section update parameters
 */
export type SettingsSectionUpdateInput<T = Record<string, any>> = {
  sectionKey: keyof ShopSettings;
  sectionData: T;
};

/**
 * Helper function to check if a value is an object
 * @param item - The value to check
 * @returns True if the value is an object, false otherwise
 */
function isObject(item: any): item is Record<string, any> {
  return item !== null && typeof item === 'object' && !Array.isArray(item);
}

/**
 * Common settings-related actions that can be reused across routes
 */
export const settingsActions: ActionProcessor = {
  /**
   * Updates the entire settings object
   * @param session - Current session
   * @param input - Settings to update
   * @returns Success response with updated settings or error response
   */
  updateSettings: async ({ session, input }) => {
    const { settings } = input as SettingsUpdateInput;

    try {
      const shopSession = await prisma.session.findFirst({
        where: { shop: session.shop }
      });

      if (!shopSession) {
        return createErrorResponse(`No session found for shop: ${session.shop}`);
      }

      const currentSettings = shopSession.settings as ShopSettings || {};

      /** Deep merge settings */
      const newSettings = mergeSettings(currentSettings, settings);

      await prisma.session.update({
        where: { id: shopSession.id },
        data: { settings: newSettings }
      });

      return createSuccessResponse(newSettings, "Settings updated successfully");
    } catch (error) {
      console.error("Failed to update settings:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Updates a specific section of the settings object
   * @param session - Current session
   * @param input - Section key and data to update
   * @returns Success response with updated settings or error response
   */
  updateSettingsSection: async ({ session, input }) => {
    const { sectionKey, sectionData } = input as SettingsSectionUpdateInput;

    try {
      const shopSession = await prisma.session.findFirst({
        where: { shop: session.shop }
      });

      if (!shopSession) {
        return createErrorResponse(`No session found for shop: ${session.shop}`);
      }

      const currentSettings = shopSession.settings as ShopSettings || {};

      /** Create new settings with updated section */
      const newSettings = {
        ...currentSettings,
        [sectionKey]: isObject(currentSettings[sectionKey])
          ? {
            ...((currentSettings[sectionKey] as Record<string, any>) || {}),
            ...sectionData
          }
          : sectionData
      };

      await prisma.session.update({
        where: { id: shopSession.id },
        data: { settings: newSettings }
      });

      return createSuccessResponse(newSettings, `${String(sectionKey)} settings updated successfully`);
    } catch (error) {
      console.error(`Failed to update settings section ${String(sectionKey)}:`, error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Resets all settings to default values
   * @param session - Current session
   * @returns Success response with default settings or error response
   */
  resetSettings: async ({ session }) => {
    try {
      const shopSession = await prisma.session.findFirst({
        where: { shop: session.shop }
      });

      if (!shopSession) {
        return createErrorResponse(`No session found for shop: ${session.shop}`);
      }

      /** Define default settings */
      const defaultSettings: ShopSettings = {
        /** Define your default settings here */
      };

      await prisma.session.update({
        where: { id: shopSession.id },
        data: { settings: defaultSettings }
      });

      return createSuccessResponse(defaultSettings, "Settings reset to defaults");
    } catch (error) {
      console.error("Failed to reset settings:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  }
};

/**
 * Helper function for deep merging settings objects
 * @param target - Target object to merge into
 * @param source - Source object to merge from
 * @returns A new merged object
 */
function mergeSettings<T extends Record<string, any>>(target: T, source: Partial<T>): T {
  const output = { ...target };

  if (!isObject(target) || !isObject(source)) {
    return source as T;
  }

  Object.keys(source).forEach(key => {
    if (key in target) {
      const targetValue = target[key];
      const sourceValue = source[key as keyof typeof source];

      if (Array.isArray(targetValue) && Array.isArray(sourceValue)) {
        (output as Record<string, any>)[key] = sourceValue;
      }
      else if (isObject(targetValue) && isObject(sourceValue)) {
        (output as Record<string, any>)[key] = mergeSettings(
          targetValue as Record<string, any>,
          sourceValue as Record<string, any>
        );
      }
      else {
        (output as Record<string, any>)[key] = sourceValue;
      }
    } else {
      // Handle keys that exist in source but not in target
      (output as Record<string, any>)[key] = source[key as keyof typeof source];
    }
  });

  return output as T;
}