import { type ActionFunctionArgs } from "@remix-run/node";
import * as CountriesTimezones from "countries-and-timezones";
import type { HolidaysTypes } from "date-holidays";
import Holidays from "date-holidays";
import { getDistance } from "geolib";
import Backend from "i18next-fs-backend";
import { DateTime } from "luxon";
import { resolve } from "node:path";
import { RemixI18Next } from "remix-i18next/server";
import tz_lookup from "tz-lookup";
import ZipCodes from "zipcodes";
import { ResponseHelper } from "~/utils.server";
import type {
  Address,
  CarrierServiceOutput,
  CarrierServiceV3Input,
  InputRate,
  OutputRate,
  PickUpAddress,
  ShippingMethodRate,
} from "../types/CarrierService";
import { WeekDayLong } from "../types/CarrierService";
import { CountryCode } from "../types/codegen/admin/admin.types";
import { SpainProvinceCode, USProvinceCode } from "../types/Provinces";
import { containsAllFromAnyCollection } from "../utils";

export const origins: { [CountryCode.Us]: Address;[CountryCode.Hu]: Address } =
{
  [CountryCode.Us]: {
    country: CountryCode.Us,
    postal_code: "90023",
    province: "CA",
    city: "Los Angeles",
    name: null,
    address1: "2301 E 7th St",
    address2: "Unit B112",
    address3: null,
    latitude: 34.0347798,
    longitude: -118.2227052,
    phone: "+14247819900",
    fax: null,
    email: null,
    address_type: null,
    company_name: "The Million Roses",
  },
  [CountryCode.Hu]: {
    country: CountryCode.Hu,
    postal_code: "1037",
    province: null,
    city: "Budapest",
    name: null,
    address1: "Bojtár utca 55-57",
    address2: "",
    address3: null,
    latitude: 47.5591867,
    longitude: 19.0404059,
    phone: "",
    fax: null,
    email: null,
    address_type: null,
    company_name: "The Million Roses",
  },
};

export const pickups: {
  [CountryCode.Us]: PickUpAddress;
  [CountryCode.Hu]: PickUpAddress;
} = {
  [CountryCode.Us]: {
    countryCode: CountryCode.Us,
    zip: "90058",
    provinceCode: "CA",
    city: "Vernon",
    name: null,
    firstName: null,
    lastName: null,
    address1: "2914 Leonis Blvd",
    address2: "",
    phone: null,
    company: null,
  },
  [CountryCode.Hu]: {
    countryCode: CountryCode.Hu,
    zip: "1037",
    provinceCode: null,
    city: "Budapest",
    name: null,
    firstName: null,
    lastName: null,
    address1: "Bojtár u. 55",
    address2: "",
    phone: null,
    company: null,
  },
};

export const getCountryCurrancy = (code: CountryCode) => {
  switch (code) {
    case CountryCode.Us:
    case CountryCode.Ca:
      return "USD";
    case CountryCode.Hu:
      return "HUF";
    case CountryCode.Gb:
      return "GBP";
    default:
      return "EUR";
  }
};

// FIXME A better solution after product data gets updated
export const specialFlowerArrangmentsCollection = [
  ["classic", "superdome"],
  ["supreme", "dome"],
  ["supreme", "superdome"],
  ["heart", "dome"],
  ["deluxe"],
];

export const localDeliveryEnabledForTheUS = (
  origin: Address,
  destination: Address,
) => {
  if (!origin.latitude || !origin.longitude) return false;

  const MetersToMiles = 0.000621371;

  if (destination.country === CountryCode.Us && destination.postal_code) {
    const zipCode = ZipCodes.lookup(destination.postal_code);
    if (zipCode) {
      const ditanceInMeters = getDistance(
        { latitude: origin.latitude, longitude: origin.longitude },
        { latitude: zipCode.latitude, longitude: zipCode.longitude },
      );

      const distanceInMiles = ditanceInMeters * MetersToMiles;
      if (distanceInMiles <= 40) return true;
      return false;
    }
  }

  if (!destination.latitude || !destination.longitude) return false;
  const ditanceInMeters = getDistance(
    { latitude: origin.latitude, longitude: origin.longitude },
    { latitude: destination.latitude, longitude: destination.longitude },
  );

  const distanceInMiles = ditanceInMeters * MetersToMiles;
  if (distanceInMiles <= 40) return true;
  return false;
};

export const standardDeliveryEnabledForTheUS = (
  origin: Address,
  destination: Address,
  inputRate: InputRate,
  isExtension: boolean | undefined,
) => {
  const isLocalDelivery = localDeliveryEnabledForTheUS(origin, destination);

  if (
    !isLocalDelivery &&
    inputRate.destination?.country == CountryCode.Us &&
    inputRate.destination?.province == USProvinceCode.Ca &&
    hasDeluxeDomeProductInCart(inputRate, isExtension)
  )
    return false;

  return !isLocalDelivery;
};

export const hasDeluxeDomeProductInCart = (
  inputRate: InputRate,
  isExtension: boolean | undefined,
) => {
  const regex = /\bDeluxe\b.*\bDome\b|\bDome\b.*\bDeluxe\b/i;
  return isExtension
    ? inputRate.lines.some((line) => regex.test(line.merchandise.title))
    : inputRate.items.some((item) => regex.test(item.name));
};

export const sameDayDeliveryEnabledForHungary = (
  origin: Address,
  destination: Address,
) => {
  if (destination.country !== CountryCode.Hu) return false;
  if (
    destination.postal_code?.startsWith("1") ||
    destination.postal_code?.startsWith("2")
  )
    return true;
  return false;
};

export const pickupMethodEnabled = (origin: Address, destination: Address) => {
  function isAllowedCountry(
    country: CountryCode,
  ): country is CountryCode.Us | CountryCode.Hu {
    return [CountryCode.Us, CountryCode.Hu].includes(country);
  }

  if (!isAllowedCountry(origin.country)) return false;

  const allowedAddress = pickups[origin.country];

  if (
    destination.postal_code === allowedAddress.zip &&
    destination.province === allowedAddress.provinceCode &&
    destination.city === allowedAddress.city &&
    destination.address1 === allowedAddress.address1 &&
    (!destination.address2 || destination.address2 === allowedAddress.address2)
  ) {
    return true;
  }

  return false;
};

export const usAndCaConfig = (
  origin: Address,
  destination: Address,
  holidays: HolidaysTypes.Holiday[],
  timezone: string,
  date: DateTime,
  inputRate: InputRate,
  isExtension: boolean | undefined,
) => {
  return {
    holidays,
    timezone,
    business_days: {
      number_of_days: 0,
      consider_weekends: [WeekDayLong.SATURDAY, WeekDayLong.SUNDAY],
    },
    date,
    pickup: ((code: CountryCode) => {
      switch (code) {
        case CountryCode.Us: {
          return {
            standard: {
              enabled: pickupMethodEnabled(origin, destination),
              effective_days_counter: {
                operational: -1,
                business: 0,
                weekend: 0,
              },
              cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                return 0;
              },
              cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                // Custom temporary configuration
                if (
                  currentDate.toFormat("yyyy-MM-dd") === "2025-02-11" ||
                  currentDate.toFormat("yyyy-MM-dd") === "2025-02-12" ||
                  currentDate.toFormat("yyyy-MM-dd") === "2025-02-13"
                )
                  return 11;

                // Default configuration
                return 10;
              },
              cutoff_minute: (
                currentDate: DateTime,
                operationalDays: number,
              ) => {
                return 0;
              },
              service_code: "PICKUP",
              service_code_suffix: "PUDD",
              default_rate: (
                currentDate: DateTime,
                businessDaysInTheFuture: number,
              ) => {
                if (currentDate.weekdayLong == WeekDayLong.SUNDAY) return null;
                if (currentDate.weekdayLong == WeekDayLong.SATURDAY)
                  return null;

                // Custom temporary configuration to disable pickup on specific days
                if (
                  currentDate.toFormat("yyyy-MM-dd") === "2026-02-11" ||
                  currentDate.toFormat("yyyy-MM-dd") === "2026-02-12" ||
                  currentDate.toFormat("yyyy-MM-dd") === "2026-02-13"
                )
                  return null;

                return 0;
              },
              split: null,
            },
          };
        }
        default: {
          return null;
        }
      }
    })(destination.country),
    delivery: ((code: CountryCode) => {
      switch (code) {
        case CountryCode.Us: {
          return {
            local: {
              enabled: localDeliveryEnabledForTheUS(origin, destination),
              effective_days_counter: {
                operational: -1,
                business: 0,
                weekend: 0,
              },
              cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                return 0;
              },
              cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                return 23;
              },
              cutoff_minute: (
                currentDate: DateTime,
                operationalDays: number,
              ) => {
                return 59;
              },
              service_code: null,
              default_rate: (
                currentDate: DateTime,
                businessDaysInTheFuture: number,
              ) => {
                return 0;
              },
              split: {
                morning: {
                  effective_days_counter: {
                    operational: -1,
                    business: 0,
                    weekend: 0,
                  },
                  cutoff_days: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    return 1;
                  },
                  cutoff_hour: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    return 11;
                  },
                  cutoff_minute: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    return 30;
                  },
                  service_code: "HANDMORNING",
                  service_code_suffix: "HMDD",
                  revised_rate: (
                    specialFlowerArrangementsInCart: boolean,
                    cartTotalIsSub100: boolean,
                    currentDate: DateTime,
                    effectiveDaysCounter: {
                      operational: number;
                      business: number;
                      weekend: number;
                    },
                  ) => {
                    if (currentDate.weekdayLong == WeekDayLong.MONDAY)
                      return null;
                    if (currentDate.weekdayLong == WeekDayLong.SUNDAY)
                      return null;
                    if (currentDate.weekdayLong == WeekDayLong.SATURDAY)
                      return null;
                    return 45;
                  },
                },
                afternoon: {
                  effective_days_counter: {
                    operational: -1,
                    business: 0,
                    weekend: 0,
                  },
                  cutoff_days: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    return 0;
                  },
                  cutoff_hour: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    // Custom temporary configuration
                    if (
                      currentDate.toFormat("yyyy-MM-dd") === "2025-02-10" ||
                      currentDate.toFormat("yyyy-MM-dd") === "2025-02-11" ||
                      currentDate.toFormat("yyyy-MM-dd") === "2025-02-12" ||
                      currentDate.toFormat("yyyy-MM-dd") === "2025-02-13"
                    )
                      return 9;

                    // Default configuration
                    return 10;
                  },
                  cutoff_minute: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    // Custom temporary configuration
                    if (
                      currentDate.toFormat("yyyy-MM-dd") === "2025-02-10" ||
                      currentDate.toFormat("yyyy-MM-dd") === "2025-02-11" ||
                      currentDate.toFormat("yyyy-MM-dd") === "2025-02-12" ||
                      currentDate.toFormat("yyyy-MM-dd") === "2025-02-13"
                    )
                      return 0;

                    // Default configuration
                    return 0;
                  },
                  service_code: "HANDAFTERNOON",
                  service_code_suffix: "HADD",
                  revised_rate: (
                    specialFlowerArrangementsInCart: boolean,
                    cartTotalIsSub100: boolean,
                    currentDate: DateTime,
                    effectiveDaysCounter: {
                      operational: number;
                      business: number;
                      weekend: number;
                    },
                  ) => {
                    if (currentDate.weekdayLong == WeekDayLong.SUNDAY)
                      return null;
                    if (currentDate.weekdayLong == WeekDayLong.SATURDAY)
                      return null;

                    if (currentDate.weekdayLong == WeekDayLong.MONDAY) {
                      if (effectiveDaysCounter.operational == 3) {
                        if (
                          currentDate.hour > 11 ||
                          (currentDate.hour == 11 && currentDate.minute > 30)
                        )
                          return 30;
                        return 0;
                      } else if (effectiveDaysCounter.operational < 3) {
                        return 30;
                      }
                    }

                    if (effectiveDaysCounter.operational === 0) {
                      return 30;
                    } else if (effectiveDaysCounter.operational === 1) {
                      if (
                        currentDate.hour > 15 ||
                        (currentDate.hour == 15 && currentDate.minute > 0)
                      )
                        return 30;
                      return 0;
                    } else {
                      return 0;
                    }
                  },
                },
              },
            },
            standard: {
              enabled: standardDeliveryEnabledForTheUS(
                origin,
                destination,
                inputRate,
                isExtension,
              ),
              effective_days_counter: {
                operational: -1,
                business: 0,
                weekend: 0,
              },
              cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                return 0;
              },
              cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                return 0;
              },
              cutoff_minute: (
                currentDate: DateTime,
                operationalDays: number,
              ) => {
                return 0;
              },
              service_code: null,
              default_rate: (
                currentDate: DateTime,
                businessDaysInTheFuture: number,
              ) => {
                return 0;
              },
              split: {
                morning: {
                  effective_days_counter: {
                    operational: -1,
                    business: 0,
                    weekend: 0,
                  },
                  cutoff_days: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    if (
                      currentDate.toFormat("yyyy-MM-dd") === "2025-07-07" &&
                      operationalDays <= 3
                    ) {
                      return 2;
                    }
                    if (
                      currentDate.weekdayLong == WeekDayLong.MONDAY &&
                      operationalDays <= 3
                    ) {
                      return 3;
                    }
                    return 1;
                  },
                  cutoff_hour: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    // Custom temporary configuration for christmas 2025
                    const jan2_2026 = DateTime.fromObject({
                      year: 2026,
                      month: 1,
                      day: 2,
                    });
                    if (currentDate < jan2_2026) return 12;
                    return 15;
                  },
                  cutoff_minute: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    return 0;
                  },
                  service_code: "PRIORITY",
                  service_code_suffix: null,
                  revised_rate: (
                    specialFlowerArrangementsInCart: boolean,
                    cartTotalIsSub100: boolean,
                    currentDate: DateTime,
                    effectiveDaysCounter: {
                      operational: number;
                      business: number;
                      weekend: number;
                    },
                  ) => {
                    if (currentDate.weekdayLong == WeekDayLong.SUNDAY) {
                      return null;
                    }
                    if (currentDate.weekdayLong == WeekDayLong.SATURDAY) {
                      return null;
                    }
                    if (specialFlowerArrangementsInCart) {
                      if (cartTotalIsSub100) return 69;
                      return 69;
                    }

                    if (cartTotalIsSub100) return 59;
                    return 59;
                  },
                },
                afternoon: {
                  effective_days_counter: {
                    operational: -1,
                    business: 0,
                    weekend: 0,
                  },
                  cutoff_days: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    if (
                      currentDate.toFormat("yyyy-MM-dd") === "2025-07-07" &&
                      operationalDays <= 3
                    ) {
                      return 2;
                    }
                    if (
                      currentDate.weekdayLong == WeekDayLong.MONDAY &&
                      operationalDays <= 3
                    ) {
                      return 3;
                    }
                    return 1;
                  },
                  cutoff_hour: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    // Custom temporary configuration for christmas 2025
                    const jan2_2026 = DateTime.fromObject({
                      year: 2026,
                      month: 1,
                      day: 2,
                    });
                    if (currentDate < jan2_2026) return 12;
                    return 15;
                  },
                  cutoff_minute: (
                    currentDate: DateTime,
                    operationalDays: number,
                  ) => {
                    return 0;
                  },
                  service_code: "STANDARD",
                  service_code_suffix: null,
                  revised_rate: (
                    specialFlowerArrangementsInCart: boolean,
                    cartTotalIsSub100: boolean,
                    currentDate: DateTime,
                    effectiveDaysCounter: {
                      operational: number;
                      business: number;
                      weekend: number;
                    },
                  ) => {
                    if (currentDate.weekdayLong == WeekDayLong.SUNDAY) {
                      return null;
                    }

                    if (specialFlowerArrangementsInCart) {
                      if (cartTotalIsSub100) {
                        if (currentDate.weekdayLong == WeekDayLong.SATURDAY) {
                          return 69;
                        }
                        switch (effectiveDaysCounter.business) {
                          case 0:
                            return 59;
                          case 1:
                            return 39;
                          case 2:
                            return 25;
                          default:
                            return 10;
                        }
                      }

                      if (currentDate.weekdayLong == WeekDayLong.SATURDAY) {
                        return 69;
                      }
                      switch (effectiveDaysCounter.business) {
                        case 0:
                          return 59;
                        case 1:
                          return 39;
                        case 2:
                          return 25;
                        default:
                          return 0;
                      }
                    }

                    if (cartTotalIsSub100) {
                      if (currentDate.weekdayLong == WeekDayLong.SATURDAY) {
                        return 59;
                      }
                      switch (effectiveDaysCounter.business) {
                        case 0:
                          return 49;
                        case 1:
                          return 29;
                        case 2:
                          return 20;
                        default:
                          return 10;
                      }
                    }

                    if (currentDate.weekdayLong == WeekDayLong.SATURDAY) {
                      return 59;
                    }
                    switch (effectiveDaysCounter.business) {
                      case 0:
                        return 49;
                      case 1:
                        return 29;
                      case 2:
                        return 20;
                      default:
                        return 0;
                    }
                  },
                },
              },
            },
          };
        }
        case CountryCode.Ca: {
          return {
            standard: {
              enabled: true,
              effective_days_counter: {
                operational: -1,
                business: 0,
                weekend: 0,
              },
              cutoff_days: (currentDate: DateTime, operationalDays: number) => {
                return 1;
              },
              cutoff_hour: (currentDate: DateTime, operationalDays: number) => {
                return 11;
              },
              cutoff_minute: (
                currentDate: DateTime,
                operationalDays: number,
              ) => {
                return 0;
              },
              service_code: "STANDARD",
              default_rate: (
                currentDate: DateTime,
                businessDaysInTheFuture: number,
              ) => {
                if (currentDate.weekdayLong == WeekDayLong.SUNDAY) return null;
                if (currentDate.weekdayLong == WeekDayLong.SATURDAY)
                  return null;

                return 69;
              },
              split: null,
            },
          };
        }
        default: {
          return null;
        }
      }
    })(destination.country),
  };
};

export const restOfTheWorldShippingRates = (country: CountryCode) => {
  switch (country) {
    case CountryCode.Mt:
      return {
        same_day: null,
        express: 50,
        delayed_express: null,
        standard: 40,
        saturday: null,
        air: null,
      };
    case CountryCode.Jp:
      return {
        same_day: null,
        express: null,
        delayed_express: 60,
        standard: null,
        saturday: null,
        air: null,
      };
    case CountryCode.Ae:
      return {
        same_day: null,
        express: null,
        delayed_express: 70,
        standard: null,
        saturday: null,
        air: null,
      };
    case CountryCode.Hu:
      return {
        same_day: 9800,
        express: 7000,
        delayed_express: null,
        standard: 5000,
        saturday: 9000,
        air: null,
      };
    case CountryCode.Gb:
      return {
        same_day: null,
        express: 35,
        delayed_express: null,
        standard: 10,
        saturday: 96,
        air: null,
      };
    case CountryCode.Hr:
    case CountryCode.Bg:
      return {
        same_day: null,
        express: 55,
        delayed_express: null,
        standard: 30,
        saturday: null,
        air: null,
      };
    case CountryCode.Ch:
    case CountryCode.Gr:
      return {
        same_day: null,
        express: 65,
        delayed_express: null,
        standard: 40,
        saturday: null,
        air: null,
      };
    case CountryCode.Dk:
    case CountryCode.Nl:
      return {
        same_day: null,
        express: 75,
        delayed_express: null,
        standard: 50,
        saturday: null,
        air: null,
      };
    case CountryCode.Mc:
    case CountryCode.Fi:
      return {
        same_day: null,
        express: null,
        delayed_express: 50,
        standard: null,
        saturday: null,
        air: null,
      };
    case CountryCode.Xk:
    case CountryCode.Ba:
      return {
        same_day: null,
        express: null,
        delayed_express: 70,
        standard: null,
        saturday: null,
        air: null,
      };
    case CountryCode.Tr:
    case CountryCode.By:
      return {
        same_day: null,
        express: null,
        delayed_express: null,
        standard: null,
        saturday: null,
        air: null,
      };
    case CountryCode.Cz:
    case CountryCode.Be:
    case CountryCode.Sk:
      return {
        same_day: null,
        express: 35,
        delayed_express: null,
        standard: 10,
        saturday: null,
        air: null,
      };
    case CountryCode.Ie:
    case CountryCode.Lu:
    case CountryCode.Pt:
      return {
        same_day: null,
        express: 45,
        delayed_express: null,
        standard: 20,
        saturday: null,
        air: null,
      };
    case CountryCode.Lt:
    case CountryCode.Se:
    case CountryCode.Pl:
      return {
        same_day: null,
        express: 50,
        delayed_express: null,
        standard: 25,
        saturday: null,
        air: null,
      };
    case CountryCode.Au:
    case CountryCode.Al:
    case CountryCode.Za:
      return {
        same_day: null,
        express: null,
        delayed_express: 75,
        standard: null,
        saturday: null,
        air: null,
      };
    case CountryCode.Il:
    case CountryCode.No:
    case CountryCode.Is:
    case CountryCode.Sg:
    case CountryCode.Ao:
    case CountryCode.Bh:
      return {
        same_day: null,
        express: null,
        delayed_express: 80,
        standard: null,
        saturday: null,
        air: null,
      };
    case CountryCode.At:
    case CountryCode.Fr:
    case CountryCode.De:
    case CountryCode.It:
    case CountryCode.Ro:
    case CountryCode.Es:
      return {
        same_day: null,
        express: 35,
        delayed_express: null,
        standard: 10,
        saturday: 115,
        air: null,
      };
    default:
      return {
        same_day: null,
        express: null,
        delayed_express: null,
        standard: 100,
        saturday: null,
        air: null,
      };
  }
};

export const restOfTheWorldRevisedShippingRates = (
  country: CountryCode,
  province: string | null,
) => {
  switch (country) {
    case CountryCode.Es: {
      switch (province) {
        case SpainProvinceCode.Tf:
        case SpainProvinceCode.Gc:
          return {
            same_day: null,
            express: null,
            delayed_express: null,
            standard: null,
            saturday: null,
            air: 70,
          };
        default:
          return null;
      }
    }

    default:
      return null;
  }
};

export const restOfTheWorldConfig = (
  origin: Address,
  destination: Address,
  holidays: HolidaysTypes.Holiday[],
  timezone: string,
  date: DateTime,
) => {
  return {
    holidays,
    timezone,
    date,
    business_days: {
      number_of_days: 0,
      consider_weekends: [WeekDayLong.SATURDAY, WeekDayLong.SUNDAY],
    },
    shipping_rates: restOfTheWorldShippingRates(destination.country),
    revised_shipping_rates: restOfTheWorldRevisedShippingRates(
      destination.country,
      destination.province,
    ),
    pickup: {
      row_standard: {
        enabled: pickupMethodEnabled(origin, destination),
        operational_days: -1,
        cutoff_days: (
          currentDate: DateTime,
          operationalDays: number,
        ): number => {
          if (
            currentDate.weekdayLong == WeekDayLong.MONDAY &&
            operationalDays <= 2
          )
            return 2;
          return 1;
        },
        cutoff_hour: (
          currentDate: DateTime,
          operationalDays: number,
        ): number => {
          return 14;
        },
        cutoff_minute: (
          currentDate: DateTime,
          operationalDays: number,
        ): number => {
          return 0;
        },
        service_code: ((code: CountryCode): string => {
          return "PICKUP";
        })(destination.country),
        service_code_suffix: ((code: CountryCode): string => {
          return "PUDD";
        })(destination.country),
        default_rate: (
          rate: ShippingMethodRate,
          businessDaysInTheFuture: number,
          currentDate: DateTime,
        ): number | null => {
          if (
            currentDate.weekdayLong === WeekDayLong.SATURDAY ||
            currentDate.weekdayLong === WeekDayLong.SUNDAY
          )
            return null;
          return 0;
        },
      },
    },
    delivery: {
      row_standard: {
        enabled: true,
        operational_days: -1,
        cutoff_days: (() => {
          if (sameDayDeliveryEnabledForHungary(origin, destination))
            return (currentDate: DateTime, operationalDays: number): number => {
              if (
                currentDate.weekdayLong == WeekDayLong.MONDAY &&
                operationalDays <= 2
              ) {
                if (operationalDays == 0) return 0;
                return 2;
              }
              if (
                currentDate.weekdayLong != WeekDayLong.SATURDAY &&
                currentDate.weekdayLong != WeekDayLong.SUNDAY &&
                operationalDays == 0
              )
                return 0;
              return 1;
            };

          return (currentDate: DateTime, operationalDays: number): number => {
            if (
              currentDate.weekdayLong == WeekDayLong.MONDAY &&
              operationalDays <= 2
            )
              return 2;
            return 1;
          };
        })(),
        cutoff_hour: (() => {
          if (sameDayDeliveryEnabledForHungary(origin, destination))
            return (currentDate: DateTime, operationalDays: number): number => {
              // Custom temporary configuration
              if (
                currentDate.toFormat("yyyy-MM-dd") === "2024-12-30" ||
                currentDate.toFormat("yyyy-MM-dd") === "2024-12-31" ||
                currentDate.toFormat("yyyy-MM-dd") === "2025-01-02" ||
                currentDate.toFormat("yyyy-MM-dd") === "2025-01-03"
              )
                return 13;

              // Default configuration
              if (operationalDays == 0) return 12;
              if (
                operationalDays == 1 &&
                (currentDate.hour > 15 ||
                  (currentDate.hour == 15 && currentDate.minute > 0))
              )
                return 23;
              return 15;
            };

          return (currentDate: DateTime, operationalDays: number): number => {
            // Custom temporary configuration
            if (
              currentDate.toFormat("yyyy-MM-dd") === "2024-12-30" ||
              currentDate.toFormat("yyyy-MM-dd") === "2024-12-31" ||
              currentDate.toFormat("yyyy-MM-dd") === "2025-01-02" ||
              currentDate.toFormat("yyyy-MM-dd") === "2025-01-03"
            )
              return 13;

            // Default configuration
            return 15;
          };
        })(),
        cutoff_minute: (() => {
          if (sameDayDeliveryEnabledForHungary(origin, destination))
            return (currentDate: DateTime, operationalDays: number): number => {
              return 0;
            };

          return (currentDate: DateTime, operationalDays: number): number => {
            return 0;
          };
        })(),
        service_code: ((code: CountryCode): string => {
          switch (code) {
            case CountryCode.Hu:
              return "STDCOURIER";
            case CountryCode.Gb:
              return "GBSTANDARD";
            default:
              return "ROWSTANDARD";
          }
        })(destination.country),
        default_rate: (
          rate: ShippingMethodRate,
          businessDaysInTheFuture: number,
          currentDate: DateTime,
        ): {
          method:
          | "same_day"
          | "next_day"
          | "express"
          | "express_air"
          | "standard"
          | "saturday"
          | "air_only";
          rate: number;
        } | null => {
          // Custom temporary configuration, Disabling days.
          if (
            ["2025-05-05", "2025-05-06"].includes(
              currentDate.toFormat("yyyy-MM-dd"),
            )
          )
            return null;

          // Default configuration
          if (currentDate.weekdayLong === WeekDayLong.SUNDAY) return null;
          if (currentDate.weekdayLong === WeekDayLong.SATURDAY) {
            if (rate.saturday != null)
              return { method: "saturday", rate: rate.saturday };
            return null;
          }

          if (rate.delayed_express) {
            if (businessDaysInTheFuture > 1)
              return { method: "express_air", rate: rate.delayed_express };
            return null;
          }

          if (rate.air != null) return { method: "air_only", rate: rate.air };

          switch (businessDaysInTheFuture) {
            case 0: {
              if (rate.same_day === null) return null;
              return { method: "same_day", rate: rate.same_day };
            }
            case 1: {
              if (
                rate.same_day &&
                sameDayDeliveryEnabledForHungary(origin, destination) &&
                (currentDate.hour > 15 ||
                  (currentDate.hour == 15 && currentDate.minute > 0))
              )
                return { method: "next_day", rate: rate.same_day };

              if (rate.express === null) return null;
              return {
                method:
                  destination.country == CountryCode.Hu
                    ? "express"
                    : "express_air",
                rate: rate.express,
              };
            }
            case 2:
            case 3: {
              if (rate.express === null) return null;
              return {
                method:
                  destination.country == CountryCode.Hu
                    ? "express"
                    : "express_air",
                rate: rate.express,
              };
            }
            default: {
              if (rate.standard === null) return null;
              return { method: "standard", rate: rate.standard };
            }
          }
        },
      },
    },
  };
};

export const getRestOfTheWorldFinalTotalShippingRate = (
  base_rate: number,
  inputRate: InputRate,
  isExtension: boolean,
) => {
  const regex_tests = {
    include: new RegExp("(?<!\\w)(box|long stem)(?!\\w)", "i"),
    exclude: new RegExp("(?<!\\w)acrylic single box(?!\\w)", "i"),
  };

  const total_items = isExtension
    ? inputRate.lines.reduce((acc, line) => {
      if (
        regex_tests.include.test(line.merchandise.title) &&
        !regex_tests.exclude.test(line.merchandise.title)
      )
        return acc + line.quantity;
      return acc;
    }, 0)
    : inputRate.items.reduce((acc, item) => {
      if (
        regex_tests.include.test(item.name) &&
        !regex_tests.exclude.test(item.name)
      )
        return acc + item.quantity;
      return acc;
    }, 0);

  if (total_items <= 1) return base_rate;

  const additional_rate = base_rate * 0.3;
  const additional_items = total_items - 1;
  return base_rate + additional_rate * additional_items;
};

export const blockedOccasions = [
  {
    name: "New Year's Day",
    type: "public",
    rule: "01-01 and if sunday then next monday if saturday then previous friday",
    supported_countries: [CountryCode.Us, CountryCode.Hu],
  },
  {
    name: "Memorial Day",
    type: "public",
    rule: "monday before 06-01",
    supported_countries: [CountryCode.Us],
  },
  {
    name: "Independence Day",
    type: "public",
    rule: "07-04 and if sunday then next monday if saturday then previous friday",
    supported_countries: [CountryCode.Us],
  },
  {
    name: "Labour Day",
    type: "public",
    rule: "1st monday in September",
    supported_countries: [CountryCode.Us, CountryCode.Hu],
  },
  {
    name: "Thanksgiving Day",
    type: "public",
    rule: "4th thursday in November",
    supported_countries: [CountryCode.Us],
  },
  {
    name: "Christmas Day",
    type: "public",
    rule: "12-25 and if sunday then next monday if saturday then previous friday",
    supported_countries: [CountryCode.Us, CountryCode.Hu],
  },
  {
    name: "National Day",
    type: "public",
    rule: "03-15",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Good Friday",
    type: "public",
    rule: "easter -2",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Easter Sunday",
    type: "public",
    rule: "easter",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Easter Monday",
    type: "public",
    rule: "easter 1",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Pentecost",
    type: "public",
    rule: "easter 49",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Whit Monday",
    type: "public",
    rule: "easter 50",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Saint Stephen's Day",
    type: "public",
    rule: "08-20",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "National Day",
    type: "public",
    rule: "10-23",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "All Saints' Day",
    type: "public",
    rule: "11-01",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Boxing Day",
    type: "public",
    rule: "12-26",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Valentine's Day",
    type: "observance",
    rule: "02-14",
    supported_countries: [CountryCode.Us, CountryCode.Hu],
  },
  {
    name: "Mother's Day",
    type: "observance",
    rule: "2nd sunday in May",
    supported_countries: [CountryCode.Us],
  },
  // Custom holidays
  {
    name: "Closed for End of the Year (2024-12-24)",
    type: "public",
    rule: "12-24",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Closed for End of the Year (2024-12-25)",
    type: "public",
    rule: "12-25",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Closed for End of the Year (2024-12-26)",
    type: "public",
    rule: "12-26",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Closed for End of the Year (2024-12-27)",
    type: "public",
    rule: "12-27",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Closed for End of the Year (2024-12-28)",
    type: "public",
    rule: "12-28",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Closed for End of the Year (2024-12-29)",
    type: "public",
    rule: "12-29",
    supported_countries: [CountryCode.Hu],
  },
  {
    name: "Closed (2025-07-05)",
    type: "public",
    rule: "07-05",
    supported_countries: [CountryCode.Us],
  },
];

export const getCustomHolidays = (
  country: CountryCode,
): HolidaysTypes.Holiday[] => {
  // ? Once added here enable in the blocked occasions.
  switch (country) {
    case CountryCode.Us:
      return [
        {
          date: "2025-05-10 00:00:00",
          start: new Date("2025-05-10T07:00:00.000Z"),
          end: new Date("2025-05-11T07:00:00.000Z"),
          name: "Mother's Day",
          type: "observance",
          rule: "2nd sunday in May",
        },
        {
          date: "2025-07-05 00:00:00",
          start: new Date("2025-07-05T00:00:00.000Z"),
          end: new Date("2025-07-05T23:00:00.000Z"),
          name: "Closed (2025-07-05)",
          type: "public",
          rule: "07-05",
        },
      ];
    case CountryCode.Hu:
      return [
        // ? For some reason the library is not returning the Valentine's Day for Hungary.
        {
          date: "2025-02-14 00:00:00",
          start: new Date("2025-02-14T08:00:00.000Z"),
          end: new Date("2025-02-15T08:00:00.000Z"),
          name: "Valentine's Day",
          type: "observance",
          rule: "02-14",
        },
        // ? Maybe get used next year.
        // {
        //   date: "2024-12-24 00:00:00",
        //   start: new Date("2024-12-24T00:00:00.000Z"),
        //   end: new Date("2024-12-24T23:00:00.000Z"),
        //   name: "Closed for End of the Year (2024-12-24)",
        //   type: "public",
        //   rule: "12-24"
        // },
        // {
        //   date: "2024-12-25 00:00:00",
        //   start: new Date("2024-12-25T00:00:00.000Z"),
        //   end: new Date("2024-12-25T23:00:00.000Z"),
        //   name: "Closed for End of the Year (2024-12-25)",
        //   type: "public",
        //   rule: "12-25"
        // },
        // {
        //   date: "2024-12-26 00:00:00",
        //   start: new Date("2024-12-26T00:00:00.000Z"),
        //   end: new Date("2024-12-26T23:00:00.000Z"),
        //   name: "Closed for End of the Year (2024-12-26)",
        //   type: "public",
        //   rule: "12-26"
        // },
        // {
        //   date: "2024-12-27 00:00:00",
        //   start: new Date("2024-12-27T00:00:00.000Z"),
        //   end: new Date("2024-12-27T23:00:00.000Z"),
        //   name: "Closed for End of the Year (2024-12-27)",
        //   type: "public",
        //   rule: "12-27"
        // },
        // {
        //   date: "2024-12-28 00:00:00",
        //   start: new Date("2024-12-28T00:00:00.000Z"),
        //   end: new Date("2024-12-28T23:00:00.000Z"),
        //   name: "Closed for End of the Year (2024-12-28)",
        //   type: "public",
        //   rule: "12-28"
        // },
        // {
        //   date: "2024-12-29 00:00:00",
        //   start: new Date("2024-12-29T00:00:00.000Z"),
        //   end: new Date("2024-12-29T23:00:00.000Z"),
        //   name: "Closed for End of the Year (2024-12-29)",
        //   type: "public",
        //   rule: "12-29"
        // }
      ];
    default:
      return [];
  }
};

export const getSpecialOccasions = (): Array<{
  name: string;
  effective_days_counter: {
    operational: number;
    business: number;
    weekend: number;
  };
  supported_countries: Array<{
    country: CountryCode;
    name: string;
    pick_up_enabled: boolean;
    config: (
      currentDate: DateTime,
      origin: Address,
      destination: Address,
    ) => {
      enabled: boolean;
      service_code: string;
      hardRate: number;
      cutoff: {
        cutoffDays: number;
        cutoffHour: number;
        cutoffMinute: number;
      };
      i18n: {
        service_name: string;
        description: string;
        pickup?: {
          service_name: string;
          description: string;
        };
      };
    };
  }>;
}> => {
  return [
    {
      name: "Valentine's Day",
      effective_days_counter: {
        operational: -1,
        business: 0,
        weekend: 0,
      },
      supported_countries: [
        {
          country: CountryCode.Us,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            if (localDeliveryEnabledForTheUS(origin, destination))
              return {
                enabled: true,
                service_code: "HANDVALENTINE",
                hardRate: 69,
                cutoff: {
                  cutoffDays: 0,
                  cutoffHour: 10,
                  cutoffMinute: 0,
                },
                i18n: {
                  service_name: "rates.local.valentine.service_name",
                  description: "rates.local.valentine.description",
                  pickup: {
                    service_name: "rates.pickup.valentine.service_name",
                    description: "rates.pickup.valentine.description",
                  },
                },
              };

            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 69,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 12,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
        {
          country: CountryCode.Hu,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            if (
              destination.postal_code?.startsWith("1") ||
              destination.postal_code?.startsWith("2")
            )
              return {
                enabled: true,
                service_code: "VALENTINE",
                hardRate: 9990,
                cutoff: {
                  cutoffDays:
                    currentDate.toFormat("yyyy-MM-dd") === "2025-02-14" ? 0 : 1,
                  cutoffHour:
                    currentDate.toFormat("yyyy-MM-dd") === "2025-02-14"
                      ? 12
                      : 15,
                  cutoffMinute: 0,
                },
                i18n: {
                  service_name: "rates.valentine.service_name",
                  description: "rates.valentine.description",
                },
              };

            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 9990,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
        {
          country: CountryCode.It,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 35,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
        {
          country: CountryCode.It,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 35,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
        {
          country: CountryCode.De,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 35,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
        {
          country: CountryCode.Fr,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 35,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
        {
          country: CountryCode.At,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 35,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
        {
          country: CountryCode.Cz,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 35,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
        {
          country: CountryCode.Sk,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 35,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
        {
          country: CountryCode.Nl,
          name: "Valentine's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            return {
              enabled: true,
              service_code: "VALENTINE",
              hardRate: 75,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.valentine.service_name",
                description: "rates.valentine.description",
              },
            };
          },
        },
      ],
    },
    {
      name: "Mother's Day",
      effective_days_counter: {
        operational: -1,
        business: 0,
        weekend: 0,
      },
      supported_countries: [
        {
          country: CountryCode.Us,
          name: "Mother's Day",
          pick_up_enabled: true,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            if (localDeliveryEnabledForTheUS(origin, destination))
              return {
                enabled: true,
                service_code: "HANDMOTHERSDAY",
                hardRate: 29,
                cutoff: {
                  cutoffDays: 0,
                  cutoffHour: 10,
                  cutoffMinute: 0,
                },
                i18n: {
                  service_name: "rates.local.mothersday.service_name",
                  description: "rates.local.mothersday.description",
                  pickup: {
                    service_name: "rates.pickup.mothersday.service_name",
                    description: "rates.pickup.mothersday.description",
                  },
                },
              };

            return {
              enabled: false,
              service_code: "MOTHERSDAY",
              hardRate: 0,
              cutoff: {
                cutoffDays:
                  currentDate.weekdayLong == WeekDayLong.SATURDAY ? 1 : 2,
                cutoffHour: 15,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.mothersday.service_name",
                description: "rates.mothersday.description",
                pickup: {
                  service_name: "rates.pickup.mothersday.service_name",
                  description: "rates.pickup.mothersday.description",
                },
              },
            };
          },
        },
        {
          country: CountryCode.Hu,
          name: "Mother's Day",
          pick_up_enabled: false,
          config: (
            currentDate: DateTime,
            origin: Address,
            destination: Address,
          ) => {
            return {
              enabled: true,
              service_code: "MOTHERSDAY",
              hardRate: 0,
              cutoff: {
                cutoffDays: 1,
                cutoffHour: 12,
                cutoffMinute: 0,
              },
              i18n: {
                service_name: "rates.mothersday.service_name",
                description: "rates.mothersday.description",
              },
            };
          },
        },
      ],
    },
  ];
};

export const holidaysTypes: HolidaysTypes.HolidayType[] = [
  "bank",
  "public",
  "observance",
  "school",
  "optional",
];

export const specialTags = [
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

// ! For admin only extension to be able to time travel
export const admins = {
  BRAHIM: {
    email: "brahim.benzarti@byborgenterprises.com",
    challenge_tag: "timeTravelChallenge",
  },
  ISTVAN: {
    email: "istvan.hanacsek@byborgenterprises.com",
    challenge_tag: "timeTravelChallenge",
  },
  DONIZ: {
    email: "doniz.pauillac@themillionroses.com",
    challenge_tag: "timeTravelChallenge",
  },
  MATYAS: {
    email: "matyas.maraczi@themillionroses.com",
    challenge_tag: "timeTravelChallenge",
  },
  KRISTOF: {
    email: "kristof.arvai@byborgenterprises.com",
    challenge_tag: "timeTravelChallenge",
  },
  YASSINE: {
    email: "yassine.boulila@byborgenterprises.com",
    challenge_tag: "timeTravelChallenge",
  },
};
export function simpleHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = (hash * 31 + char) & 0xffffffff;
  }
  return Math.abs(hash).toString(16);
}
export function getTimeFromUniqueString(
  uniqueString: string,
  email: string,
  challenge: string,
): Date {
  const parts = uniqueString.split("|");
  if (parts.length !== 2) throw new Error("Invalid unique string format.");

  const [timestampBase36, hash] = parts;
  const timestamp = parseInt(timestampBase36, 36);

  const combinedString = `${timestampBase36}|${email}|${challenge}`;
  const expectedHash = simpleHash(combinedString);

  if (expectedHash === hash) {
    return new Date(timestamp);
  } else {
    throw new Error("Invalid email or challenge.");
  }
}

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

      const {
        isExtension,
        rate: inputRate,
        attributes,
      }: CarrierServiceV3Input = await request.json();

      // ? Normalizing both request sources
      const origin = isExtension
        ? [CountryCode.Us, CountryCode.Ca].includes(
          inputRate.shippingAddress.countryCode,
        )
          ? origins[CountryCode.Us]
          : origins[CountryCode.Hu]
        : (inputRate.origin as Address);
      const destination = isExtension
        ? {
          country: inputRate.shippingAddress.countryCode,
          postal_code: inputRate.shippingAddress.zip,
          province: inputRate.shippingAddress.provinceCode ?? null,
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
          company_name: inputRate.shippingAddress.company ?? null,
        }
        : (inputRate.destination as Address);

      if (destination.country === CountryCode.Us && destination.postal_code) {
        const zipCode = ZipCodes.lookup(destination.postal_code);
        if (zipCode) {
          destination.latitude = zipCode.latitude;
          destination.longitude = zipCode.longitude;
        }
      }

      let serverDate = DateTime.now();
      let serverShippingDaysToForcast = 30;

      if (
        destination.company_name &&
        destination.company_name.split("#").length == 2
      ) {
        const [potentialEmail, challenge] = destination.company_name.split("#");
        if (
          potentialEmail &&
          challenge &&
          challenge.length > 0 &&
          potentialEmail.length > 0 &&
          potentialEmail.includes("@") &&
          challenge.includes("|")
        ) {
          const admin = Object.values(admins).find(
            (admin) => admin.email === potentialEmail,
          );
          if (admin) {
            try {
              const extractedDate = getTimeFromUniqueString(
                challenge,
                potentialEmail,
                admin.challenge_tag,
              );
              console.log("Admin detected, Extracted Date:", extractedDate);
              const timeTravelDate = DateTime.fromJSDate(extractedDate);
              if (timeTravelDate.isValid) {
                serverDate = timeTravelDate;
                serverShippingDaysToForcast = Number(
                  (
                    serverShippingDaysToForcast -
                    serverDate.diff(DateTime.now(), "days").days
                  ).toFixed(0),
                );
              }
            } catch (error) { }
          }
        }
      }

      const date = serverDate;
      const sourceHolidays = new Holidays();
      const destinationHolidays = new Holidays();
      const shippingDaysToForcast = serverShippingDaysToForcast;
      const i18next = new RemixI18Next({
        detection: {
          supportedLanguages: [
            "en",
            "hu",
            "de",
            "fr",
            "es",
            "it",
            "cs",
            "ro",
            "sk",
          ],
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
          },
        },
        plugins: [Backend],
      });

      const t = await i18next.getFixedT(inputRate.locale);

      let originTimezone: CountriesTimezones.Timezone | undefined = undefined;
      if (origin.latitude && origin.longitude) {
        const timezone = tz_lookup(origin.latitude, origin.longitude);
        if (timezone) originTimezone = CountriesTimezones.getTimezone(timezone);
      }

      let destinationTimezone: CountriesTimezones.Timezone | undefined =
        undefined;
      if (destination.latitude && destination.longitude) {
        const timezone = tz_lookup(destination.latitude, destination.longitude);
        if (timezone)
          destinationTimezone = CountriesTimezones.getTimezone(timezone);
      }

      sourceHolidays.init(origin.country, {
        timezone: originTimezone ? originTimezone.name : "America/Los_Angeles",
        languages: ["en"],
        types: holidaysTypes,
      });

      const noCalculatedRates: CarrierServiceOutput = {
        rates: [],
      };

      const calculatedRates: CarrierServiceOutput = {
        rates: [
          {
            service_name: t("rates.unavailable.service_name"),
            description: t("rates.unavailable.description"),
            service_code: "0_NOTAVAILABLE",
            currency: getCountryCurrancy(destination.country),
            total_price: String(0),
            phone_required: true,
          },
        ],
      };

      const itemsTotalPrice = isExtension
        ? inputRate.lines.reduce(
          (total, item) => total + item.cost.totalAmount.amount,
          0,
        )
        : inputRate.items.reduce(
          (total, item) => total + item.price * item.quantity,
          0,
        );

      const specialOccasions = getSpecialOccasions();

      switch (destination.country) {
        case CountryCode.Us:
        case CountryCode.Ca: {
          const fallbackTimezone = "America/Los_Angeles";
          // ? Disabling the localisation based on management request.
          // const timezone= destinationTimezone ? destinationTimezone.name : fallbackTimezone;
          const timezone = fallbackTimezone;
          const adaptedDate = date.setZone(timezone);
          console.log("Adapted date", adaptedDate);

          destinationHolidays.init(destination.country, {
            types: holidaysTypes,
            languages: ["en"],
            timezone,
          });

          const holidays = destinationHolidays.getHolidays(
            adaptedDate.toJSDate(),
          );
          if (adaptedDate.month === 12)
            holidays.push(
              ...destinationHolidays.getHolidays(
                adaptedDate.plus({ years: 1 }).toJSDate(),
              ),
            );
          holidays.push(...getCustomHolidays(origin.country));
          if (destination.country != origin.country)
            holidays.push(
              ...sourceHolidays.getHolidays(adaptedDate.toJSDate()),
            );

          const cartTotalIsSub100 = itemsTotalPrice / 100 < 100;
          const specialFlowerArrangementsInCart = isExtension
            ? inputRate.lines.some((line) =>
              containsAllFromAnyCollection(
                line.merchandise.title,
                specialFlowerArrangmentsCollection,
              ),
            )
            : inputRate.items.some((item) =>
              containsAllFromAnyCollection(
                item.name,
                specialFlowerArrangmentsCollection,
              ),
            );

          const config = usAndCaConfig(
            origin,
            destination,
            holidays,
            timezone,
            adaptedDate,
            inputRate,
            isExtension,
          );

          const pickUpConfig = config.pickup;
          if (
            pickUpConfig &&
            Object.values(pickUpConfig).some(
              (pickUpMethod) => pickUpMethod.enabled,
            )
          ) {
            const formattedPickUpAddress = `${destination.address1}, ${destination.city}, ${destination.province ? destination.province + " " + destination.postal_code : destination.postal_code}`;
            // Loop through the next 30 days to generate the pickup rates
            for (
              let dayInTheFuture = 0;
              dayInTheFuture < shippingDaysToForcast;
              dayInTheFuture++
            ) {
              // Format the DateTime to 'yyyy-MM-dd'
              const formattedDate = config.date.toFormat("yyyy-MM-dd");
              const minDeliveryDate = config.date
                .set({ hour: 0, minute: 0, second: 0 })
                .toJSDate();
              const maxDeliveryDate = config.date
                .set({ hour: 23, minute: 59, second: 59 })
                .toJSDate();

              // Check if current date in config is a holiday
              const normalizedConfigDate = config.date.toFormat("yyyy-MM-dd");
              const holiday = config.holidays.find(
                (holiday) =>
                  holiday.date.split(" ").at(0) === normalizedConfigDate,
              );
              if (holiday) {
                const validHoliday = blockedOccasions.find(
                  (blockedOccasion) =>
                    blockedOccasion.name === holiday.name &&
                    blockedOccasion.supported_countries.includes(
                      origin.country,
                    ),
                );
                if (validHoliday) {
                  const validHolidaySpecialOccasion = specialOccasions.find(
                    (specialOccasion) => specialOccasion.name === holiday.name,
                  );
                  if (validHolidaySpecialOccasion) {
                    const supportedCountryEntry =
                      validHolidaySpecialOccasion.supported_countries.find(
                        (supportedCountry) =>
                          supportedCountry.country === destination.country,
                      );
                    if (
                      !supportedCountryEntry ||
                      !supportedCountryEntry.pick_up_enabled
                    ) {
                      console.log(
                        "Current date is a holiday and it's in the blocked list or not enabled for pickup, skipping",
                      );
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    }

                    validHolidaySpecialOccasion.effective_days_counter
                      .operational++;
                    const supportedCountryEntryConfig =
                      supportedCountryEntry.config(
                        config.date,
                        origin,
                        destination,
                      );
                    const { cutoffDays, cutoffHour, cutoffMinute } =
                      supportedCountryEntryConfig.cutoff;
                    if (
                      cutoffDays > dayInTheFuture ||
                      (dayInTheFuture == cutoffDays &&
                        config.date.hour > cutoffHour) ||
                      (dayInTheFuture == cutoffDays &&
                        config.date.hour == cutoffHour &&
                        config.date.minute > cutoffMinute)
                    ) {
                      console.log(
                        "Current date is a holiday and it's in the blocked list, but it's a special occasion. It didn't pass the cutoff time, skipping",
                      );
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    }

                    console.log(
                      "Current date is a holiday and it's in the blocked list, but it's a special occasion. It didn't pass the cutoff time, generating the special rate.",
                    );

                    if (supportedCountryEntryConfig.hardRate !== null) {
                      const rate: OutputRate = {
                        service_name: t(
                          supportedCountryEntryConfig.i18n.pickup
                            ?.service_name ??
                          supportedCountryEntryConfig.i18n.service_name,
                          {
                            replace: {
                              date: formattedDate,
                              address: formattedPickUpAddress,
                            },
                          },
                        ),
                        description: t(
                          supportedCountryEntryConfig.i18n.pickup
                            ?.description ??
                          supportedCountryEntryConfig.i18n.description,
                        ),
                        service_code: `${calculatedRates.rates.length}_${supportedCountryEntryConfig.service_code}_${formattedDate}`,
                        currency: getCountryCurrancy(destination.country),
                        total_price: String(0),
                        min_delivery_date: minDeliveryDate,
                        max_delivery_date: maxDeliveryDate,
                      };

                      calculatedRates.rates.push(rate);
                    }
                  }

                  console.log(
                    "Current date is a holiday and it's in the blocked list, skipping",
                  );
                  config.date = config.date.plus({ days: 1 });
                  continue;
                }
              }

              for (const pickUpMethod in pickUpConfig) {
                const pickUpMethodDelivery =
                  pickUpConfig[pickUpMethod as keyof typeof pickUpConfig];
                if (pickUpMethodDelivery.enabled) {
                  const baseRate = pickUpMethodDelivery.default_rate(
                    config.date,
                    pickUpMethodDelivery.effective_days_counter.operational,
                  );
                  if (baseRate == null) continue;

                  if (pickUpMethodDelivery.split) {
                    // Logic for split rates
                  } else {
                    pickUpMethodDelivery.effective_days_counter.operational++;

                    const cutoffDays = pickUpMethodDelivery.cutoff_days(
                      config.date,
                      pickUpMethodDelivery.effective_days_counter.operational,
                    );
                    const cutoffHour = pickUpMethodDelivery.cutoff_hour(
                      config.date,
                      pickUpMethodDelivery.effective_days_counter.operational,
                    );
                    const cutoffMinute = pickUpMethodDelivery.cutoff_minute(
                      config.date,
                      pickUpMethodDelivery.effective_days_counter.operational,
                    );
                    if (
                      cutoffDays >
                      pickUpMethodDelivery.effective_days_counter
                        .operational ||
                      (pickUpMethodDelivery.effective_days_counter
                        .operational == cutoffDays &&
                        config.date.hour > cutoffHour) ||
                      (pickUpMethodDelivery.effective_days_counter
                        .operational == cutoffDays &&
                        config.date.hour == cutoffHour &&
                        config.date.minute > cutoffMinute)
                    )
                      continue;

                    const rate: OutputRate = {
                      service_name: t(
                        `rates.pickup.${pickUpMethod}.service_name`,
                        {
                          replace: {
                            date: formattedDate,
                            address: formattedPickUpAddress,
                          },
                        },
                      ),
                      description: t(
                        `rates.pickup.${pickUpMethod}.description`,
                      ),
                      service_code: `${calculatedRates.rates.length}_${pickUpMethodDelivery.service_code}_${formattedDate}${pickUpMethodDelivery.service_code_suffix ? `_${pickUpMethodDelivery.service_code_suffix}_${formattedDate}` : ""}`,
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
            if (destination.country == CountryCode.Us) {
              const laEnabled = localDeliveryEnabledForTheUS(
                origin,
                destination,
              );
              calculatedRates.rates.push({
                service_name: t(
                  `rates.free.${laEnabled ? "local" : "standard"}.service_name`,
                ),
                description: t(
                  `rates.free.${laEnabled ? "local" : "standard"}.description`,
                ),
                service_code: "1_FREE",
                currency: getCountryCurrancy(destination.country),
                total_price: String(0),
              });
            }

            // Loop through the next 30 days to calculate the delivery rates
            for (
              let dayInTheFuture = 0;
              dayInTheFuture < shippingDaysToForcast;
              dayInTheFuture++
            ) {
              const formattedDate = config.date.toFormat("yyyy-MM-dd");
              const minDeliveryDate = config.date
                .set({ hour: 0, minute: 0, second: 0 })
                .toJSDate();
              const maxDeliveryDate = config.date
                .set({ hour: 23, minute: 59, second: 59 })
                .toJSDate();

              // Check if current date in config is a holiday
              const normalizedConfigDate = config.date.toFormat("yyyy-MM-dd");
              const holiday = config.holidays.find(
                (holiday) =>
                  holiday.date.split(" ").at(0) === normalizedConfigDate,
              );
              if (holiday) {
                const validHoliday = blockedOccasions.find(
                  (blockedOccasion) =>
                    blockedOccasion.name === holiday.name &&
                    blockedOccasion.supported_countries.includes(
                      origin.country,
                    ),
                );
                if (validHoliday) {
                  const validHolidaySpecialOccasion = specialOccasions.find(
                    (specialOccasion) => specialOccasion.name === holiday.name,
                  );
                  if (validHolidaySpecialOccasion) {
                    const supportedCountryEntry =
                      validHolidaySpecialOccasion.supported_countries.find(
                        (supportedCountry) =>
                          supportedCountry.country === destination.country,
                      );
                    if (!supportedCountryEntry) {
                      console.log(
                        `The date ${holiday.date} is a holiday of ${holiday.name} and is in the blocked list, Skipping day.`,
                      );
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    }

                    validHolidaySpecialOccasion.effective_days_counter
                      .operational++;
                    const supportedCountryEntryConfig =
                      supportedCountryEntry.config(
                        config.date,
                        origin,
                        destination,
                      );
                    const { cutoffDays, cutoffHour, cutoffMinute } =
                      supportedCountryEntryConfig.cutoff;
                    if (supportedCountryEntryConfig.enabled) {
                      if (
                        cutoffDays > dayInTheFuture ||
                        (dayInTheFuture == cutoffDays &&
                          config.date.hour > cutoffHour) ||
                        (dayInTheFuture == cutoffDays &&
                          config.date.hour == cutoffHour &&
                          config.date.minute > cutoffMinute)
                      ) {
                        console.log(
                          "Current date is a holiday and it's in the blocked list, but it's a special occasion. It didn't pass the cutoff time, skipping",
                        );
                        config.date = config.date.plus({ days: 1 });
                        continue;
                      }

                      console.log(
                        "Current date is a holiday and it's in the blocked list, but it's a special occasion. It didn't pass the cutoff time, generating the special rate.",
                      );

                      if (supportedCountryEntryConfig.hardRate !== null) {
                        const rate: OutputRate = {
                          service_name: t(
                            supportedCountryEntryConfig.i18n.service_name,
                            { replace: { date: formattedDate } },
                          ),
                          description: t(
                            supportedCountryEntryConfig.i18n.description,
                          ),
                          service_code: `${calculatedRates.rates.length}_${supportedCountryEntryConfig.service_code}_${formattedDate}`,
                          currency: getCountryCurrancy(destination.country),
                          total_price: String(
                            supportedCountryEntryConfig.hardRate * 100,
                          ),
                          min_delivery_date: minDeliveryDate,
                          max_delivery_date: maxDeliveryDate,
                        };

                        calculatedRates.rates.push(rate);
                      }

                      console.log(
                        `The date ${holiday.date} is a holiday of ${holiday.name} and is in the blocked list, Skipping day.`,
                      );
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    } else {
                      console.log(
                        `The date ${holiday.date} is a holiday of ${holiday.name} and is in the blocked list, Skipping day.`,
                      );
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    }
                  } else {
                    console.log(
                      `The date ${holiday.date} is a holiday of ${holiday.name} and is in the blocked list, Skipping day.`,
                    );
                    config.date = config.date.plus({ days: 1 });
                    continue;
                  }
                } else {
                  console.log(
                    `The date ${holiday.date} is a holiday of ${holiday.name} but not in the blocked list, ignoring it.`,
                  );
                }
              }

              const deliveryConfig = config.delivery;
              for (const shippingMethod in deliveryConfig) {
                const shippingMethodDelivery =
                  deliveryConfig[shippingMethod as keyof typeof deliveryConfig];
                if (shippingMethodDelivery?.enabled) {
                  const baseRate = shippingMethodDelivery.default_rate(
                    config.date,
                    config.business_days.number_of_days,
                  );
                  if (baseRate == null) continue;

                  if (shippingMethodDelivery.split) {
                    for (const split in shippingMethodDelivery.split) {
                      const splitDelivery =
                        shippingMethodDelivery.split[
                        split as keyof typeof shippingMethodDelivery.split
                        ];
                      // Since passed the rate is not null, we can assure today is operational day
                      splitDelivery.effective_days_counter.operational++;

                      const cutoffDays = splitDelivery.cutoff_days(
                        config.date,
                        splitDelivery.effective_days_counter.operational,
                      );
                      const cutoffHour = splitDelivery.cutoff_hour(
                        config.date,
                        splitDelivery.effective_days_counter.operational,
                      );
                      const cutoffMinute = splitDelivery.cutoff_minute(
                        config.date,
                        splitDelivery.effective_days_counter.operational,
                      );
                      if (
                        cutoffDays >
                        splitDelivery.effective_days_counter.operational ||
                        (splitDelivery.effective_days_counter.operational ==
                          cutoffDays &&
                          config.date.hour > cutoffHour) ||
                        (splitDelivery.effective_days_counter.operational ==
                          cutoffDays &&
                          config.date.hour == cutoffHour &&
                          config.date.minute > cutoffMinute)
                      )
                        continue;

                      const baseRateUdjustment = splitDelivery.revised_rate(
                        specialFlowerArrangementsInCart,
                        cartTotalIsSub100,
                        config.date,
                        splitDelivery.effective_days_counter,
                      );
                      if (baseRateUdjustment == null) continue;

                      const finalRate = (baseRate + baseRateUdjustment) * 100;
                      let translation_prefix = "";
                      if (
                        config.date.weekdayLong == WeekDayLong.SUNDAY ||
                        config.date.weekdayLong == WeekDayLong.SATURDAY
                      ) {
                        translation_prefix = `rates.${shippingMethod}.${split}.weekend`;
                        splitDelivery.effective_days_counter.weekend++;
                      } else {
                        translation_prefix = `rates.${shippingMethod}.${split}`;
                        splitDelivery.effective_days_counter.business++;
                      }

                      const rate: OutputRate = {
                        service_name: t(`${translation_prefix}.service_name`, {
                          replace: { date: formattedDate },
                        }),
                        description: t(`${translation_prefix}.description`),
                        service_code: `${calculatedRates.rates.length}_${splitDelivery.service_code}_${formattedDate}${splitDelivery.service_code_suffix ? `_${splitDelivery.service_code_suffix}_${formattedDate}` : ""}`,
                        currency: getCountryCurrancy(destination.country),
                        total_price: String(finalRate),
                        min_delivery_date: minDeliveryDate,
                        max_delivery_date: maxDeliveryDate,
                      };

                      calculatedRates.rates.push(rate);
                    }
                  } else {
                    shippingMethodDelivery.effective_days_counter.operational++;

                    const cutoffDays = shippingMethodDelivery.cutoff_days(
                      config.date,
                      shippingMethodDelivery.effective_days_counter.operational,
                    );
                    const cutoffHour = shippingMethodDelivery.cutoff_hour(
                      config.date,
                      shippingMethodDelivery.effective_days_counter.operational,
                    );
                    const cutoffMinute = shippingMethodDelivery.cutoff_minute(
                      config.date,
                      shippingMethodDelivery.effective_days_counter.operational,
                    );
                    if (
                      cutoffDays >
                      shippingMethodDelivery.effective_days_counter
                        .operational ||
                      (shippingMethodDelivery.effective_days_counter
                        .operational == cutoffDays &&
                        config.date.hour > cutoffHour) ||
                      (shippingMethodDelivery.effective_days_counter
                        .operational == cutoffDays &&
                        config.date.hour == cutoffHour &&
                        config.date.minute > cutoffMinute)
                    )
                      continue;

                    let translation_prefix = `rates.${shippingMethod}`;
                    if (
                      config.date.weekdayLong == WeekDayLong.SUNDAY ||
                      config.date.weekdayLong == WeekDayLong.SATURDAY
                    )
                      translation_prefix = `rates.${shippingMethod}.weekend`;
                    const rate: OutputRate = {
                      service_name: t(`${translation_prefix}.service_name`, {
                        replace: { date: formattedDate },
                      }),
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
              if (
                !config.business_days.consider_weekends.includes(
                  config.date.weekdayLong as WeekDayLong,
                )
              )
                config.business_days.number_of_days++;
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
          console.log("Adapted date", adaptedDate);

          // ? Merged holidays approach
          // destinationHolidays.init(destination.country, {
          //   types: holidaysTypes,
          //   languages: ["en"],
          //   timezone
          // });
          // const holidays= destinationHolidays.getHolidays(adaptedDate.toJSDate());
          // holidays.push(...getCustomHolidays(origin.country));
          // if(destination.country != origin.country) holidays.push(...sourceHolidays.getHolidays(adaptedDate.toJSDate()));

          // ? Source holidays only approach

          const holidays = sourceHolidays.getHolidays(adaptedDate.toJSDate());
          if (adaptedDate.month === 12)
            holidays.push(
              ...sourceHolidays.getHolidays(
                adaptedDate.plus({ years: 1 }).toJSDate(),
              ),
            );
          holidays.push(...getCustomHolidays(origin.country));

          const config = restOfTheWorldConfig(
            origin,
            destination,
            holidays,
            timezone,
            adaptedDate,
          );
          for (
            let dayInTheFuture = 0;
            dayInTheFuture < shippingDaysToForcast;
            dayInTheFuture++
          ) {
            const formattedDate = config.date.toFormat("yyyy-MM-dd");
            const minDeliveryDate = config.date
              .set({ hour: 0, minute: 0, second: 0 })
              .toJSDate();
            const maxDeliveryDate = config.date
              .set({ hour: 23, minute: 59, second: 59 })
              .toJSDate();

            const pickUpConfig = config.pickup;
            const deliveryConfig = config.delivery;

            const normalizedConfigDate = config.date.toFormat("yyyy-MM-dd");
            const holiday = config.holidays.find(
              (holiday) =>
                holiday.date.split(" ").at(0) === normalizedConfigDate,
            );

            if (
              pickUpConfig &&
              Object.values(pickUpConfig).some(
                (pickUpMethod) => pickUpMethod.enabled,
              )
            ) {
              // Check if current date in config is a holiday
              if (holiday) {
                const validHoliday = blockedOccasions.find(
                  (blockedOccasion) =>
                    blockedOccasion.name === holiday.name &&
                    blockedOccasion.supported_countries.includes(
                      origin.country,
                    ),
                );
                if (validHoliday) {
                  console.log(
                    "Current date is a holiday and it's in the blocked list, skipping",
                  );
                  config.date = config.date.plus({ days: 1 });
                  continue;
                }
              }

              const formattedPickUpAddress = `${destination.address1}, ${destination.city}, ${destination.province ? destination.province + " " + destination.postal_code : destination.postal_code}`;

              for (const pickUpMethod in pickUpConfig) {
                const pickUpMethodDelivery =
                  pickUpConfig[pickUpMethod as keyof typeof pickUpConfig];
                if (pickUpMethodDelivery.enabled) {
                  pickUpMethodDelivery.operational_days++;

                  const cutoffDays = pickUpMethodDelivery.cutoff_days(
                    config.date,
                    pickUpMethodDelivery.operational_days,
                  );
                  const cutoffHour = pickUpMethodDelivery.cutoff_hour(
                    config.date,
                    pickUpMethodDelivery.operational_days,
                  );
                  const cutoffMinute = pickUpMethodDelivery.cutoff_minute(
                    config.date,
                    pickUpMethodDelivery.operational_days,
                  );

                  if (
                    cutoffDays > config.business_days.number_of_days ||
                    (cutoffDays === config.business_days.number_of_days &&
                      config.date.hour > cutoffHour) ||
                    (cutoffDays === config.business_days.number_of_days &&
                      config.date.hour === cutoffHour &&
                      config.date.minute > cutoffMinute)
                  )
                    continue;

                  const calculatedRate = pickUpMethodDelivery.default_rate(
                    config.shipping_rates,
                    config.business_days.number_of_days,
                    config.date,
                  );
                  if (calculatedRate !== null) {
                    const rate: OutputRate = {
                      service_name: t(
                        `rates.pickup.${pickUpMethod}.service_name`,
                        {
                          replace: {
                            date: formattedDate,
                            address: formattedPickUpAddress,
                          },
                        },
                      ),
                      description: t(
                        `rates.pickup.${pickUpMethod}.description`,
                      ),
                      service_code: `${calculatedRates.rates.length}_${pickUpMethodDelivery.service_code}_${formattedDate}${pickUpMethodDelivery.service_code_suffix ? `_${pickUpMethodDelivery.service_code_suffix}_${formattedDate}` : ""}`,
                      currency: getCountryCurrancy(destination.country),
                      total_price: String(calculatedRate * 100),
                      min_delivery_date: minDeliveryDate,
                      max_delivery_date: maxDeliveryDate,
                    };

                    calculatedRates.rates.push(rate);
                  }
                }
              }
            } else {
              // Check if current date in config is a holiday
              if (holiday) {
                const validHoliday = blockedOccasions.find(
                  (blockedOccasion) =>
                    blockedOccasion.name === holiday.name &&
                    blockedOccasion.supported_countries.includes(
                      origin.country,
                    ),
                );
                if (validHoliday) {
                  const validHolidaySpecialOccasion = specialOccasions.find(
                    (specialOccasion) => specialOccasion.name === holiday.name,
                  );
                  if (validHolidaySpecialOccasion) {
                    const supportedCountryEntry =
                      validHolidaySpecialOccasion.supported_countries.find(
                        (supportedCountry) =>
                          supportedCountry.country === destination.country,
                      );
                    if (!supportedCountryEntry) {
                      console.log(
                        "Current date is a holiday and it's in the blocked list, skipping",
                      );
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    }

                    console.log(
                      "Current date is a holiday and it's in the blocked list, but it's a special occasion, generating the special rate.",
                    );
                    validHolidaySpecialOccasion.effective_days_counter
                      .operational++;

                    const supportedCountryEntryConfig =
                      supportedCountryEntry.config(
                        config.date,
                        origin,
                        destination,
                      );
                    const { cutoffDays, cutoffHour, cutoffMinute } =
                      supportedCountryEntryConfig.cutoff;
                    if (
                      cutoffDays > dayInTheFuture ||
                      (dayInTheFuture == cutoffDays &&
                        config.date.hour > cutoffHour) ||
                      (dayInTheFuture == cutoffDays &&
                        config.date.hour == cutoffHour &&
                        config.date.minute > cutoffMinute)
                    ) {
                      console.log(
                        "Current date is a holiday and it's in the blocked list, but it's a special occasion. It didn't pass the cutoff time, skipping",
                      );
                      config.date = config.date.plus({ days: 1 });
                      continue;
                    }

                    if (supportedCountryEntryConfig.hardRate !== null) {
                      const rate: OutputRate = {
                        service_name: t(
                          supportedCountryEntryConfig.i18n.service_name,
                          { replace: { date: formattedDate } },
                        ),
                        description: t(
                          supportedCountryEntryConfig.i18n.description,
                        ),
                        service_code: `${calculatedRates.rates.length}_${supportedCountryEntryConfig.service_code}_${formattedDate}`,
                        currency: getCountryCurrancy(destination.country),
                        total_price: String(
                          supportedCountryEntryConfig.hardRate * 100,
                        ),
                        min_delivery_date: minDeliveryDate,
                        max_delivery_date: maxDeliveryDate,
                      };

                      calculatedRates.rates.push(rate);
                    }
                  }

                  console.log(
                    "Current date is a holiday and it's in the blocked list, skipping",
                  );
                  config.date = config.date.plus({ days: 1 });
                  continue;
                }
              }

              for (const shippingMethod in deliveryConfig) {
                const shippingMethodDelivery =
                  deliveryConfig[shippingMethod as keyof typeof deliveryConfig];
                if (shippingMethodDelivery.enabled) {
                  shippingMethodDelivery.operational_days++;

                  const cutoffDays = shippingMethodDelivery.cutoff_days(
                    config.date,
                    shippingMethodDelivery.operational_days,
                  );
                  const cutoffHour = shippingMethodDelivery.cutoff_hour(
                    config.date,
                    shippingMethodDelivery.operational_days,
                  );
                  const cutoffMinute = shippingMethodDelivery.cutoff_minute(
                    config.date,
                    shippingMethodDelivery.operational_days,
                  );

                  if (
                    cutoffDays > config.business_days.number_of_days ||
                    (cutoffDays === config.business_days.number_of_days &&
                      config.date.hour > cutoffHour) ||
                    (cutoffDays === config.business_days.number_of_days &&
                      config.date.hour === cutoffHour &&
                      config.date.minute > cutoffMinute)
                  )
                    continue;

                  const effectiveShippingRates =
                    config.revised_shipping_rates ?? config.shipping_rates;
                  const calculatedRate = shippingMethodDelivery.default_rate(
                    effectiveShippingRates,
                    config.business_days.number_of_days,
                    config.date,
                  );
                  if (calculatedRate !== null) {
                    const totalRate = getRestOfTheWorldFinalTotalShippingRate(
                      calculatedRate.rate,
                      inputRate,
                      Boolean(isExtension),
                    );
                    const rate: OutputRate = {
                      service_name: t(`rates.${shippingMethod}.service_name`, {
                        replace: {
                          date: formattedDate,
                          type: t(
                            `rates.${shippingMethod}.type.${calculatedRate.method}`,
                          ),
                        },
                      }),
                      description: t(`rates.${shippingMethod}.description`),
                      service_code: `${calculatedRates.rates.length}_${shippingMethodDelivery.service_code}_${formattedDate}`,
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

            config.date = config.date.plus({ days: 1 });
            if (
              !config.business_days.consider_weekends.includes(
                config.date.weekdayLong as WeekDayLong,
              )
            )
              config.business_days.number_of_days++;
          }
          break;
        }
      }

      if (isExtension) {
        const validRates = calculatedRates.rates.filter(
          (rate) =>
            rate.service_code &&
            /^\d{4}-\d{2}-\d{2}$/.test(
              rate.service_code.split("_").at(-1) ?? "",
            ),
        );

        return ResponseHelper.corsJson({
          currency: getCountryCurrancy(destination.country),
          available_days: Array.from(
            new Set(
              validRates.map((rate) => rate.service_code.split("_").at(-1)),
            ),
          ),
          least_expensive_day:
            validRates.length > 0
              ? validRates
                .reduce((prev, curr) => {
                  const prevPrice = parseFloat(prev.total_price);
                  const currPrice = parseFloat(curr.total_price);
                  return currPrice < prevPrice ? curr : prev;
                }, validRates[0])
                .service_code.split("_")
                .at(-1)
              : null,
        });
      }

      const onlyUnavailableOrFree = calculatedRates.rates.every(
        (rate) =>
          rate.service_code === "0_NOTAVAILABLE" ||
          rate.service_code === "1_FREE",
      );
      if (
        onlyUnavailableOrFree &&
        inputRate.destination?.country == CountryCode.Us &&
        inputRate.destination?.province == USProvinceCode.Ca &&
        hasDeluxeDomeProductInCart(inputRate, isExtension)
      )
        return ResponseHelper.corsJson(noCalculatedRates);

      return ResponseHelper.corsJson(calculatedRates);
    }
    default: {
      return ResponseHelper.corsNoContent();
    }
  }
};

export const loader = async ({ request }: ActionFunctionArgs) => {
  return ResponseHelper.corsNoContent();
};
