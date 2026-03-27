import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { json } from "@remix-run/node";
import { StatusCodes } from "http-status-codes";
import * as CountriesTimezones from "countries-and-timezones";
import { ProxyParams } from "../types/shopify-proxy/Utils";
import { RequestBody } from "../types/shopify-proxy/ShippingNotice";
import { DateTime } from "luxon";
import Holidays, { HolidaysTypes } from "date-holidays";
import { Address, WeekDayLong } from "../types/CarrierService";
import { blockedOccasions, getCustomHolidays, getSpecialOccasions, holidaysTypes, origins, restOfTheWorldConfig, usAndCaConfig } from "./carrier-service";
import { CountryCode } from "../types/codegen/admin/admin.types";

interface OutputRate {
  service_code: string;
  shipping_date: string | null;
  valid_until: string | null;
}

export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    const { admin } = await authenticate.public.appProxy(request);

    const requestUrl = new URL(request.url);
    const headers = Object.fromEntries(request.headers) as Record<string, string>;
    const searchParams = Object.fromEntries(requestUrl.searchParams) as ProxyParams;

    switch (request.method) {
      case "POST": {
        const body = await request.json();
        const { localization, customer } = body as RequestBody;
        const { country, language, market } = localization;
        const date = DateTime.now();
        const sourceHolidays = new Holidays();
        const destinationHolidays = new Holidays();
        const shippingDaysToForcast = 7;

        const calculatedRates = {
          rates: [] as OutputRate[],
        };

        const isLoggedIn = searchParams.logged_in_customer_id && customer;
        const destination: Address = {
          country: isLoggedIn ? customer.default_address.country.iso_code : country.iso_code,
          address1: isLoggedIn ? customer.default_address.address1 : null,
          address2: isLoggedIn ? customer.default_address.address2 : null,
          address3: null,
          city: isLoggedIn ? customer.default_address.city : null,
          company_name: isLoggedIn ? customer.default_address.company : null,
          email: isLoggedIn ? customer.email : null,
          address_type: null,
          fax: null,
          latitude: null,
          longitude: null,
          name: isLoggedIn ? customer.name : null,
          phone: isLoggedIn ? customer.default_address.phone || customer.phone : null,
          postal_code: isLoggedIn ? customer.default_address.zip : null,
          province: isLoggedIn ? customer.default_address.province : null,
        };

        const originIsoCode = [CountryCode.Us, CountryCode.Ca].includes(destination.country) ? CountryCode.Us : CountryCode.Hu;
        const origin = ([CountryCode.Us, CountryCode.Ca].includes(originIsoCode)) ? origins[CountryCode.Us] : origins[CountryCode.Hu];

        let originTimezone: CountriesTimezones.Timezone | null = null;
        if (originIsoCode === CountryCode.Us) {
          originTimezone = CountriesTimezones.getTimezone("America/Los_Angeles");
        } else {
          originTimezone = CountriesTimezones.getTimezone("Europe/Budapest");
        }

        sourceHolidays.init(originIsoCode, {
          timezone: originTimezone ? originTimezone.name : "America/Los_Angeles",
          languages: ["en"],
          types: holidaysTypes,
        });

        const specialOccasions = getSpecialOccasions();

        switch (destination.country) {
          case CountryCode.Us: case CountryCode.Ca: {
            const fallbackTimezone = "America/Los_Angeles";
            const timezone = fallbackTimezone;
            const adaptedDate = date.setZone(timezone);

            destinationHolidays.init(destination.country, {
              types: holidaysTypes,
              languages: ["en"],
              timezone
            });

            const holidays = destinationHolidays.getHolidays(adaptedDate.toJSDate());
            const nextYearHolidays = destinationHolidays.getHolidays(adaptedDate.plus({ years: 1 }).toJSDate());
            holidays.push(...nextYearHolidays);
            if (destination.country != originIsoCode) holidays.push(...sourceHolidays.getHolidays(adaptedDate.toJSDate()));

            // ? Place holders to simply copy pasting config when updating.
            const cartTotalIsSub100 = false;
            const specialFlowerArrangementsInCart = false;

            const config = usAndCaConfig(origin, destination, holidays, timezone, adaptedDate);

            for (let dayInTheFuture = 0; dayInTheFuture < shippingDaysToForcast; dayInTheFuture++) {
              const formattedDate = config.date.toFormat('yyyy-MM-dd');
              const minDeliveryDate = config.date.set({ hour: 0, minute: 0, second: 0 }).toJSDate();
              const maxDeliveryDate = config.date.set({ hour: 23, minute: 59, second: 59 }).toJSDate();

              // Check if current date in config is a holiday
              const normalizedConfigDate = config.date.toFormat('yyyy-MM-dd');
              const holiday = config.holidays.find(holiday => holiday.date.split(' ').at(0) === normalizedConfigDate);
              if (holiday) {
                const validHoliday = blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(originIsoCode)));
                if (validHoliday) {
                  const validHolidaySpecialOccasion = specialOccasions.find(specialOccasion => specialOccasion.name === holiday.name);
                  if (validHolidaySpecialOccasion) {
                    const supportedCountryEntry = validHolidaySpecialOccasion.supported_countries.find(supportedCountry => supportedCountry.country === originIsoCode);
                    if (!supportedCountryEntry) {
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    }

                    validHolidaySpecialOccasion.effective_days_counter.operational++;

                    const supportedCountryEntryConfig = supportedCountryEntry.config(config.date, origin, destination);
                    const { cutoffDays, cutoffHour, cutoffMinute } = supportedCountryEntryConfig.cutoff;
                    if (cutoffDays > dayInTheFuture || (dayInTheFuture == cutoffDays && config.date.hour > cutoffHour) || (dayInTheFuture == cutoffDays && config.date.hour == cutoffHour && config.date.minute > cutoffMinute)) {
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    };

                    if (supportedCountryEntryConfig.hardRate !== null) {
                      const rate: OutputRate = {
                        service_code: `${calculatedRates.rates.length}_${supportedCountryEntryConfig.service_code}_${formattedDate}`,
                        shipping_date: config.date.toISO(),
                        valid_until: config.date.minus({ day: cutoffDays }).set({ hour: cutoffHour + 1, minute: cutoffMinute, second: 0 }).toISO(),
                      };

                      calculatedRates.rates.push(rate);
                    }
                  }

                  config.date = config.date.plus({ days: 1 });
                  continue;
                }
              }

              const deliveryConfig = config.delivery;
              for (const shippingMethod in deliveryConfig) {
                const shippingMethodDelivery = deliveryConfig[shippingMethod as keyof typeof deliveryConfig];
                if (shippingMethodDelivery?.enabled) {
                  const baseRate = shippingMethodDelivery.default_rate(config.date, config.business_days.number_of_days);
                  if (baseRate == null) continue;

                  if (shippingMethodDelivery.split) {
                    for (const split in shippingMethodDelivery.split) {
                      const splitDelivery = shippingMethodDelivery.split[split as keyof typeof shippingMethodDelivery.split];
                      // Since passed the rate is not null, we can assure today is operational day
                      splitDelivery.effective_days_counter.operational++;

                      const cutoffDays = splitDelivery.cutoff_days(config.date, splitDelivery.effective_days_counter.operational);
                      const cutoffHour = splitDelivery.cutoff_hour(config.date, splitDelivery.effective_days_counter.operational);
                      const cutoffMinute = splitDelivery.cutoff_minute(config.date, splitDelivery.effective_days_counter.operational);
                      if (cutoffDays > splitDelivery.effective_days_counter.operational || (splitDelivery.effective_days_counter.operational == cutoffDays && config.date.hour > cutoffHour) || (splitDelivery.effective_days_counter.operational == cutoffDays && config.date.hour == cutoffHour && config.date.minute > cutoffMinute)) continue;

                      const baseRateUdjustment = splitDelivery.revised_rate(specialFlowerArrangementsInCart, cartTotalIsSub100, config.date, splitDelivery.effective_days_counter.operational, splitDelivery.effective_days_counter);
                      if (baseRateUdjustment == null) continue;

                      const finalRate = (baseRate + baseRateUdjustment) * 100;
                      let translation_prefix = '';
                      if (config.date.weekdayLong == WeekDayLong.SUNDAY || config.date.weekdayLong == WeekDayLong.SATURDAY) {
                        translation_prefix = `rates.${shippingMethod}.${split}.weekend`;
                        splitDelivery.effective_days_counter.weekend++;
                      } else {
                        translation_prefix = `rates.${shippingMethod}.${split}`;
                        splitDelivery.effective_days_counter.business++;
                      }

                      const rate: OutputRate = {
                        service_code: `${calculatedRates.rates.length}_${splitDelivery.service_code}_${formattedDate}${splitDelivery.service_code_suffix ? `_${splitDelivery.service_code_suffix}_${formattedDate}` : ''}`,
                        shipping_date: config.date.toISO(),
                        valid_until: config.date.minus({ day: cutoffDays }).set({ hour: cutoffHour + 1, minute: cutoffMinute, second: 0 }).toISO(),
                      };

                      calculatedRates.rates.push(rate);
                    }
                  } else {
                    shippingMethodDelivery.effective_days_counter.operational++;

                    const cutoffDays = shippingMethodDelivery.cutoff_days(config.date, shippingMethodDelivery.effective_days_counter.operational);
                    const cutoffHour = shippingMethodDelivery.cutoff_hour(config.date, shippingMethodDelivery.effective_days_counter.operational);
                    const cutoffMinute = shippingMethodDelivery.cutoff_minute(config.date, shippingMethodDelivery.effective_days_counter.operational);
                    if (cutoffDays > shippingMethodDelivery.effective_days_counter.operational || (shippingMethodDelivery.effective_days_counter.operational == cutoffDays && config.date.hour > cutoffHour) || (shippingMethodDelivery.effective_days_counter.operational == cutoffDays && config.date.hour == cutoffHour && config.date.minute > cutoffMinute)) continue;

                    let translation_prefix = `rates.${shippingMethod}`;
                    if (config.date.weekdayLong == WeekDayLong.SUNDAY || config.date.weekdayLong == WeekDayLong.SATURDAY) translation_prefix = `rates.${shippingMethod}.weekend`;

                    const rate: OutputRate = {
                      service_code: `${calculatedRates.rates.length}_${shippingMethodDelivery.service_code}_${formattedDate}`,
                      shipping_date: config.date.toISO(),
                      valid_until: config.date.minus({ day: cutoffDays }).set({ hour: cutoffHour + 1, minute: cutoffMinute, second: 0 }).toISO(),
                    };

                    calculatedRates.rates.push(rate);
                  }
                }
              }

              config.date = config.date.plus({ days: 1 });
              if (!config.business_days.consider_weekends.includes(config.date.weekdayLong as WeekDayLong)) config.business_days.number_of_days++;
            }
            break;
          }
          default: {
            const fallbackTimezone = "Europe/Budapest";
            const timezone = fallbackTimezone;
            const adaptedDate = date.setZone(timezone);

            // ? Merged holidays approach
            // destinationHolidays.init(destinationIsoCode, {
            //   types: holidaysTypes,
            //   languages: ["en"],
            //   timezone
            // });
            // const holidays= destinationHolidays.getHolidays(adaptedDate.toJSDate());
            // holidays.push(...getCustomHolidays(originIsoCode));
            // if(destinationIsoCode != originIsoCode) holidays.push(...sourceHolidays.getHolidays(adaptedDate.toJSDate()));

            // ? Source holidays only approach
            const holidays = sourceHolidays.getHolidays(adaptedDate.toJSDate());
            const nextYearHolidays = sourceHolidays.getHolidays(adaptedDate.plus({ years: 1 }).toJSDate());
            holidays.push(...nextYearHolidays, ...getCustomHolidays(originIsoCode));

            const config = restOfTheWorldConfig(origin, destination, holidays, timezone, adaptedDate);

            for (let dayInTheFuture = 0; dayInTheFuture < shippingDaysToForcast; dayInTheFuture++) {
              const formattedDate = config.date.toFormat('yyyy-MM-dd');

              // Check if current date in config is a holiday
              const normalizedConfigDate = config.date.toFormat('yyyy-MM-dd');
              const holiday = config.holidays.find(holiday => holiday.date.split(' ').at(0) === normalizedConfigDate);
              if (holiday) {
                const validHoliday = blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(originIsoCode)));
                if (validHoliday) {
                  const validHolidaySpecialOccasion = specialOccasions.find(specialOccasion => specialOccasion.name === holiday.name);
                  if (validHolidaySpecialOccasion) {
                    const supportedCountryEntry = validHolidaySpecialOccasion.supported_countries.find(supportedCountry => supportedCountry.country === destination.country);
                    if (!supportedCountryEntry) {
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    }

                    validHolidaySpecialOccasion.effective_days_counter.operational++;

                    const supportedCountryEntryConfig = supportedCountryEntry.config(config.date, origin, destination);
                    const { cutoffDays, cutoffHour, cutoffMinute } = supportedCountryEntryConfig.cutoff;
                    if (cutoffDays > dayInTheFuture || (dayInTheFuture == cutoffDays && config.date.hour > cutoffHour) || (dayInTheFuture == cutoffDays && config.date.hour == cutoffHour && config.date.minute > cutoffMinute)) {
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    };

                    if (supportedCountryEntryConfig.hardRate !== null) {
                      const rate: OutputRate = {
                        service_code: `${calculatedRates.rates.length}_${supportedCountryEntryConfig.service_code}_${formattedDate}`,
                        shipping_date: config.date.toISO(),
                        valid_until: config.date.minus({ day: cutoffDays }).set({ hour: cutoffHour + 1, minute: cutoffMinute, second: 0 }).toISO(),
                      };

                      calculatedRates.rates.push(rate);
                    }
                  }

                  config.date = config.date.plus({ days: 1 });
                  continue;
                }
              }

              const deliveryConfig = config.delivery;
              for (const shippingMethod in deliveryConfig) {
                const shippingMethodDelivery = deliveryConfig[shippingMethod as keyof typeof deliveryConfig];
                if (shippingMethodDelivery.enabled) {
                  shippingMethodDelivery.operational_days++;

                  const cutoffDays = shippingMethodDelivery.cutoff_days(config.date, shippingMethodDelivery.operational_days);
                  const cutoffHour = shippingMethodDelivery.cutoff_hour(config.date, shippingMethodDelivery.operational_days);
                  const cutoffMinute = shippingMethodDelivery.cutoff_minute(config.date, shippingMethodDelivery.operational_days);

                  if (
                    cutoffDays > config.business_days.number_of_days ||
                    (cutoffDays === config.business_days.number_of_days && config.date.hour > cutoffHour) ||
                    (cutoffDays === config.business_days.number_of_days && config.date.hour === cutoffHour && config.date.minute > cutoffMinute)
                  ) continue;

                  const effectiveShippingRates = config.revised_shipping_rates ?? config.shipping_rates;
                  let calculatedRate = shippingMethodDelivery.default_rate(effectiveShippingRates, config.business_days.number_of_days, config.date);
                  if (calculatedRate !== null) {
                    const rate: OutputRate = {
                      service_code: `${calculatedRates.rates.length}_${shippingMethodDelivery.service_code}_${formattedDate}`,
                      shipping_date: config.date.toISO(),
                      valid_until: config.date.minus({ day: cutoffDays }).set({ hour: cutoffHour + 1, minute: 0, second: 0 }).toISO(),
                    };

                    calculatedRates.rates.push(rate);
                  }
                }
              }

              config.date = config.date.plus({ days: 1 });
              if (!config.business_days.consider_weekends.includes(config.date.weekdayLong as WeekDayLong)) config.business_days.number_of_days++;
            }
            break;
          }
        }

        const firstPossibleRate = calculatedRates.rates[0];
        if (firstPossibleRate && firstPossibleRate.valid_until) {
          const dateIso = date.toISO();
          const validUntil = DateTime.fromISO(firstPossibleRate.valid_until);

          const diff = validUntil.diff(DateTime.fromISO(dateIso), ['days', 'hours', 'minutes', 'seconds']);
          const days = diff.days;
          const hours = diff.hours;
          const minutes = diff.minutes;

          const diffInMilliseconds = diff.as('milliseconds');

          return json({
            days,
            hours,
            minutes,
            diffInMilliseconds,
            firstPossibleRate
          });
        } else {
          return new Response(null, {
            status: StatusCodes.NOT_FOUND,
            statusText: "Not Found",
          });
        }
      }
      default: {
        return new Response(null, {
          status: StatusCodes.METHOD_NOT_ALLOWED,
          statusText: "Method Not Allowed",
        });
      }
    }
  } catch (error) {
    console.error(error);
    throw new Response(null, {
      status: StatusCodes.UNAUTHORIZED,
      statusText: "Unauthorized",
    });
  }
};

export const loader = async ({ request }: ActionFunctionArgs) => {
  try {
    const { admin } = await authenticate.public.appProxy(request);

    return json(null);
  } catch (error) {
    throw new Response(null, {
      status: StatusCodes.UNAUTHORIZED,
      statusText: "Unauthorized",
    });
  }
}