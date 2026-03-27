import { AuthenticateAppProxyType, CustomResponseMessage, CustomResponseOperation, ValidationFieldError, GID } from "../types/Utils";
import { Authenticate, CustomError, CustomRequest, CustomResponse, getShopSettings, Yup, GraphQL } from "../utils.server";
import { PostIFeelLucky, COUNTRY_PROVINCE_MAP, COUNTRY_LIST, ALLOWED_OCCASIONS } from "../types/shopify-proxy-api/IFeelLucky";
import { type LoaderFunctionArgs, type ActionFunctionArgs } from "@remix-run/node";
import { trackCustomCampaignEvent } from "../utils/klaviyo-events.server";
import { subscribeToMarketingConsent } from "../utils/klaviyo-subscriptions.server";
import { subscribeToSmsMarketing } from "../utils/attentive-subscriptions.server";
import { trackIFeelLuckyCampaignEvent } from "../utils/attentive-events.server";
import { GET_CUSTOMER } from "../graphql/admin";
import { renderShopifyId } from "../utils";
import { HttpStatusCode } from "axios";

import type { Session } from "@shopify/shopify-api";
import { DateTime } from "luxon";
import db from "../db.server";
import * as yup from 'yup';
import { GetCustomerQuery, GetCustomerQueryVariables } from "../types/codegen/admin/admin.generated";

/**
 * Parse Accept-Language header to extract the preferred locale
 * @param acceptLanguageHeader - The Accept-Language header value
 * @param settingsLocale - Fallback locale from settings
 * @returns Locale in format like 'en_US', 'es_ES', etc.
 */
function parseLocaleFromAcceptLanguage(acceptLanguageHeader?: string | null, settingsLocale?: string): string {
  if (!acceptLanguageHeader) {
    return settingsLocale || 'en_US';
  }

  // Parse Accept-Language header (e.g., "en-US,en;q=0.9,es;q=0.8")
  const languages = acceptLanguageHeader
    .split(',')
    .map(lang => {
      const [locale, qValue] = lang.trim().split(';q=');
      return {
        locale: locale.trim(),
        quality: qValue ? parseFloat(qValue) : 1.0
      };
    })
    .sort((a, b) => b.quality - a.quality); // Sort by quality (preference)

  // Get the highest priority language
  const preferredLanguage = languages[0]?.locale;

  if (!preferredLanguage) {
    return settingsLocale || 'en_US';
  }

  // Convert from 'en-US' format to 'en_US' format for Attentive API
  const normalizedLocale = preferredLanguage.replace('-', '_');

  // Validate it's a reasonable locale format (language_COUNTRY or just language)
  if (/^[a-z]{2}(_[A-Z]{2})?$/.test(normalizedLocale)) {
    // If it's just language code (e.g., 'en'), add default country
    if (normalizedLocale.length === 2) {
      const languageDefaults: Record<string, string> = {
        'en': 'en_US',
        'es': 'es_ES',
        'fr': 'fr_FR',
        'de': 'de_DE',
        'it': 'it_IT',
        'pt': 'pt_PT',
        'nl': 'nl_NL',
        'sv': 'sv_SE',
        'no': 'no_NO',
        'da': 'da_DK',
        'fi': 'fi_FI',
        'pl': 'pl_PL',
        'ru': 'ru_RU',
        'ja': 'ja_JP',
        'ko': 'ko_KR',
        'zh': 'zh_CN',
        'th': 'th_TH',
        'vi': 'vi_VN',
        'id': 'id_ID'
      };
      return languageDefaults[normalizedLocale] || settingsLocale || 'en_US';
    }

    return normalizedLocale;
  }

  return settingsLocale || 'en_US';
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  try {
    const { admin, session, searchParams } = await Authenticate.appProxy(request, AuthenticateAppProxyType.PUBLIC_API);
    return new Response(null, { status: HttpStatusCode.MethodNotAllowed });
  } catch (error) {
    return CustomError.loaderCatchError(error);
  }
}

export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    const { admin, session, searchParams } = await Authenticate.appProxy(request, AuthenticateAppProxyType.PUBLIC_API);

    const shopSettings = await getShopSettings(session.shop);
    const date = DateTime.now();
    // Using UTC timezone instead of hardcoded Los Angeles timezone
    const adaptedDate = date.setZone("UTC");

    // Extract locale from Accept-Language header
    const acceptLanguage = request.headers.get('Accept-Language');
    const customerLocale = parseLocaleFromAcceptLanguage(acceptLanguage, shopSettings?.attentive?.locale);

    switch (request.method) {
      case "POST": {
        const { body, params } = await CustomRequest.data<PostIFeelLucky>(request);
        if (!body) return CustomResponse.customJson({
          operation: CustomResponseOperation.FAILURE,
          message: CustomResponseMessage.INVALID_REQUEST_BODY
        }, HttpStatusCode.BadRequest);

        Yup.validate(body, {
          product_id: yup.string().required(ValidationFieldError.REQUIRED),
          variant_id: yup.string().required(ValidationFieldError.REQUIRED),
          properties: yup.object({
            customer_id: yup.string().optional(),
            name: !searchParams.logged_in_customer_id
              ? yup.string().required(ValidationFieldError.REQUIRED)
              : yup.string().optional(),
            email: !searchParams.logged_in_customer_id
              ? yup.string().required(ValidationFieldError.REQUIRED)
                .matches(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, ValidationFieldError.INVALID)
              : yup.string().optional()
                .test('email-format', ValidationFieldError.INVALID, function (value) {
                  if (!value) return true; // Optional, so empty is valid
                  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
                }),
            phone: yup.string().required(ValidationFieldError.REQUIRED),
            address: yup.string().min(5, ValidationFieldError.MIN_LENGTH_5).max(255, ValidationFieldError.MAX_LENGTH_255).required(ValidationFieldError.REQUIRED),
            address2: yup.string().optional(),
            city: yup.string().required(ValidationFieldError.REQUIRED),
            province: yup.string().when("country", {
              is: (country: string) => country && COUNTRY_PROVINCE_MAP[country],
              then: (schema) => {
                return schema.test('valid-province', ValidationFieldError.INVALID, function (value) {
                  const country = this.parent.country;
                  if (!country || !COUNTRY_PROVINCE_MAP[country]) return true;
                  return COUNTRY_PROVINCE_MAP[country].includes(value || '');
                }).required(ValidationFieldError.REQUIRED);
              },
              otherwise: (schema) => schema.optional()
            }),
            zip: yup.string().required(ValidationFieldError.REQUIRED),
            country: yup.string()
              .oneOf(COUNTRY_LIST, ValidationFieldError.INVALID)
              .required(ValidationFieldError.REQUIRED),
            delivery_date: yup.string().optional(),
            gift_message: yup.string().optional(),
            occasion: yup.string().oneOf(ALLOWED_OCCASIONS, ValidationFieldError.INVALID).optional(),
            // Marketing consent fields are now optional (not required)
            // But if provided, they must be true (users can't submit with false consent)
            marketing_consent: yup.boolean().optional().test(
              'is-true-if-provided',
              ValidationFieldError.MARKETING_CONSENT_REQUIRED,
              function (value) {
                // If not provided (undefined), that's fine
                if (value === undefined) return true;
                // If provided, it must be true
                return value === true;
              }
            ),
            sms_consent: yup.boolean().optional().test(
              'is-true-if-provided',
              ValidationFieldError.SMS_CONSENT_REQUIRED,
              function (value) {
                // If not provided (undefined), that's fine
                if (value === undefined) return true;
                // If provided, it must be true
                return value === true;
              }
            ),
          }).required(ValidationFieldError.REQUIRED),
        });

        if (searchParams.logged_in_customer_id) {
          const customerResponse = await GraphQL.execute<GetCustomerQuery, GetCustomerQueryVariables>(admin, GET_CUSTOMER, {
            variables: {
              customerId: renderShopifyId(searchParams.logged_in_customer_id, GID.CUSTOMER).gid,
            },
          });

          if (!customerResponse?.customer) return CustomResponse.customJson({
            operation: CustomResponseOperation.FAILURE,
            message: CustomResponseMessage.CUSTOMER_NOT_FOUND
          }, HttpStatusCode.NotFound);

          const existingApplication = await db.luckyDraw.findFirst({
            where: {
              shop: session.shop,
              customerId: searchParams.logged_in_customer_id,
              productId: body.product_id,
              createdAt: {
                gte: adaptedDate.startOf('day').toJSDate(),
                lte: adaptedDate.endOf('day').toJSDate(),
              }
            }
          });

          if (existingApplication) return CustomResponse.customJson({
            operation: CustomResponseOperation.FAILURE,
            message: CustomResponseMessage.I_FEEL_LUCKY_ALREADY_SUBMITTED
          }, HttpStatusCode.Conflict);

          const newApplication = await db.luckyDraw.create({
            data: {
              shop: session.shop,
              email: customerResponse.customer.defaultEmailAddress?.emailAddress || '',
              customerId: searchParams.logged_in_customer_id,
              productId: body.product_id,
              variantId: body.variant_id,
              formBody: JSON.stringify({
                ...body.properties,
                name: customerResponse.customer.displayName || '',
                email: customerResponse.customer.defaultEmailAddress?.emailAddress || '',
              })
            }
          });

          if (!newApplication) return CustomResponse.customJson({
            operation: CustomResponseOperation.FAILURE,
            message: CustomResponseMessage.I_FEEL_LUCKY_CREATE_FAILURE
          }, HttpStatusCode.InternalServerError);

          const customerEmail = customerResponse.customer.defaultEmailAddress?.emailAddress || body.properties.email!;
          const customerPhone = body.properties.phone || customerResponse.customer.defaultPhoneNumber?.phoneNumber;
          const customerFirstName = customerResponse.customer.firstName || '';
          const customerLastName = customerResponse.customer.lastName || '';

          // Execute Klaviyo operations if marketing consent was given
          if (body.properties.marketing_consent) {
            executeKlaviyoOperationsInBackground(
              session,
              {
                email: customerEmail,
                firstName: customerFirstName,
                lastName: customerLastName,
                phone: customerPhone
              },
              {
                productId: body.product_id,
                variantId: body.variant_id,
                userType: "logged_in",
                customerId: searchParams.logged_in_customer_id,
                submissionDate: adaptedDate.toISODate(),
                formData: {
                  occasion: body.properties.occasion,
                  delivery_date: body.properties.delivery_date,
                  has_gift_message: !!body.properties.gift_message
                }
              }
            );
          }

          // Execute Attentive SMS marketing operations if SMS consent was given and Attentive is enabled
          if (body.properties.sms_consent && shopSettings?.attentive?.enabled) {
            executeAttentiveOperationsInBackground(
              session,
              shopSettings,
              {
                phone: customerPhone || '',
                email: customerEmail,
                firstName: customerFirstName,
                lastName: customerLastName
              },
              {
                campaignId: "ifl_2025",
                productId: body.product_id,
                variantId: body.variant_id,
                submissionDate: adaptedDate.toISODate(),
                userType: "logged_in",
                customerId: searchParams.logged_in_customer_id,
                customerLocale: customerLocale,
                formData: {
                  occasion: body.properties.occasion,
                  delivery_date: body.properties.delivery_date,
                  has_gift_message: !!body.properties.gift_message,
                  country: body.properties.country
                }
              }
            );
          }
        } else {
          const existingApplication = await db.luckyDraw.findFirst({
            where: {
              shop: session.shop,
              customerId: { not: null },
              productId: body.product_id,
              email: body.properties.email,
              createdAt: {
                gte: adaptedDate.startOf('day').toJSDate(),
                lte: adaptedDate.endOf('day').toJSDate(),
              }
            }
          });

          if (existingApplication) return CustomResponse.customJson({
            operation: CustomResponseOperation.FAILURE,
            message: CustomResponseMessage.I_FEEL_LUCKY_ALREADY_SUBMITTED
          }, HttpStatusCode.Conflict);

          const newApplication = await db.luckyDraw.create({
            data: {
              shop: session.shop,
              email: body.properties.email!,
              productId: body.product_id,
              variantId: body.variant_id,
              formBody: JSON.stringify(body.properties)
            }
          });

          if (!newApplication) return CustomResponse.customJson({
            operation: CustomResponseOperation.FAILURE,
            message: CustomResponseMessage.I_FEEL_LUCKY_CREATE_FAILURE
          }, HttpStatusCode.InternalServerError);

          const nameParts = (body.properties.name || '').trim().split(' ');
          const firstName = nameParts[0] || '';
          const lastName = nameParts.slice(1).join(' ') || '';
          const guestEmail = body.properties.email!;
          const guestPhone = body.properties.phone;

          // Execute Klaviyo operations if marketing consent was given
          if (body.properties.marketing_consent) {
            executeKlaviyoOperationsInBackground(
              session,
              {
                email: guestEmail,
                firstName: firstName,
                lastName: lastName,
                phone: guestPhone
              },
              {
                productId: body.product_id,
                variantId: body.variant_id,
                userType: "guest",
                submissionDate: adaptedDate.toISODate(),
                formData: {
                  occasion: body.properties.occasion,
                  delivery_date: body.properties.delivery_date,
                  has_gift_message: !!body.properties.gift_message
                }
              }
            );
          }

          // Execute Attentive SMS marketing operations if SMS consent was given and Attentive is enabled
          if (body.properties.sms_consent && shopSettings?.attentive?.enabled) {
            executeAttentiveOperationsInBackground(
              session,
              shopSettings,
              {
                phone: guestPhone || '',
                email: guestEmail,
                firstName: firstName,
                lastName: lastName
              },
              {
                campaignId: "ifl_2025",
                productId: body.product_id,
                variantId: body.variant_id,
                submissionDate: adaptedDate.toISODate(),
                userType: "guest",
                customerLocale: customerLocale,
                formData: {
                  occasion: body.properties.occasion,
                  delivery_date: body.properties.delivery_date,
                  has_gift_message: !!body.properties.gift_message,
                  country: body.properties.country
                }
              }
            );
          }
        }

        return CustomResponse.customJson({
          operation: CustomResponseOperation.SUCCESS,
          message: CustomResponseMessage.I_FEEL_LUCKY_SUBMIT_SUCCESS,
          data: {}
        });
      }
      case "OPTIONS": return new Response(null, { status: HttpStatusCode.NoContent });
      default: return new Response(null, { status: HttpStatusCode.MethodNotAllowed });
    }
  } catch (error) {
    return CustomError.actionCatchError(error);
  }
};

/**
 * Execute Klaviyo operations in the background without blocking the response
 * Sends both subscription and event tracking requests simultaneously
 * @param session - Shopify session
 * @param userProfile - User profile information
 * @param campaignData - Campaign tracking data
 */
function executeKlaviyoOperationsInBackground(
  session: Session,
  userProfile: {
    email: string;
    firstName: string;
    lastName: string;
    phone?: string;
  },
  campaignData: {
    productId: string;
    variantId: string;
    userType: "logged_in" | "guest";
    customerId?: string;
    submissionDate: string | null;
    formData: {
      occasion?: string;
      delivery_date?: string;
      has_gift_message: boolean;
    };
  }
) {
  (async () => {
    try {
      // Send both requests simultaneously - Klaviyo will match them based on email
      await Promise.allSettled([
        // Marketing consent subscription
        subscribeToMarketingConsent(
          session,
          {
            email: userProfile.email,
            firstName: userProfile.firstName,
            lastName: userProfile.lastName,
            phone: userProfile.phone,
            subscribeToEmail: true,
            subscribeToSMS: false, // Temporarily disabling SMS subscription cause it's not configured properly yet
            // subscribeToSMS: !!userProfile.phone
          }
        ),

        // Campaign event tracking
        trackCustomCampaignEvent(
          session,
          userProfile.email,
          "I Feel Lucky Campaign Submission",
          {
            campaign_id: "ifl_2025",
            product_id: campaignData.productId,
            variant_id: campaignData.variantId,
            ...(campaignData.customerId && { customer_id: campaignData.customerId }),
            user_type: campaignData.userType,
            submission_date: campaignData.submissionDate,
            form_data: campaignData.formData,
            marketing_consent: true,
            source: "tmr_app_proxy"
          },
          {
            firstName: userProfile.firstName,
            lastName: userProfile.lastName,
            phone: userProfile.phone || ''
          }
        )
      ]);
    } catch (error) {
      console.error(`Failed to complete Klaviyo operations for ${campaignData.userType} user:`, userProfile.email, error);
      // Don't throw the error - we want to fail silently in background
    }
  })();
}

/**
 * Execute Attentive SMS operations in the background without blocking the response
 * Sends both subscription and event tracking requests simultaneously
 * @param session - Shopify session
 * @param shopSettings - Shop settings containing Attentive configuration
 * @param userProfile - User profile information including phone number
 * @param campaignData - Campaign tracking data
 */
function executeAttentiveOperationsInBackground(
  session: Session,
  shopSettings: any,
  userProfile: {
    phone: string;
    email?: string;
    firstName: string;
    lastName: string;
  },
  campaignData: {
    campaignId: string;
    productId: string;
    variantId: string;
    userType: "logged_in" | "guest";
    customerId?: string;
    submissionDate: string | null;
    customerLocale: string; // Customer's locale from Accept-Language header
    formData: {
      occasion?: string;
      delivery_date?: string;
      has_gift_message: boolean;
      country?: string; // Keep country for tracking purposes
    };
  }
) {
  (async () => {
    try {
      // Only proceed if we have a valid phone number
      if (!userProfile.phone) {
        console.warn('Cannot execute Attentive operations: No phone number provided');
        return;
      }

      // Campaign-specific configuration for I Feel Lucky
      const campaignSource = 'i-feel-lucky';
      const campaignOptInMethod = shopSettings?.attentive?.optInMethod || 'DOUBLE_OPT_IN';

      // Send both requests simultaneously - Attentive will match them based on phone number
      await Promise.allSettled([
        // SMS subscription
        subscribeToSmsMarketing(
          session,
          {
            phone: userProfile.phone,
            email: userProfile.email,
            firstName: userProfile.firstName,
            lastName: userProfile.lastName,
            customAttributes: {
              source: `tmr_app_${campaignSource}`,
              user_type: campaignData.userType,
              ...(campaignData.customerId && { customer_id: campaignData.customerId }),
              submission_date: campaignData.submissionDate,
              campaign_id: campaignData.campaignId,
              ...(campaignData.formData.country && { country: campaignData.formData.country })
            },
            source: campaignSource,
            optInMethod: campaignOptInMethod,
            signUpSourceId: shopSettings?.attentive?.signUpSourceId,
            locale: campaignData.customerLocale
          }
        ),

        // Campaign event tracking (only if enabled in settings)
        ...(shopSettings?.attentive?.trackEvents?.campaignSubmission ? [
          trackIFeelLuckyCampaignEvent(
            session,
            {
              phone: userProfile.phone,
              email: userProfile.email,
              firstName: userProfile.firstName,
              lastName: userProfile.lastName,
              campaignId: campaignData.campaignId,
              productId: campaignData.productId,
              variantId: campaignData.variantId,
              submissionDate: campaignData.submissionDate || '',
              userType: campaignData.userType,
              customerId: campaignData.customerId,
              formData: campaignData.formData
            }
          )
        ] : [])
      ]);
    } catch (error) {
      console.error(`Failed to complete Attentive operations for ${campaignData.userType} user:`, userProfile.phone, error);
      // Don't throw the error - we want to fail silently in background
    }
  })();
}