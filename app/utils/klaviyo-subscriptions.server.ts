import type { Session } from "@shopify/shopify-api";
import type { SubscriptionCreateJobCreateQuery, ProfileSubscriptionCreateQueryResourceObject, ProfileSubscriptionCreateQueryResourceObjectAttributes } from "klaviyo-api";
import { initializeKlaviyoFromSession } from "./klaviyo.server";
import klaviyoService from "../services/klaviyo.server";
import { getShopSettings } from "../utils.server";

export interface SubscriptionOptions {
  email: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  subscribeToEmail?: boolean;
  subscribeToSMS?: boolean;
}

/**
 * Subscribe a profile to marketing using Klaviyo's new marketing consent approach
 * This replaces the old list-based subscription method with the newer consent-based approach
 * Uses the Klaviyo SDK's bulkSubscribeProfiles method with proper type imports
 * @param session - The Shopify session
 * @param options - Subscription options including email, phone, and subscription preferences
 * @param profileId - Optional profile ID if already known
 * @returns Promise<boolean> - Whether the subscription was successful
 */
export async function subscribeToMarketingConsent(
  session: Session,
  options: SubscriptionOptions,
  profileId?: string
): Promise<boolean> {
  try {
    const isInitialized = await initializeKlaviyoFromSession(session);
    if (!isInitialized) {
      console.error('Failed to initialize Klaviyo service');
      return false;
    }

    const settings = await getShopSettings(session.shop);
    const klaviyoSettings = settings?.klaviyo;

    if (!klaviyoSettings?.enabled) {
      console.error('Klaviyo integration is not enabled');
      return false;
    }

    const profilesApi = klaviyoService.getProfilesApi();

    const profileAttributes: ProfileSubscriptionCreateQueryResourceObjectAttributes = {
      subscriptions: {},
      email: options.email
    };

    if (options.subscribeToEmail !== false) {
      profileAttributes.subscriptions.email = {
        marketing: {
          consent: "SUBSCRIBED"
        }
      };
    }

    if (options.subscribeToSMS && options.phone) {
      profileAttributes.phoneNumber = options.phone;
      profileAttributes.subscriptions.sms = {
        marketing: {
          consent: "SUBSCRIBED"
        }
      };
    }

    const profileSubscription: ProfileSubscriptionCreateQueryResourceObject = {
      type: 'profile',
      attributes: profileAttributes,
      ...(profileId && { id: profileId })
    };

    // Use the SDK's bulkSubscribeProfiles method for marketing consent
    const subscribeRequest: SubscriptionCreateJobCreateQuery = {
      data: {
        type: 'profile-subscription-bulk-create-job',
        attributes: {
          profiles: {
            data: [profileSubscription]
          }
        },
        // Only add relationships if emailListId is configured
        ...(klaviyoSettings.emailListId && {
          relationships: {
            list: {
              data: {
                type: 'list',
                id: klaviyoSettings.emailListId
              }
            }
          }
        })
      }
    };

    const response = await klaviyoService.executeWithRateLimit(() =>
      profilesApi.bulkSubscribeProfiles(subscribeRequest)
    );

    return true;
  } catch (error: any) {
    // Handle axios errors specifically to log response body
    if (error?.response) {
      console.error('Error subscribing to Klaviyo marketing consent - Axios error:', {
        message: error.message,
        status: error.response.status,
        statusText: error.response.statusText,
        data: JSON.stringify(error.response.data, null, 2)
      });
    } else {
      console.error('Error subscribing to Klaviyo marketing consent:', error);
    }
    // Don't throw - make this non-blocking
    return false;
  }
}
