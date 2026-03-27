import { json, type ActionFunctionArgs } from "@remix-run/node";
import { CarrierServiceV2Input, Address, CarrierServiceOutput, WeekDayLong, OutputRate, ShippingMethodRate, UPSShippingRate, UPSGroupedRates, UPSDeliveryConfig, UPSDeliveryConfigSplit, Line, MerchandiseWeightUnit } from "../types/CarrierServiceV2";
import Holidays, { HolidaysTypes } from "date-holidays";
import Backend from "i18next-fs-backend";
import { resolve } from "node:path";
import { RemixI18Next } from "remix-i18next/server";
import * as CountriesTimezones from "countries-and-timezones";
import tz_lookup from "tz-lookup";
import { getDistance } from 'geolib';
import { DateTime } from "luxon";
import ups from "../ups.server";
import { unauthenticated } from "../shopify.server";
import { DimensionUnitOfMeasurementCode, Package, PackagingTypeCode, RateReqeustVersion, RateRequestOption, ServiceCode, WeightUnitOfMeasurementCode } from "../types/ups/Rating";
import { DropOffAtFacilityIndicator, TimeInTransitReqeustVersion } from "../types/ups/TimeInTransit";
import { CountryCode } from "../types/codegen/admin/admin.types";

export const action = async ({ request }: ActionFunctionArgs) => {
  switch (request.method) {
    case "POST": {
      // const receivedHandle= request.headers.get("X-Shopify-Shop-Domain");
      // if(receivedHandle){
      //   try {
      //     const { session, admin } = await unauthenticated.admin(receivedHandle);
      //     const requestUrl = new URL(request.url);
      //     if(admin) console.log("Admin is logged in");
      //   } catch (error) {
      //     console.error("Error while trying to authenticate the request", error);
      //   }
      // }

      const { isExtension, rate: inputRate, attributes }: CarrierServiceV2Input = await request.json();
      console.log("Received input", JSON.stringify(inputRate, null, 2));

      // ? Normalizing both request sources
      const origins: { [CountryCode.Us]: Address, [CountryCode.Hu]: Address } = {
        [CountryCode.Us]: {
          country: CountryCode.Us,
          postal_code: '90023',
          province: 'CA',
          city: 'Los Angeles',
          name: null,
          address1: '2301 E 7th St',
          address2: 'Unit B112',
          address3: null,
          latitude: 34.0347798,
          longitude: -118.2227052,
          phone: '+14247819900',
          fax: null,
          email: null,
          address_type: null,
          company_name: 'The Million Roses'
        },
        [CountryCode.Hu]: {
          country: CountryCode.Hu,
          postal_code: '1037',
          province: null,
          city: 'Budapest',
          name: null,
          address1: 'Bojtár utca 55-57',
          address2: '',
          address3: null,
          latitude: 47.5591867,
          longitude: 19.0404059,
          phone: '',
          fax: null,
          email: null,
          address_type: null,
          company_name: 'The Million Roses'
        }
      };

      const origin = isExtension ? (([CountryCode.Us, CountryCode.Ca].includes(inputRate.shippingAddress.countryCode)) ? origins[CountryCode.Us] : origins[CountryCode.Hu]) : inputRate.origin as Address;
      const destination = isExtension ? {
        country: inputRate.shippingAddress.countryCode,
        postal_code: inputRate.shippingAddress.zip,
        province: inputRate.shippingAddress.provinceCode,
        city: inputRate.shippingAddress.city,
        name: `${inputRate.shippingAddress.name} ${inputRate.shippingAddress.lastName}`,
        address1: inputRate.shippingAddress.address1,
        address2: inputRate.shippingAddress.address2,
        address3: null,
        latitude: null,
        longitude: null,
        phone: null,
        fax: null,
        email: null,
        address_type: null,
        company_name: inputRate.shippingAddress.company
      } : inputRate.destination as Address;

      // TODO Important to check always.
      // XXX Debugging purposes to comment or delete.
      // const addressDate= new Date(String(destination.address2));
      // const date = addressDate.toString() != "Invalid Date" ? DateTime.fromJSDate(addressDate) : DateTime.now();

      // ? Actual date to uncomment.
      const date = DateTime.now();
      const holidaysTypes: HolidaysTypes.HolidayType[] = ["bank", "public"];
      const sourceHolidays = new Holidays();
      const destinationHolidays = new Holidays();
      const shippingDaysToForcast = 30;
      const i18next = new RemixI18Next({
        detection: {
          supportedLanguages: ["en", "hu", "de", "fr", "es", "it", "cs", "ro", "sk"],
          fallbackLanguage: "en",
        },
        i18next: {
          supportedLngs: ["en", "hu", "de", "fr", "es", "it", "cs", "ro", "sk"],
          fallbackLng: "en",
          defaultNS: "carrier-service",
          backend: {
            loadPath: resolve("./translations/{{ns}}/{{lng}}.json"),
          },
          interpolation: {
            escapeValue: false,
          }
        },
        plugins: [Backend],
      });

      // TODO translation files are missing the new entries.
      const t = await i18next.getFixedT(inputRate.locale);

      let originTimezone: CountriesTimezones.Timezone | undefined = undefined;
      if (origin.latitude && origin.longitude) {
        let timezone = tz_lookup(origin.latitude, origin.longitude);
        if (timezone) originTimezone = CountriesTimezones.getTimezone(timezone);
      }

      let destinationTimezone: CountriesTimezones.Timezone | undefined = undefined;
      if (destination.latitude && destination.longitude) {
        let timezone = tz_lookup(destination.latitude, destination.longitude);
        if (timezone) destinationTimezone = CountriesTimezones.getTimezone(timezone);
      }

      sourceHolidays.init(origin.country, {
        timezone: originTimezone ? originTimezone.name : "America/Los_Angeles",
        languages: ["en"],
        types: holidaysTypes,
      });

      const getCountryCurrancy = (code: CountryCode) => {
        switch (code) {
          case CountryCode.Us: case CountryCode.Ca:
            return "USD";
          case CountryCode.Hu:
            return "HUF";
          case CountryCode.Gb:
            return "GBP";
          default:
            return "EUR";
        }
      }

      const calculatedRates: CarrierServiceOutput = {
        rates: [
          {
            service_name: t("rates.unavailable.service_name"),
            description: t("rates.unavailable.description"),
            service_code: "0_NOTAVAILABLE",
            currency: getCountryCurrancy(destination.country),
            total_price: String(0),
            phone_required: true,
          }
        ],
      };

      const itemsTotalPrice = isExtension
        ? inputRate.lines.reduce((total, item) => total + item.cost.totalAmount.amount, 0)
        : inputRate.items.reduce((total, item) => total + item.price * item.quantity, 0);

      const blockedOccasions = [
        {
          name: "New Year's Day",
          type: 'public',
          rule: '01-01 and if sunday then next monday if saturday then previous friday',
          supported_countries: [CountryCode.Us],
        },
        {
          name: "Memorial Day",
          type: 'public',
          rule: 'monday before 06-01',
          supported_countries: [CountryCode.Us],
        },
        {
          name: 'Independence Day',
          type: 'public',
          rule: '07-04 and if sunday then next monday if saturday then previous friday',
          supported_countries: [CountryCode.Us],
        },
        {
          name: 'Labour Day',
          type: 'public',
          rule: '1st monday in September',
          supported_countries: [CountryCode.Us],
        },
        {
          name: 'Thanksgiving Day',
          type: 'public',
          rule: '4th thursday in November',
          supported_countries: [CountryCode.Us],
        },
        {
          name: 'Christmas Day',
          type: 'public',
          rule: '12-25 and if sunday then next monday if saturday then previous friday',
          supported_countries: [CountryCode.Us],
        }
      ];

      const specialOccasions = [
        {
          service_code: "VALENTINE",
          cutoff_hour: 12,
          la_only: false,
          supported_countries: [
            {
              country: CountryCode.Us,
              supported_postal_codes: [] as string[],
              hardRate: 49,
              name: "Valentine's Day",
            },
            {
              country: CountryCode.Hu,
              supported_postal_codes: [] as string[],
              hardRate: 99.9,
              name: "Valentine's Day",
              localized_name: "Valentin nap",
            },
          ],
          i18n: {
            service_name: "rates.valentine.service_name",
            description: "rates.valentine.description",
          }
        },
        {
          service_code: "MOTHERSDAY",
          cutoff_hour: 12,
          la_only: true,
          supported_countries: [
            {
              country: CountryCode.Us,
              supported_postal_codes: [],
              hardRate: 0,
              name: "Mother's Day",
            },
            {
              country: CountryCode.Hu,
              supported_postal_codes: [],
              hardRate: 0,
              name: "Mother's Day",
              localized_name: "Anyák napja",
            },
          ],
          i18n: {
            service_name: "rates.mothersday.service_name",
            description: "rates.mothersday.description",
          }
        },
      ];

      const specialTags = [
        {
          name: "Gilt",
          tag: "gilt",
        },
        {
          name: "Valentine's Day",
          tag: "shipvalentines",
        },
        {
          name: "LA Courier",
          tag: "ship in LA only",
        },
        {
          name: "VIP customer",
          tag: ["swell_vip_platinum_", "swell_vip_platinum_plus_"],
        },

      ];

      switch (destination.country) {
        case CountryCode.Us: case CountryCode.Ca: {
          const fallbackTimezone = "America/Los_Angeles";
          // ? Disabling the localisation based on management request.
          // const timezone= destinationTimezone ? destinationTimezone.name : fallbackTimezone;
          const timezone = fallbackTimezone;
          const adaptedDate = date.setZone(timezone);

          destinationHolidays.init(destination.country, {
            types: holidaysTypes,
            languages: ["en"],
            timezone
          });

          const holidays = destinationHolidays.getHolidays(adaptedDate.toJSDate());
          if (destination.country != origin.country) holidays.push(...sourceHolidays.getHolidays(adaptedDate.toJSDate()));

          const config = {
            holidays,
            timezone: timezone,
            business_days: {
              number_of_days: 0,
              consider_weekends: [WeekDayLong.SATURDAY, WeekDayLong.SUNDAY]
            },
            date: adaptedDate,
            pickup: {
              [CountryCode.Us]: {
                standard: {
                  enabled: false,
                  operational_days: -1,
                  cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                    return 0;
                  },
                  cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                    if (currentDate.weekdayLong == WeekDayLong.SATURDAY) return 11;
                    return 14;
                  },
                  cutoff_minute: (currentDate: DateTime, operationalDays: number) => {
                    return 0;
                  },
                  service_code: "PICKUP",
                  service_code_suffix: "PUDD",
                  default_rate: (currentDate: DateTime, businessDaysInTheFuture: number) => {
                    if (currentDate.weekdayLong == WeekDayLong.SUNDAY) return null;
                    return 0;
                  },
                  split: null,
                }
              }
            },
            delivery: {
              [CountryCode.Us]: {
                local: {
                  enabled: false,
                  operational_days: -1,
                  cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                    return 0;
                  },
                  cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                    return 23;
                  },
                  cutoff_minute: (currentDate: DateTime, operationalDays: number) => {
                    return 59;
                  },
                  service_code: null,
                  default_rate: (currentDate: DateTime, businessDaysInTheFuture: number) => {
                    return 0;
                  },
                  split: {
                    morning: {
                      operational_days: -1,
                      cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                        return 1;
                      },
                      cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                        return 11;
                      },
                      cutoff_minute: (currentDate: DateTime, operationalDays: number) => {
                        return 30;
                      },
                      service_code: "HANDMORNING",
                      service_code_suffix: "HMDD",
                      revised_rate: (currentDate: DateTime, businessDaysInTheFuture: number) => {
                        return 15;
                      }
                    },
                    afternoon: {
                      operational_days: -1,
                      cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                        return 0;
                      },
                      cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                        return 11;
                      },
                      cutoff_minute: (currentDate: DateTime, operationalDays: number) => {
                        return 30;
                      },
                      service_code: "HANDAFTERNOON",
                      service_code_suffix: "HADD",
                      revised_rate: (currentDate: DateTime, businessDaysInTheFuture: number) => {
                        if (currentDate.weekdayLong == WeekDayLong.SUNDAY) return null;
                        if (currentDate.weekdayLong == WeekDayLong.SATURDAY) return 0;

                        if (businessDaysInTheFuture < 1) return 10;
                        return 0;
                      }
                    }
                  }
                },
                standard: {
                  enabled: true,
                  operational_days: -1,
                  cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                    return 0;
                  },
                  cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                    return 23;
                  },
                  cutoff_minute: (currentDate: DateTime, operationalDays: number) => {
                    return 59;
                  },
                  service_code: null,
                  default_rate: (currentDate: DateTime, businessDaysInTheFuture: number) => {
                    return 0;
                  },
                  split: {
                    morning: {
                      operational_days: -1,
                      cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                        if (currentDate.weekdayLong == WeekDayLong.MONDAY && operationalDays <= 2) return 2;
                        return 1;
                      },
                      cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                        if (currentDate.weekdayLong == WeekDayLong.MONDAY && operationalDays <= 2) return 11;
                        return 15;
                      },
                      cutoff_minute: (currentDate: DateTime, operationalDays: number) => {
                        if (currentDate.weekdayLong == WeekDayLong.MONDAY && operationalDays <= 2) return 30;
                        return 0;
                      },
                      service_code: "PRIORITY",
                      service_code_suffix: null,
                      revised_rate: (currentDate: DateTime, businessDaysInTheFuture: number) => {
                        if (currentDate.weekdayLong == WeekDayLong.SUNDAY) return null;
                        if (currentDate.weekdayLong == WeekDayLong.SATURDAY) return null;
                        return 39;
                      }
                    },
                    afternoon: {
                      operational_days: -1,
                      cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                        if (currentDate.weekdayLong == WeekDayLong.MONDAY && operationalDays <= 2) return 2;
                        return 1;
                      },
                      cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                        if (currentDate.weekdayLong == WeekDayLong.MONDAY && operationalDays <= 2) return 11;
                        return 15;
                      },
                      cutoff_minute: (currentDate: DateTime, operationalDays: number) => {
                        if (currentDate.weekdayLong == WeekDayLong.MONDAY && operationalDays <= 2) return 30;
                        return 0;
                      },
                      service_code: "STANDARD",
                      service_code_suffix: null,
                      revised_rate: (currentDate: DateTime, businessDaysInTheFuture: number) => {
                        if (currentDate.weekdayLong == WeekDayLong.SUNDAY) return null;
                        if (currentDate.weekdayLong == WeekDayLong.SATURDAY) return 29;

                        switch (businessDaysInTheFuture) {
                          case 0: case 1: return 19;
                          case 2: {
                            if (itemsTotalPrice / 100 < 100) return 10;
                            return 9;
                          };
                          case 3: {
                            if (itemsTotalPrice / 100 < 100) return 10;
                            return 4;
                          };
                          case 4: {
                            if (itemsTotalPrice / 100 < 100) return 10;
                            return 0;
                          };
                          default: {
                            if (itemsTotalPrice / 100 < 100) return 10;
                            return 0;
                          };
                        }
                      }
                    }
                  }
                }
              },
              [CountryCode.Ca]: {
                standard: {
                  enabled: true,
                  operational_days: -1,
                  cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                    return 1;
                  },
                  cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                    return 11;
                  },
                  cutoff_minute: (currentDate: DateTime, operationalDays: number) => {
                    return 0;
                  },
                  service_code: "STANDARD",
                  default_rate: (currentDate: DateTime, businessDaysInTheFuture: number) => {
                    if (currentDate.weekdayLong == WeekDayLong.SUNDAY) return null;
                    if (currentDate.weekdayLong == WeekDayLong.SATURDAY) return null;

                    return 0;
                  },
                  split: null
                }
              }
            }
          };

          // Check if the destination is a pickup location
          if (destination.country === CountryCode.Us) {
            const allowedAddress = {
              countryCode: CountryCode.Us,
              zip: '90058',
              provinceCode: 'CA',
              city: 'Vernon',
              name: undefined,
              firstName: undefined,
              lastName: undefined,
              address1: '2914 Leonis Blvd',
              address2: undefined,
              phone: undefined,
              company: 'The Million Roses'
            }

            if (
              destination.postal_code === allowedAddress.zip &&
              destination.province === allowedAddress.provinceCode &&
              destination.city === allowedAddress.city &&
              destination.address1 === allowedAddress.address1 &&
              destination.company_name === allowedAddress.company
            ) {
              config.pickup[CountryCode.Us].standard.enabled = true;
            }
          }

          // Refreching enabled delivery methods based on the distance.
          if (destination.country === CountryCode.Us && !config.pickup[CountryCode.Us].standard.enabled && origin.latitude && origin.longitude && destination.latitude && destination.longitude) {
            const ditanceInMeters = getDistance(
              { latitude: origin.latitude, longitude: origin.longitude },
              { latitude: destination.latitude, longitude: destination.longitude }
            );

            const distanceInMiles = ditanceInMeters * 0.000621371;
            if (distanceInMiles <= 40) {
              config.delivery[CountryCode.Us].local.enabled = true;
              config.delivery[CountryCode.Us].standard.enabled = false;
            }
          }

          const pickUpConfig = config.pickup[destination.country as keyof typeof config.pickup];
          if (pickUpConfig && Object.values(pickUpConfig).some(pickUpMethod => pickUpMethod.enabled)) {
            const formattedPickUpAddress = `${destination.address1}, ${destination.city}, ${destination.province ? destination.province + ' ' + destination.postal_code : destination.postal_code}`;
            // Loop through the next 30 days to generate the pickup rates
            for (let dayInTheFuture = 0; dayInTheFuture < shippingDaysToForcast; dayInTheFuture++) {
              // Format the DateTime to 'yyyy-MM-dd'
              const formattedDate = config.date.toFormat('yyyy-MM-dd');
              const minDeliveryDate = config.date.set({ hour: 0, minute: 0, second: 0 }).toJSDate();
              const maxDeliveryDate = config.date.set({ hour: 23, minute: 59, second: 59 }).toJSDate();

              // Check if current date in config is a holiday
              const normalizedConfigDate = config.date.toFormat('yyyy-MM-dd');
              const holiday = config.holidays.find(holiday => holiday.date.split(' ').at(0) === normalizedConfigDate);
              if (holiday && blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(origin.country)))) {
                console.log("Current date is a holiday and it's in the blocked list, skipping", blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(origin.country))));
                config.date = config.date.plus({ days: 1 });
                continue;
              }

              for (const pickUpMethod in pickUpConfig) {
                const pickUpMethodDelivery = pickUpConfig[pickUpMethod as keyof typeof pickUpConfig];
                if (pickUpMethodDelivery.enabled) {
                  const baseRate = pickUpMethodDelivery.default_rate(config.date, pickUpMethodDelivery.operational_days);
                  if (baseRate == null) continue;

                  if (pickUpMethodDelivery.split) {
                    // Logic for split rates
                  } else {
                    pickUpMethodDelivery.operational_days++;

                    const cutoffDays = pickUpMethodDelivery.cutoff_days(config.date, pickUpMethodDelivery.operational_days);
                    const cutoffHour = pickUpMethodDelivery.cutoff_hour(config.date, pickUpMethodDelivery.operational_days);
                    const cutoffMinute = pickUpMethodDelivery.cutoff_minute(config.date, pickUpMethodDelivery.operational_days);
                    if (cutoffDays > pickUpMethodDelivery.operational_days || (pickUpMethodDelivery.operational_days == cutoffDays && config.date.hour > cutoffHour) || (pickUpMethodDelivery.operational_days == cutoffDays && config.date.hour == cutoffHour && config.date.minute > cutoffMinute)) continue;

                    const rate: OutputRate = {
                      service_name: t(`rates.pickup.${pickUpMethod}.service_name`, { replace: { date: formattedDate, address: formattedPickUpAddress } }),
                      description: t(`rates.pickup.${pickUpMethod}.description`),
                      service_code: `${calculatedRates.rates.length}_${pickUpMethodDelivery.service_code}_${formattedDate}${pickUpMethodDelivery.service_code_suffix ? `_${pickUpMethodDelivery.service_code_suffix}_${formattedDate}` : ''}`,
                      currency: getCountryCurrancy(destination.country),
                      total_price: String(baseRate * 100),
                      min_delivery_date: minDeliveryDate,
                      max_delivery_date: maxDeliveryDate,
                    };

                    calculatedRates.rates.push(rate);
                  }
                }
              }

              config.date = config.date.plus({ days: 1 });
            }
          } else {
            // Loop through the next 30 days to calculate the delivery rates
            for (let dayInTheFuture = 0; dayInTheFuture < shippingDaysToForcast; dayInTheFuture++) {
              const formattedDate = config.date.toFormat('yyyy-MM-dd');
              const minDeliveryDate = config.date.set({ hour: 0, minute: 0, second: 0 }).toJSDate();
              const maxDeliveryDate = config.date.set({ hour: 23, minute: 59, second: 59 }).toJSDate();

              // Check for special occasions
              for (const specialOccasion of specialOccasions) {
                const supportedCountryEntry = specialOccasion.supported_countries.find(supportedCountry => supportedCountry.country === destination.country);
                if (!supportedCountryEntry) continue;
                if (supportedCountryEntry.supported_postal_codes.length > 0 && destination.postal_code && !supportedCountryEntry.supported_postal_codes.includes(destination.postal_code)) continue;

                const specialOccasionHolidays = new Holidays();
                specialOccasionHolidays.init(destination.country, destination.province ?? undefined, {
                  types: ["bank", "public", "observance", "optional", "school"],
                  languages: ["en"],
                  timezone
                });

                const holidays = specialOccasionHolidays.getHolidays(config.date.toJSDate());
                const holiday = holidays.find(holiday => holiday.name === supportedCountryEntry.name);
                const normalizedConfigDate = config.date.toFormat('yyyy-MM-dd');
                if (holiday && holiday.date.split(' ').at(0) === normalizedConfigDate) {
                  if (dayInTheFuture == 0 && config.date.hour >= specialOccasion.cutoff_hour) {
                    console.log("The currant date is a special occasion, and it's after the cutoff hour, skipping, too late for today");
                    continue;
                  }

                  console.log("Current date is a special occasion", holiday.name);
                  const rate: OutputRate = {
                    service_name: t(specialOccasion.i18n.service_name, { replace: { date: formattedDate } }),
                    description: t(specialOccasion.i18n.description),
                    service_code: `${calculatedRates.rates.length}_${specialOccasion.service_code}_${formattedDate}`,
                    currency: getCountryCurrancy(destination.country),
                    total_price: String(supportedCountryEntry.hardRate * 100),
                    min_delivery_date: minDeliveryDate,
                    max_delivery_date: maxDeliveryDate,
                  };

                  calculatedRates.rates.push(rate);
                }
              }

              // Check if current date in config is a holiday
              const normalizedConfigDate = config.date.toFormat('yyyy-MM-dd');
              const holiday = config.holidays.find(holiday => holiday.date.split(' ').at(0) === normalizedConfigDate);
              if (holiday && blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(origin.country)))) {
                console.log("Current date is a holiday and it's in the blocked list, skipping", blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(origin.country))));
                config.date = config.date.plus({ days: 1 });
                continue;
              }

              const deliveryConfig = config.delivery[destination.country as keyof typeof config.delivery];
              for (const shippingMethod in deliveryConfig) {
                const shippingMethodDelivery = deliveryConfig[shippingMethod as keyof typeof deliveryConfig];
                if (shippingMethodDelivery.enabled) {
                  const baseRate = shippingMethodDelivery.default_rate(config.date, config.business_days.number_of_days);
                  if (baseRate == null) continue;

                  if (shippingMethodDelivery.split) {
                    for (const split in shippingMethodDelivery.split) {
                      const splitDelivery = shippingMethodDelivery.split[split as keyof typeof shippingMethodDelivery.split];
                      // Since passed the rate is not null, we can assure today is operational day
                      splitDelivery.operational_days++;

                      const cutoffDays = splitDelivery.cutoff_days(config.date, splitDelivery.operational_days);
                      const cutoffHour = splitDelivery.cutoff_hour(config.date, splitDelivery.operational_days);
                      const cutoffMinute = splitDelivery.cutoff_minute(config.date, splitDelivery.operational_days);
                      if (cutoffDays > splitDelivery.operational_days || (splitDelivery.operational_days == cutoffDays && config.date.hour > cutoffHour) || (splitDelivery.operational_days == cutoffDays && config.date.hour == cutoffHour && config.date.minute > cutoffMinute)) continue;

                      const baseRateUdjustment = splitDelivery.revised_rate(config.date, config.business_days.number_of_days);
                      if (baseRateUdjustment == null) continue;

                      const finalRate = (baseRate + baseRateUdjustment) * 100;
                      let translation_prefix = `rates.${shippingMethod}.${split}`;
                      if (config.date.weekdayLong == WeekDayLong.SUNDAY || config.date.weekdayLong == WeekDayLong.SATURDAY) translation_prefix = `rates.${shippingMethod}.${split}.weekend`;
                      const rate: OutputRate = {
                        service_name: t(`${translation_prefix}.service_name`, { replace: { date: formattedDate } }),
                        description: t(`${translation_prefix}.description`),
                        service_code: `${calculatedRates.rates.length}_${splitDelivery.service_code}_${formattedDate}${splitDelivery.service_code_suffix ? `_${splitDelivery.service_code_suffix}_${formattedDate}` : ''}`,
                        currency: getCountryCurrancy(destination.country),
                        total_price: String(finalRate),
                        min_delivery_date: minDeliveryDate,
                        max_delivery_date: maxDeliveryDate,
                      };

                      calculatedRates.rates.push(rate);
                    }
                  } else {
                    shippingMethodDelivery.operational_days++;

                    const cutoffDays = shippingMethodDelivery.cutoff_days(config.date, shippingMethodDelivery.operational_days);
                    const cutoffHour = shippingMethodDelivery.cutoff_hour(config.date, shippingMethodDelivery.operational_days);
                    const cutoffMinute = shippingMethodDelivery.cutoff_minute(config.date, shippingMethodDelivery.operational_days);
                    if (cutoffDays > shippingMethodDelivery.operational_days || (shippingMethodDelivery.operational_days == cutoffDays && config.date.hour > cutoffHour) || (shippingMethodDelivery.operational_days == cutoffDays && config.date.hour == cutoffHour && config.date.minute > cutoffMinute)) continue;

                    let translation_prefix = `rates.${shippingMethod}`;
                    if (config.date.weekdayLong == WeekDayLong.SUNDAY || config.date.weekdayLong == WeekDayLong.SATURDAY) translation_prefix = `rates.${shippingMethod}.weekend`;
                    const rate: OutputRate = {
                      service_name: t(`${translation_prefix}.service_name`, { replace: { date: formattedDate } }),
                      description: t(`${translation_prefix}.description`),
                      service_code: `${calculatedRates.rates.length}_${shippingMethodDelivery.service_code}_${formattedDate}`,
                      currency: getCountryCurrancy(destination.country),
                      total_price: String(baseRate * 100),
                      min_delivery_date: minDeliveryDate,
                      max_delivery_date: maxDeliveryDate,
                    };

                    calculatedRates.rates.push(rate);
                  }
                }
              }

              config.date = config.date.plus({ days: 1 });
              if (!config.business_days.consider_weekends.includes(config.date.weekdayLong as WeekDayLong)) config.business_days.number_of_days++;
            }
          }

          break;
        }
        default: {
          const fallbackTimezone = "Europe/Budapest";
          // ? Disabling the localisation based on management request.
          // const timezone= destinationTimezone ? destinationTimezone.name : fallbackTimezone;
          const timezone = fallbackTimezone;
          const adaptedDate = date.setZone(timezone);

          destinationHolidays.init(destination.country, {
            types: holidaysTypes,
            languages: ["en"],
            timezone
          });

          const holidays = destinationHolidays.getHolidays(adaptedDate.toJSDate());
          if (destination.country != origin.country) holidays.push(...sourceHolidays.getHolidays(adaptedDate.toJSDate()));

          const legacyConfig = {
            holidays,
            timezone: timezone,
            date: adaptedDate,
            shipping_rates: () => {
              switch (destination.country) {
                case CountryCode.Mt: return { priority: null, express: 50, standard: 40, saturday: null };
                case CountryCode.Jp: return { priority: null, express: null, standard: 60, saturday: null };
                case CountryCode.Ae: return { priority: null, express: 80, standard: 70, saturday: null };
                case CountryCode.Hu: return { priority: 5000, express: 5000, standard: 5000, saturday: 7000 };
                case CountryCode.Hr: case CountryCode.Bg: return { priority: 50, express: 40, standard: 30, saturday: null };
                case CountryCode.Ch: case CountryCode.Gr: return { priority: 60, express: 50, standard: 40, saturday: null };
                case CountryCode.Dk: case CountryCode.Nl: return { priority: 70, express: 60, standard: 50, saturday: null };
                case CountryCode.Mc: case CountryCode.Fi: return { priority: null, express: null, standard: 50, saturday: null };
                case CountryCode.Xk: case CountryCode.Ba: return { priority: null, express: null, standard: 70, saturday: null };
                case CountryCode.Tr: case CountryCode.By: return { priority: null, express: null, standard: null, saturday: null };
                case CountryCode.Cz: case CountryCode.Be: case CountryCode.Sk: return { priority: 30, express: 20, standard: 10, saturday: null };
                case CountryCode.Ie: case CountryCode.Lu: case CountryCode.Pt: return { priority: 40, express: 30, standard: 20, saturday: null };
                case CountryCode.Lt: case CountryCode.Se: case CountryCode.Pl: return { priority: 45, express: 35, standard: 25, saturday: null };
                case CountryCode.Au: case CountryCode.Al: case CountryCode.Za: return { priority: null, express: null, standard: 75, saturday: null };
                case CountryCode.Il: case CountryCode.No: case CountryCode.Is: case CountryCode.Sg: case CountryCode.Ao: case CountryCode.Bh: return { priority: null, express: null, standard: 80, saturday: null };
                case CountryCode.At: case CountryCode.Fr: case CountryCode.De: case CountryCode.It: case CountryCode.Ro: case CountryCode.Es: case CountryCode.Gb: return { priority: 30, express: 20, standard: 10, saturday: 50 };
                default: return { priority: null, express: null, standard: 100, saturday: null };
              }
            },
            pickup: {
              row_standard: {
                enabled: (destination: Address): boolean => {
                  switch (destination.country) {
                    case CountryCode.Hu:
                      const allowedAddress = {
                        countryCode: CountryCode.Hu,
                        zip: '1037',
                        provinceCode: undefined,
                        city: 'Budapest',
                        name: undefined,
                        firstName: undefined,
                        lastName: undefined,
                        address1: 'Bojtár u. 55',
                        address2: undefined,
                        phone: undefined,
                        company: 'The Million Roses'
                      }

                      if (
                        destination.postal_code === allowedAddress.zip &&
                        destination.city === allowedAddress.city &&
                        destination.address1 === allowedAddress.address1 &&
                        destination.company_name === allowedAddress.company
                      ) {
                        return true;
                      }
                      return false;
                    default:
                      return false;
                  };
                },
                surcharge: 0,
                cutoff_days: 1,
                // ? The cutoff is 2PM on weekdays
                cutoff_hour: 13,
                service_code: (code: CountryCode): string => {
                  return 'PICKUP'
                },
                service_code_suffix: (code: CountryCode): string => {
                  return 'PUDD'
                },
                default_rate: (rate: ShippingMethodRate, businessDaysInTheFuture: number, currentDate: DateTime): number | null => {
                  if (currentDate.weekdayLong === WeekDayLong.SATURDAY || currentDate.weekdayLong === WeekDayLong.SUNDAY) return null;
                  return 0;
                }
              },
            },
            delivery: {
              row_standard: {
                enabled: true,
                surcharge: 0,
                cutoff_days: 1,
                // ? The cutoff is 3PM on weekdays
                cutoff_hour: 14,
                service_code: (code: CountryCode): string => {
                  switch (code) {
                    case CountryCode.Hu: return 'STDCOURIER';
                    case CountryCode.Gb: return 'GBSTANDARD';
                    default: return "ROWSTANDARD";
                  }
                },
                default_rate: (rate: ShippingMethodRate, businessDaysInTheFuture: number, currentDate: DateTime): {
                  method: 'priority' | 'express' | 'standard' | 'saturday',
                  rate: number
                } | null => {
                  if (currentDate.weekdayLong === WeekDayLong.SUNDAY) return null;
                  if (currentDate.weekdayLong === WeekDayLong.SATURDAY) {
                    if (rate.saturday != null) return { method: 'saturday', rate: rate.saturday };
                    return null;
                  };
                  switch (businessDaysInTheFuture) {
                    case 0: case 1: {
                      if (rate.priority === null) return null;
                      return { method: 'priority', rate: rate.priority };
                    }
                    case 2: case 3: {
                      if (rate.express === null) return null;
                      return { method: 'express', rate: rate.express };
                    }
                    default: {
                      if (rate.standard === null) return null;
                      return { method: 'standard', rate: rate.standard };
                    }
                  }
                }
              },
            },
            get_rates: (error?: any) => {
              if (error) console.error("Error using UPS API, resolving to legacy", error);
              if (!error) console.error("Resolving to legacz rates");

              let businessDaysInTheFuture = 0;
              const shippingRates = legacyConfig.shipping_rates();
              for (let dayInTheFuture = 0; dayInTheFuture < shippingDaysToForcast; dayInTheFuture++) {
                const formattedDate = legacyConfig.date.toFormat('yyyy-MM-dd');
                const minDeliveryDate = legacyConfig.date.set({ hour: 0, minute: 0, second: 0 }).toJSDate();
                const maxDeliveryDate = legacyConfig.date.set({ hour: 23, minute: 59, second: 59 }).toJSDate();

                // Check if current date in config is a holiday
                const normalizedConfigDate = legacyConfig.date.toFormat('yyyy-MM-dd');
                const holiday = legacyConfig.holidays.find(holiday => holiday.date.split(' ').at(0) === normalizedConfigDate);
                if (holiday && blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(origin.country)))) {
                  console.log("Current date is a holiday and it's in the blocked list, skipping", blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(origin.country))));
                  legacyConfig.date = legacyConfig.date.plus({ days: 1 });
                  continue;
                }

                const pickUpConfig = legacyConfig.pickup;
                const deliveryConfig = legacyConfig.delivery;
                if (pickUpConfig && Object.values(pickUpConfig).some(pickUpMethod => pickUpMethod.enabled(destination))) {
                  const formattedPickUpAddress = `${destination.address1}, ${destination.city}, ${destination.province ? destination.province + ' ' + destination.postal_code : destination.postal_code}`;

                  for (const pickUpMethod in pickUpConfig) {
                    const pickUpMethodDelivery = pickUpConfig[pickUpMethod as keyof typeof pickUpConfig];
                    if (pickUpMethodDelivery.enabled(destination)) {
                      if (pickUpMethodDelivery.cutoff_days > dayInTheFuture || (pickUpMethodDelivery.cutoff_days === dayInTheFuture && legacyConfig.date.hour > pickUpMethodDelivery.cutoff_hour)) continue;

                      const calculatedRate = pickUpMethodDelivery.default_rate(shippingRates, businessDaysInTheFuture, legacyConfig.date);
                      if (calculatedRate !== null) {
                        const totalRate = calculatedRate + pickUpMethodDelivery.surcharge;
                        const rate: OutputRate = {
                          service_name: t(`rates.pickup.${pickUpMethod}.service_name`, { replace: { date: formattedDate, address: formattedPickUpAddress } }),
                          description: t(`rates.pickup.${pickUpMethod}.description`),
                          service_code: `${calculatedRates.rates.length}_${pickUpMethodDelivery.service_code(destination.country)}_${formattedDate}${pickUpMethodDelivery.service_code_suffix(destination.country) ? `_${pickUpMethodDelivery.service_code_suffix(destination.country)}_${formattedDate}` : ''}`,
                          currency: getCountryCurrancy(destination.country),
                          total_price: String(totalRate * 100),
                          min_delivery_date: minDeliveryDate,
                          max_delivery_date: maxDeliveryDate,
                        };

                        calculatedRates.rates.push(rate);
                      }
                    }
                  }
                } else {
                  for (const shippingMethod in deliveryConfig) {
                    const shippingMethodDelivery = deliveryConfig[shippingMethod as keyof typeof deliveryConfig];
                    if (shippingMethodDelivery.enabled) {
                      if (shippingMethodDelivery.cutoff_days > dayInTheFuture || (shippingMethodDelivery.cutoff_days === dayInTheFuture && legacyConfig.date.hour > shippingMethodDelivery.cutoff_hour)) continue;

                      let calculatedRate = shippingMethodDelivery.default_rate(shippingRates, businessDaysInTheFuture, legacyConfig.date);
                      if (calculatedRate !== null) {
                        let totalRate = calculatedRate.rate + shippingMethodDelivery.surcharge;
                        const rate: OutputRate = {
                          service_name: t(`rates.${shippingMethod}.service_name`, { replace: { date: formattedDate, type: t(`rates.${shippingMethod}.type.${calculatedRate.method}`) } }),
                          description: t(`rates.${shippingMethod}.description`),
                          service_code: `${calculatedRates.rates.length}_${shippingMethodDelivery.service_code(destination.country)}_${formattedDate}`,
                          currency: getCountryCurrancy(destination.country),
                          total_price: String(totalRate * 100),
                          min_delivery_date: minDeliveryDate,
                          max_delivery_date: maxDeliveryDate,
                        };

                        calculatedRates.rates.push(rate);
                      }
                    }
                  }
                }


                legacyConfig.date = legacyConfig.date.plus({ days: 1 });
                if (legacyConfig.date.weekdayLong !== WeekDayLong.SATURDAY && legacyConfig.date.weekdayLong !== WeekDayLong.SUNDAY) businessDaysInTheFuture++;
              }
            }
          };

          const pickupIndicator = Array.from(Object.values(legacyConfig.pickup)).some(pickUpMethod => pickUpMethod.enabled(destination));
          if (pickupIndicator) {
            legacyConfig.get_rates(new Error("No pickup rates availalbe using UPS API"));
            break;
          }

          const receivedHandle = request.headers.get("X-Shopify-Shop-Domain");
          if (receivedHandle) {
            try {
              // BUG Shopify sent data to the server doesnt contain the weight information allegedly existing in the grams field. The weight information is needed to calculate the shipping rates. The server should request the weight information directly from the shopify API.

              const { session, admin } = await unauthenticated.admin(receivedHandle);
              const requestUrl = new URL(request.url);

              if (!admin || !session) throw new Error("Session or admin is not available");
              const { authenticated, upsAccessToken } = await ups.authenticate.owner(session);
              if (!authenticated) throw new Error("UPS session is not available");
              if (!upsAccessToken?.accessToken) throw new Error("UPS access token is not available");

              const requestOption = RateRequestOption.SHOP;

              const determineLineWeight = (line: Line): number => {
                // TODO APPROVAL PENDING: if no information default weight to 1kg
                if (!line.merchenadiseWeight) return 1;
                switch (line.merchenadiseWeight.weightUnit) {
                  case MerchandiseWeightUnit.KILOGRAMS:
                    return line.merchenadiseWeight.weight;
                  case MerchandiseWeightUnit.GRAMS:
                    return line.merchenadiseWeight.weight / 1000;
                  case MerchandiseWeightUnit.POUNDS:
                    return line.merchenadiseWeight.weight * 0.453592;
                  case MerchandiseWeightUnit.OUNCES:
                    return line.merchenadiseWeight.weight * 0.0283495;
                }
              }

              const totalWeight = isExtension
                ? inputRate.lines.reduce((total, line) => total + determineLineWeight(line) * line.quantity, 0)
                : inputRate.items.reduce((total, item) => total + Math.max(item.grams / 1000, 1) * item.quantity, 0);

              console.log(`Total wieght on the ${isExtension ? 'extension' : 'server'} is ${totalWeight} Kilograms`);

              const Package = isExtension
                // TODO The wieght should be determined more carefully, especially with the fallback since it's multiplied by the quantity it might get too high.
                ? inputRate.lines.flatMap((line, index): Package[] => {
                  const shipmentPackage: Package = {
                    PackagingType: {
                      // TODO Determine the box of the produc
                      Code: PackagingTypeCode.UNKNOWN,
                      Description: "Unknown"
                    },
                    // TODO Determine the dimensions of the product
                    // Dimensions: {
                    //   UnitOfMeasurement: {
                    //     Code: DimensionUnitOfMeasurementCode.CM,
                    //     Description: "Centimeters"
                    //   },
                    //   Length: line.properties.length,
                    //   Width: line.properties.width,
                    //   Height: line.properties.height
                    // },
                    PackageWeight: {
                      UnitOfMeasurement: {
                        Code: WeightUnitOfMeasurementCode.KGS,
                        Description: "Kilograms"
                      },
                      Weight: Math.max(determineLineWeight(line), 1).toString()
                    }
                  };

                  return Array.from({ length: line.quantity }, () => shipmentPackage);
                })
                : inputRate.items.flatMap((item, index): Package[] => {
                  const shipmentPackage: Package = {
                    PackagingType: {
                      Code: PackagingTypeCode.UNKNOWN,
                      Description: "Unknown"
                    },
                    // TODO Determine the dimensions of the product
                    // Dimensions: {
                    //   UnitOfMeasurement: {
                    //     Code: DimensionUnitOfMeasurementCode.CM,
                    //     Description: "Centimeters"
                    //   },
                    //   Length: 10,
                    //   Width: 10,
                    //   Height: 10
                    // },
                    PackageWeight: {
                      UnitOfMeasurement: {
                        Code: WeightUnitOfMeasurementCode.KGS,
                        Description: "Kilograms"
                      },
                      Weight: Math.max((item.grams), 1).toString()
                    }
                  };

                  return Array.from({ length: item.quantity }, () => shipmentPackage);
                });

              const upsResponses = await Promise.allSettled([
                ups.api(upsAccessToken?.accessToken).getRates({
                  Request: {
                    RequestOption: requestOption,
                  },
                  Shipment: {
                    Package,
                    Shipper: {
                      Name: String(origin.company_name),
                      Address: {
                        AddressLine: [
                          String(origin.address1),
                          String(origin.address2),
                        ],
                        City: String(origin.city),
                        // StateProvinceCode: String(origin.province),
                        PostalCode: String(origin.postal_code),
                        CountryCode: origin.country,
                      }
                    },
                    ShipFrom: {
                      Name: String(origin.company_name),
                      Address: {
                        AddressLine: [
                          String(origin.address1),
                          String(origin.address2),
                        ],
                        City: String(origin.city),
                        PostalCode: String(origin.postal_code),
                        CountryCode: origin.country,
                      }
                    },
                    ShipTo: {
                      Name: String(destination.name),
                      Address: {
                        AddressLine: [
                          String(destination.address1),
                          String(destination.address2),
                        ],
                        City: String(destination.city),
                        // StateProvinceCode: String(destination.province),
                        PostalCode: String(destination.postal_code),
                        CountryCode: destination.country,
                      },
                    },
                    // ? Why when I enable this nothing changes?
                    // ShippingServiceOptions: {
                    //   SaturdayDeliveryIndicator: "true",
                    //   SundayDeliveryIndicator: "true",
                    // },
                    ShippingtotalWeight: {
                      UnitOfMeasurement: {
                        Code: WeightUnitOfMeasurementCode.KGS,
                        Description: "Kilograms"
                      },
                      Weight: Math.max(Math.round(totalWeight), 1).toString()
                    },
                    NumOfPieces: String(isExtension ? inputRate.lines.length : inputRate.items.length),
                    // DeliveryTimeInformation: {
                    //   PackageBillType: PackageBillType.WWEF_PALLET,
                    //   Pickup: {
                    //     Date: adaptedDate.toFormat('yyyyMMdd'),
                    //     Time: '120000'
                    //   }
                    // },
                    InvoiceLineTotal: {
                      CurrencyCode: getCountryCurrancy(destination.country),
                      MonetaryValue: String(itemsTotalPrice / 100)
                    },
                    // WWEShipmentIndicator: "true"
                  }
                }, {
                  option: requestOption,
                  version: RateReqeustVersion.V2403
                }),
                ups.api(upsAccessToken?.accessToken).getTimeInTransit({
                  originCountryCode: origin.country,
                  // originCityName: String(origin.city),
                  originPostalCode: String(origin.postal_code),
                  destinationCountryCode: destination.country,
                  // destinationCityName: String(destination.city),
                  destinationPostalCode: String(destination.postal_code),
                  // shipDate: adaptedDate.plus({ days: 1 }).toFormat('yyyy-MM-dd'),
                  residentialIndicator: "01",
                  shipDate: adaptedDate.toFormat('yyyy-MM-dd'),
                  shipTime: '15:00:00',
                  weight: Math.max(Math.round(totalWeight), 1),
                  weightUnitOfMeasure: WeightUnitOfMeasurementCode.KGS,
                  dropOffAtFacilityIndicator: DropOffAtFacilityIndicator.DROPOFF_BY_SHIPPER,
                  shipmentContentsValue: itemsTotalPrice,
                  shipmentContentsCurrencyCode: inputRate.currency,
                  // billType: PackageBillType.WWEF_PALLET
                }, {
                  version: TimeInTransitReqeustVersion.V1
                })
              ]);

              const upsRates = upsResponses[0];
              const upsTimeInTransit = upsResponses[1];
              const enableTimeInTransit = false;


              // ? Checking if the response is fulfilled otherwise fallback. 
              if (upsRates?.status == "fulfilled") {
                if (upsRates.value.error) {
                  console.error("Error while trying to fetch rates, resulting a fallback", JSON.stringify(upsRates.value.error, null, 2));
                  throw new Error("UPS rates are not available");
                } else {
                  const upsRatesResponse = upsRates.value.RateResponse;
                  if (!upsRatesResponse) {
                    console.error("Error while trying to fetch rates, resulting a fallback", JSON.stringify(upsRates.value, null, 2));
                    throw new Error("UPS rates are not available");
                  }

                  // ? Checking if the response for time in transit is fulfilled and if it's enabled. Otherwise use hard logic to project the rates.
                  if (upsTimeInTransit?.status == "fulfilled" && enableTimeInTransit) {
                    if (upsTimeInTransit.value.error) {
                      console.error("Error while trying to fetch time in transit, resulting a fallback", JSON.stringify(upsTimeInTransit.value.error, null, 2));
                      throw new Error("UPS time in transit is not available");
                    }

                    // TODO handle the projection of the rates based on the rates time in transit.
                    // BUG The response is simply not returning the wordwide rates but only domestic rates, but they're kinda the same !! we neeed more info.
                  } else {
                    if (upsTimeInTransit?.status == "fulfilled" && upsTimeInTransit.value.error && !enableTimeInTransit) {
                      console.error("Error while trying to fetch time in transit, resulting a fallback", JSON.stringify(upsTimeInTransit.value.error, null, 2));
                      throw new Error("UPS time in transit is not available");
                    } else {
                      console.error("The time in transit is disabled, resulting an alternative projection");

                      destinationHolidays.init(destination.country, {
                        types: holidaysTypes,
                        languages: ["en"],
                        timezone
                      });

                      const holidays = destinationHolidays.getHolidays(adaptedDate.toJSDate());
                      if (destination.country != origin.country) holidays.push(...sourceHolidays.getHolidays(adaptedDate.toJSDate()));

                      const shippingRates: UPSShippingRate[] = []
                      if (Array.isArray(upsRatesResponse.RatedShipment)) {
                        if (upsRatesResponse.RatedShipment.length == 0) throw new Error("UPS rates are not available");
                        for (const rate of upsRatesResponse.RatedShipment) {
                          const rateCode = rate.Service.Code as ServiceCode;
                          const rateName = rate.Service.Description;
                          const ratePrice = rate.TotalCharges.MonetaryValue;
                          const rateCurrency = rate.TotalCharges.CurrencyCode;

                          shippingRates.push({
                            method: rateName,
                            service_code: rateCode,
                            rate: ratePrice,
                            currency: rateCurrency
                          });
                        }
                      } else {
                        const rate = upsRatesResponse.RatedShipment;
                        const rateCode = rate.Service.Code as ServiceCode;
                        const rateName = rate.Service.Description;
                        const ratePrice = rate.TotalCharges.MonetaryValue;
                        const rateCurrency = rate.TotalCharges.CurrencyCode;

                        shippingRates.push({
                          method: rateName,
                          service_code: rateCode,
                          rate: ratePrice,
                          currency: rateCurrency
                        });
                      }

                      const config = {
                        holidays,
                        timezone: timezone,
                        date: adaptedDate,
                        start_date: adaptedDate,
                        shipping_rates: shippingRates,
                        grouped_rates: {
                          fast: {
                            service_codes: [ServiceCode.WORLDWIDE_EXPRESS, ServiceCode.WORLDWIDE_EXPRESS_PLUS, ServiceCode.WORLDWIDE_SAVER, ServiceCode.WORLDWIDE_EXPRESS_FREIGHT, ServiceCode.WORLDWIDE_EXPRESS_FREIGHT_MIDDAY],
                            min_days: 1,
                            max_days: 3,
                          },
                          moderate: {
                            service_codes: [ServiceCode.WORLDWIDE_EXPEDITED],
                            min_days: 2,
                            max_days: 5,
                          },
                          slow: {
                            service_codes: [ServiceCode.WORLDWIDE_STANDARD],
                            min_days: 3,
                            max_days: 7,
                          }
                        },
                        delivery: (grouped_rates: UPSGroupedRates, shipping_rates: UPSShippingRate[]): UPSDeliveryConfig => {
                          return Array.from(Object.keys(grouped_rates)).map(group => {
                            const groupConfig = grouped_rates[group as keyof UPSGroupedRates];
                            const groupShippingRates = shipping_rates.filter(rate => groupConfig.service_codes.includes(rate.service_code));
                            if (groupShippingRates.length == 0) return null;

                            return {
                              [group]: {
                                enabled: true,
                                surcharge: 0,
                                cutoff_days: groupConfig.min_days,
                                cutoff_hour: 23,
                                default_rate: 0,
                                shipping_group: groupConfig,
                                split: groupShippingRates.map(rate => {
                                  return {
                                    operational_days: -1,
                                    cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                                      return 0;
                                    },
                                    cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                                      return 23;
                                    },
                                    cutoff_minute: (currentDate: DateTime, operationalDays: number) => {
                                      return 59;
                                    },
                                    shipping_rate: rate,
                                    service_code_suffix: null,
                                    revised_rate: (businessDaysInTheFuture: number, currentDate: DateTime): {
                                      rate: number,
                                      currency: string
                                    } | null => {
                                      // FIXME The holidays are not being considered in the calculation. Sort out with management.
                                      if (currentDate.weekdayLong === WeekDayLong.SUNDAY) return null;
                                      if (currentDate.weekdayLong === WeekDayLong.SATURDAY) return null;
                                      if (businessDaysInTheFuture < groupConfig.min_days) return null;
                                      if (businessDaysInTheFuture > groupConfig.max_days) return null;
                                      return {
                                        rate: Number(rate.rate.replace(',', '')),
                                        currency: rate.currency
                                      };
                                    }
                                  }
                                }).reduce((acc: UPSDeliveryConfigSplit, rate) => {
                                  acc[rate.shipping_rate.service_code] = rate;
                                  return acc;
                                }, {})
                              }
                            }
                          }).filter(group => group !== null).reduce((acc, group) => {
                            return { ...acc, ...group }
                          });
                        }
                      };

                      let businessDaysInTheFuture = 0;
                      for (let dayInTheFuture = 0; dayInTheFuture < shippingDaysToForcast; dayInTheFuture++) {
                        const formattedDate = config.date.toFormat('yyyy-MM-dd');

                        // Check if current date in config is a holiday
                        const normalizedConfigDate = config.date.toFormat('yyyy-MM-dd');
                        const holiday = config.holidays.find(holiday => holiday.date.split(' ').at(0) === normalizedConfigDate);
                        if (holiday && blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(origin.country)))) {
                          console.log("Current date is a holiday and it's in the blocked list, skipping", blockedOccasions.find(blockedOccasion => (blockedOccasion.name === holiday.name && blockedOccasion.supported_countries.includes(origin.country))));
                          config.date = config.date.plus({ days: 1 });
                          continue;
                        }

                        const deliveryConfig = config.delivery(config.grouped_rates, config.shipping_rates);
                        for (const shippingMethod in deliveryConfig) {
                          const shippingMethodDelivery = deliveryConfig[shippingMethod];
                          if (shippingMethodDelivery.enabled) {
                            if (shippingMethodDelivery.cutoff_days > businessDaysInTheFuture || (shippingMethodDelivery.cutoff_days === businessDaysInTheFuture && config.date.hour > shippingMethodDelivery.cutoff_hour)) continue;

                            const minDeliveryDate = config.start_date.plus({ days: shippingMethodDelivery.shipping_group.min_days }).toJSDate();
                            const maxDeliveryDate = config.start_date.plus({ days: shippingMethodDelivery.shipping_group.max_days + 2 }).toJSDate();

                            for (const split in shippingMethodDelivery.split) {
                              const splitDelivery = shippingMethodDelivery.split[split];
                              const calculatedRate = splitDelivery.revised_rate(businessDaysInTheFuture, config.date);
                              if (calculatedRate !== null) {
                                splitDelivery.operational_days++;

                                const rate: OutputRate = {
                                  service_name: t(`ups_rates.${split}.service_name`, { replace: { date: formattedDate } }),
                                  description: t(`ups_rates.${split}.description`),
                                  service_code: `${calculatedRates.rates.length}_UPS${splitDelivery.shipping_rate.service_code}_${formattedDate}${splitDelivery.service_code_suffix ? `_${splitDelivery.service_code_suffix}_${formattedDate}` : ''}`,
                                  currency: calculatedRate.currency,
                                  total_price: String(calculatedRate.rate * 100),
                                  min_delivery_date: minDeliveryDate,
                                  max_delivery_date: maxDeliveryDate,
                                };

                                calculatedRates.rates.push(rate);
                              }
                            }
                          }
                        }

                        config.date = config.date.plus({ days: 1 });
                        if (config.date.weekdayLong !== WeekDayLong.SATURDAY && config.date.weekdayLong !== WeekDayLong.SUNDAY) businessDaysInTheFuture++;
                      }
                    }
                  }
                }
              } else {
                console.error("Error while trying to fetch rates, resulting a fallback", JSON.stringify(upsRates.reason, null, 2));
                throw new Error("UPS rates are not available");
              }
            } catch (error) {
              legacyConfig.get_rates(error);
            }
          } else {
            legacyConfig.get_rates(new Error("No shop domain provided"));
          }

          break;
        }
      }

      // XXX Handling output.
      if (isExtension) {
        const extensionOutputStaging = calculatedRates.rates.map(rate => {
          const parsedDate = String(rate.service_code.split('_').at(-1))
          if (!parsedDate) return null;

          const parsedDateValue = new Date(parsedDate);
          if (!parsedDateValue || parsedDateValue.toString() == 'Invalid Date') return null;

          return parsedDate;
        }).filter(rate => rate !== null);

        // remove duplicates
        const extensionOutput = Array.from(new Set(extensionOutputStaging));

        // [ ] - Check extension targetted output.
        // return json([], {headers: {"Access-Control-Allow-Origin": "*"}});
        return json(extensionOutput, { headers: { "Access-Control-Allow-Origin": "*" } });
      }

      return json(calculatedRates, { headers: { "Access-Control-Allow-Origin": "*" } });
    }
    default: {
      return json(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST",
          "Access-Control-Allow-Headers": "Content-Type, X-Shopify-Shop-Domain",
        },
      });
    }
  }
};

export const loader = async ({ request }: ActionFunctionArgs) => {
  return json(null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Headers": "Content-Type, X-Shopify-Shop-Domain",
    },
  });
}