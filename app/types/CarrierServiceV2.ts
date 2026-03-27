import { DateTime } from "luxon";
import { ServiceCode } from "./ups/Rating";
import { CountryCode } from "./codegen/admin/admin.types";

export interface CarrierServiceV2Input {
  rate: InputRate;
  isExtension?: boolean;
  attributes: Attribute[];
}

export interface InputRate {
  origin?: Address;
  destination?: Address;
  shippingAddress: ShippingAddress;
  items: Item[];
  lines: Line[];
  currency: string;
  locale: string;
}

export interface Address {
  country: CountryCode;
  postal_code: string | null;
  province: string | null;
  city: string | null;
  name: string | null;
  address1: string | null;
  address2: string | null;
  address3: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  fax: string | null;
  email: string | null;
  address_type: string | null;
  company_name: string | null;
}

export interface ShippingAddress {
  address1: string;
  address2: string;
  city: string;
  countryCode: CountryCode;
  firstName: string;
  lastName: string;
  name: string;
  provinceCode: string;
  zip: string;
  oneTimeUse: boolean;
  company: string;
}

export interface Item {
  name: string;
  sku: string;
  quantity: number;
  grams: number;
  price: number;
  vendor: string;
  requires_shipping: boolean;
  taxable: boolean;
  fulfillment_service: string;
  properties: Properties;
  product_id: number;
  variant_id: number;
}

export interface Properties {
  [key: string]: string;
}

export interface CarrierServiceOutput {
  rates: OutputRate[];
}

export interface OutputRate {
  /**
   * The name of the rate, which customers see at checkout.
   * @example: Expedited Mail.
   */
  service_name: string;
  /**
   * A description of the rate, which customers see at checkout.
   * @example Includes tracking and insurance.
   */
  description?: string;
  /**
   * A unique code associated with the rate.
   * @example: expedited_mail.
   */
  service_code: string;
  /**
   * The currency of the shipping rate.
   */
  currency: string;
  /**
   * The total price expressed in subunits. If the currency doesn't use subunits, then the value must be multiplied by 100.
   * @example `"total_price": 500` for 5.00 CAD, `"total_price": 100000` for 1000 JPY.
   */
  total_price: string;
  /**
   * Whether the rate requires a phone number.
   * @default false
   */
  phone_required?: boolean;
  /**
   * The earliest delivery date for the rate.
   */
  min_delivery_date?: Date;
  /**
   * The latest delivery date for the displayed rate to still be valid.
   */
  max_delivery_date?: Date;
}

export interface ShippingMethodRate {
  priority: number | null;
  express: number | null;
  standard: number | null;
  saturday: number | null;
}

export interface Attribute {
  key: string;
  value: string;
}

export enum WeekDayLong {
  SUNDAY = "Sunday",
  MONDAY = "Monday",
  TUESDAY = "Tuesday",
  WEDNESDAY = "Wednesday",
  THURSDAY = "Thursday",
  FRIDAY = "Friday",
  SATURDAY = "Saturday",
}

export interface Line {
  id: string;
  quantity: number;
  cost: Cost;
  merchandise: Merchandise;
  merchenadiseWeight?: MerchandiseWeight;
  attributes: any[];
  discountAllocations: any[];
  lineComponents: any[];
}

export interface Cost {
  totalAmount: TotalAmount;
}

export interface TotalAmount {
  amount: number;
  currencyCode: string;
}

export interface Merchandise {
  type: string;
  id: string;
  title: string;
  image: Image;
  selectedOptions: SelectedOption[];
  product: Product;
  requiresShipping: boolean;
  sku: string;
}

export interface MerchandiseWeight {
  weight: number;
  weightUnit: MerchandiseWeightUnit;
}

export enum MerchandiseWeightUnit {
  /**
   * Metric system unit of mass.
   * @example: 1 kilogram equals 1000 grams.
   */
  KILOGRAMS = "KILOGRAMS",
  /**
   * Imperial system unit of mass.
   * @example: 1 pound equals 16 ounces.
   */
  POUNDS = "POUNDS",
  /**
   * Metric system unit of mass.
   * @example: GRAMS
   */
  GRAMS = "GRAMS",
  /**
   * Imperial system unit of mass.
   * @example: OUNCES
   */
  OUNCES = "OUNCES",
}

export interface Image {
  url: string;
  altText: string;
}

export interface Product {
  id: string;
  vendor: string;
  productType: string;
}

export interface SelectedOption {
  name: string;
  value: string;
}

export interface UPSShippingRate {
  method: string;
  service_code: ServiceCode;
  rate: string;
  currency: string;
}

export interface UPSGroupedRates {
  fast: {
    service_codes: ServiceCode[];
    min_days: number;
    max_days: number;
  };
  moderate: {
    service_codes: ServiceCode[];
    min_days: number;
    max_days: number;
  };
  slow: {
    service_codes: ServiceCode[];
    min_days: number;
    max_days: number;
  };
}

export interface UPSDeliveryConfig {
  [key: string]: {
    enabled: boolean;
    surcharge: number;
    cutoff_days: number;
    cutoff_hour: number;
    default_rate: number | null;
    shipping_group: {
      service_codes: ServiceCode[];
      min_days: number;
      max_days: number;
    };
    split: UPSDeliveryConfigSplit;
  };
}

export interface UPSDeliveryConfigSplit {
  [key: string]: {
    operational_days: number;
    cutoff_days: (currentDate: DateTime, operationalDays: number) => number;
    cutoff_hour: (currentDate: DateTime, operationalDays: number) => number;
    cutoff_minute: (currentDate: DateTime, operationalDays: number) => number;
    shipping_rate: UPSShippingRate;
    service_code_suffix: string | null;
    revised_rate: (
      businessDaysInTheFuture: number,
      currentDate: DateTime,
    ) => {
      rate: number;
      currency: string;
    } | null;
  };
}
