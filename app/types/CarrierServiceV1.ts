import { CountryCode } from "./codegen/admin/admin.types";

export interface CarrierServiceInput {
  rate: InputRate;
}

export interface InputRate {
  origin:      Address;
  destination: Address;
  items:       Item[];
  currency:    string;
  locale:      string;
}

export interface Address {
  country:      CountryCode;
  postal_code:  string | null;
  province:     string | null;
  city:         string | null;
  name:         string | null;
  address1:     string | null;
  address2:     string | null;
  address3:     string | null;
  latitude:     number | null;
  longitude:    number | null;
  phone:        string | null;
  fax:          string | null;
  email:        string | null;
  address_type: string | null;
  company_name: string | null;
}

export interface Item {
  name:                string;
  sku:                 string;
  quantity:            number;
  grams:               number;
  price:               number;
  vendor:              string;
  requires_shipping:   boolean;
  taxable:             boolean;
  fulfillment_service: string;
  properties:          Properties;
  product_id:          number;
  variant_id:          number;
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
  service_name:           string;
  /**
   * A description of the rate, which customers see at checkout.
   * @example Includes tracking and insurance.
   */
  description?:           string;
  /**
   * A unique code associated with the rate.
   * @example: expedited_mail.
   */
  service_code:            string;
  /**
   * The currency of the shipping rate.
   */
  currency:                string;
  /**
   * The total price expressed in subunits. If the currency doesn't use subunits, then the value must be multiplied by 100.
   * @example `"total_price": 500` for 5.00 CAD, `"total_price": 100000` for 1000 JPY.
   */
  total_price:              string;
  /**
   * Whether the rate requires a phone number.
   * @default false
   */
  phone_required?:          boolean;
  /**
   * The earliest delivery date for the rate.
   */
  min_delivery_date?:       Date;
  /**
   * The latest delivery date for the displayed rate to still be valid.
   */
  max_delivery_date?:       Date;
}

export interface ShippingMethodRate {
  same_day:         number | null;
  express:          number | null;
  delayed_express:  number | null;
  standard:         number | null;
  saturday:         number | null;
  air:              number | null;
}

export enum WeekDayLong {
  SUNDAY = 'Sunday',
  MONDAY = 'Monday',
  TUESDAY = 'Tuesday',
  WEDNESDAY = 'Wednesday',
  THURSDAY = 'Thursday',
  FRIDAY = 'Friday',
  SATURDAY = 'Saturday'
}

export interface PickUpAddress {
  countryCode:        CountryCode,
  zip:                string | null,
  provinceCode:       string | null,
  city:               string | null,
  name:               string | null,
  firstName:          string | null,
  lastName:           string | null,
  address1:           string | null,
  address2:           string | null,
  phone:              string | null,
  company:            string | null
}