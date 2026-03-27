import type { Session } from "@shopify/shopify-api";
import { initializeKlaviyoFromSession } from "./klaviyo.server";
import klaviyoService from "../services/klaviyo.server";
import { AxiosResponse } from "axios";
import { PostProfileResponse, ProfileCreateQuery } from "klaviyo-api";

/**
 * Create a profile and return its ID
 */
export async function createProfileAndGetId(
  session: Session,
  email: string,
  profileProperties: Record<string, any> = {}
): Promise<string | null> {
  try {
    await initializeKlaviyoFromSession(session);

    if (!klaviyoService.isInitialized()) {
      console.warn('Cannot create profile: Klaviyo service not initialized');
      return null;
    }

    const profilesApi = klaviyoService.getProfilesApi();

    const profileData: ProfileCreateQuery = {
      data: {
        type: 'profile' as const,
        attributes: {
          email,
          ...profileProperties
        }
      }
    };

    const response = await klaviyoService.executeWithRateLimit<{
      response: AxiosResponse;
      body: PostProfileResponse;
    }>(() =>
      profilesApi.createProfile(profileData)
    )

    const profileId = response.body?.data?.id || null;
    return profileId;

  } catch (error: any) {
    // If profile already exists, try to get its ID
    if (error.status === 409 || error.message?.includes('already exists')) {
      try {
        const profilesApi = klaviyoService.getProfilesApi();
        const searchResponse = await klaviyoService.executeWithRateLimit(() =>
          profilesApi.getProfiles({
            filter: `equals(email,"${email}")`
          })
        );

        if (searchResponse.body?.data && searchResponse.body.data.length > 0) {
          const profileId = searchResponse.body.data[0].id || null;
          return profileId;
        }
      } catch (searchError) {
        console.error('Error searching for existing profile:', searchError);
      }
    }

    console.error(`Failed to create or find profile for ${email}:`, error);
    return null;
  }
}

/**
 * Get a profile by email
 */
export async function getProfileByEmail(
  session: Session,
  email: string
): Promise<string | null> {
  try {
    await initializeKlaviyoFromSession(session);

    if (!klaviyoService.isInitialized()) {
      console.warn('Cannot get profile: Klaviyo service not initialized');
      return null;
    }

    const profilesApi = klaviyoService.getProfilesApi();
    const searchResponse = await klaviyoService.executeWithRateLimit(() =>
      profilesApi.getProfiles({
        filter: `equals(email,"${email}")`
      })
    );

    if (searchResponse.body?.data && searchResponse.body.data.length > 0) {
      const profileId = searchResponse.body.data[0].id || null;
      return profileId;
    }

    return null;

  } catch (error) {
    console.error(`Failed to get profile for ${email}:`, error);
    return null;
  }
}

/**
 * Update a profile with new attributes
 */
export async function updateProfile(
  session: Session,
  profileId: string,
  profileProperties: Record<string, any>
): Promise<boolean> {
  try {
    await initializeKlaviyoFromSession(session);

    if (!klaviyoService.isInitialized()) {
      console.warn('Cannot update profile: Klaviyo service not initialized');
      return false;
    }

    const profilesApi = klaviyoService.getProfilesApi();

    await klaviyoService.executeWithRateLimit(() =>
      profilesApi.updateProfile(profileId, {
        data: {
          type: 'profile',
          id: profileId,
          attributes: profileProperties
        }
      })
    );

    return true;

  } catch (error) {
    console.error(`Failed to update profile ${profileId}:`, error);
    return false;
  }
}
