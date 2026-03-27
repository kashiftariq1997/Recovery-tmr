import { CountryCode } from "./codegen/admin/admin.types";

/**
 * ISO country code identifier
 * @example "US" for United States, "CA" for Canada
 */
export type CountryCodeType = string;

/**
 * Enumeration of weight units used for merchandise measurements
 */
export enum MerchandiseWeightUnit {
  /**
   * Metric system unit of mass.
   * @example 1 kilogram equals 1000 grams
   */
  KILOGRAMS = "KILOGRAMS",
  
  /**
   * Imperial system unit of mass.
   * @example 1 pound equals 16 ounces
   */
  POUNDS = "POUNDS",
  
  /**
   * Metric system unit of mass.
   * @example 1 gram
   */
  GRAMS = "GRAMS",
  
  /**
   * Imperial system unit of mass.
   * @example 1 ounce
   */
  OUNCES = "OUNCES",
}

/**
 * Enumeration of full weekday names
 */
export enum WeekDayLong {
  /** Sunday (first day of the week) */
  SUNDAY = 'Sunday',
  
  /** Monday (second day of the week) */
  MONDAY = 'Monday',
  
  /** Tuesday (third day of the week) */
  TUESDAY = 'Tuesday',
  
  /** Wednesday (fourth day of the week) */
  WEDNESDAY = 'Wednesday',
  
  /** Thursday (fifth day of the week) */
  THURSDAY = 'Thursday',
  
  /** Friday (sixth day of the week) */
  FRIDAY = 'Friday',
  
  /** Saturday (seventh day of the week) */
  SATURDAY = 'Saturday'
}

// ------------------------
// Input Types
// ------------------------

/**
 * Main input interface for carrier service requests
 */
export interface CarrierServiceV3Input {
  /** Rate information for shipping calculation */
  rate: InputRate;
  
  /** Flag indicating if this is an extension-based request */
  isExtension?: boolean;
  
  /** Additional attributes for the request */
  attributes: Attribute[];
}

/**
 * Input rate details for shipping calculation
 */
export interface InputRate {
  /** Origin address information */
  origin?: Address;
  
  /** Destination address information */
  destination?: Address;
  
  /** Customer shipping address */
  shippingAddress: ShippingAddress;
  
  /** Items in the cart/order */
  items: Item[];
  
  /** Line items with expanded details */
  lines: Line[];
  
  /** Currency code for the transaction */
  currency: string;
  
  /** Locale for localization */
  locale: string;
}

/**
 * Represents a complete address with all possible fields
 */
export interface Address {
  /** Country code (ISO format) */
  country: CountryCode;
  
  /** Postal or ZIP code */
  postal_code: string | null;
  
  /** Province, state, or region */
  province: string | null;
  
  /** City or locality */
  city: string | null;
  
  /** Full name associated with address */
  name: string | null;
  
  /** Primary address line */
  address1: string | null;
  
  /** Secondary address line */
  address2: string | null;
  
  /** Tertiary address line */
  address3: string | null;
  
  /** Geographic latitude */
  latitude: number | null;
  
  /** Geographic longitude */
  longitude: number | null;
  
  /** Phone number */
  phone: string | null;
  
  /** Fax number */
  fax: string | null;
  
  /** Email address */
  email: string | null;
  
  /** Type of address (e.g., residential, commercial) */
  address_type: string | null;
  
  /** Company or organization name */
  company_name: string | null;
}

/**
 * Represents a shipping address with customer details
 */
export interface ShippingAddress {
  /** Primary address line */
  address1: string;
  
  /** Secondary address line */
  address2: string;
  
  /** City or locality */
  city: string;
  
  /** Country code in ISO format */
  countryCode: CountryCode;
  
  /** Customer's first name */
  firstName: string;
  
  /** Customer's last name */
  lastName: string;
  
  /** Full name (typically firstName + lastName) */
  name: string;
  
  /** Province or state code */
  provinceCode: string;
  
  /** Postal or ZIP code */
  zip: string;
  
  /** Whether this address is for one-time use only */
  oneTimeUse: boolean;
  
  /** Company or organization name */
  company: string;
}

/**
 * Represents a pick-up location address
 */
export interface PickUpAddress {
  /** Country code in ISO format */
  countryCode: CountryCode;
  
  /** Postal or ZIP code */
  zip: string | null;
  
  /** Province or state code */
  provinceCode: string | null;
  
  /** City or locality */
  city: string | null;
  
  /** Full name associated with address */
  name: string | null;
  
  /** First name */
  firstName: string | null;
  
  /** Last name */
  lastName: string | null;
  
  /** Primary address line */
  address1: string | null;
  
  /** Secondary address line */
  address2: string | null;
  
  /** Phone number */
  phone: string | null;
  
  /** Company or organization name */
  company: string | null;
}

/**
 * Represents an item in the cart or order
 */
export interface Item {
  /** Display name of the item */
  name: string;
  
  /** Stock keeping unit */
  sku: string;
  
  /** Quantity ordered */
  quantity: number;
  
  /** Weight in grams */
  grams: number;
  
  /** Price per unit */
  price: number;
  
  /** Vendor or manufacturer */
  vendor: string;
  
  /** Whether the item requires shipping */
  requires_shipping: boolean;
  
  /** Whether the item is taxable */
  taxable: boolean;
  
  /** Service responsible for fulfillment */
  fulfillment_service: string;
  
  /** Custom properties attached to the item */
  properties: Properties;
  
  /** ID of the associated product */
  product_id: number;
  
  /** ID of the specific product variant */
  variant_id: number;
}

/**
 * Custom properties for items
 */
export interface Properties {
  /** Dynamic key-value pairs */
  [key: string]: string;
}

/**
 * Represents a line item in the cart or order
 */
export interface Line {
  /** Unique identifier */
  id: string;
  
  /** Quantity ordered */
  quantity: number;
  
  /** Price information */
  cost: Cost;
  
  /** Product details */
  merchandise: Merchandise;
  
  /** Weight information (optional) */
  merchandiseWeight?: MerchandiseWeight;
  
  /** Additional attributes for the line item */
  attributes: any[];
  
  /** Discounts applied to this line item */
  discountAllocations: any[];
  
  /** Constituent components of this line item */
  lineComponents: any[];
}

/**
 * Represents line item cost information
 */
export interface Cost {
  /** Total amount of the line item */
  totalAmount: TotalAmount;
}

/**
 * Represents monetary value with currency
 */
export interface TotalAmount {
  /** Numerical amount value */
  amount: number;
  
  /** Currency code (e.g., "USD", "CAD") */
  currencyCode: string;
}

/**
 * Represents comprehensive merchandise information
 */
export interface Merchandise {
  /** Type of merchandise */
  type: string;
  
  /** Unique identifier */
  id: string;
  
  /** Display title */
  title: string;
  
  /** Primary image */
  image: Image;
  
  /** Selected product options */
  selectedOptions: SelectedOption[];
  
  /** Associated product information */
  product: Product;
  
  /** Whether the item requires shipping */
  requiresShipping: boolean;
  
  /** Stock keeping unit */
  sku: string;
}

/**
 * Represents the weight of merchandise
 */
export interface MerchandiseWeight {
  /** Numerical weight value */
  weight: number;
  
  /** Unit of measurement for the weight */
  weightUnit: MerchandiseWeightUnit;
}

/**
 * Represents product image information
 */
export interface Image {
  /** The URL of the image */
  url: string;
  
  /** Alternative text for the image */
  altText: string;
}

/**
 * Represents basic product information
 */
export interface Product {
  /** Unique identifier for the product */
  id: string;
  
  /** Vendor or manufacturer of the product */
  vendor: string;
  
  /** Type or category of the product */
  productType: string;
}

/**
 * Represents a selected product option
 */
export interface SelectedOption {
  /** Name of the option (e.g., "Color", "Size") */
  name: string;
  
  /** Value of the selected option (e.g., "Red", "Large") */
  value: string;
}

/**
 * Represents a key-value attribute pair
 */
export interface Attribute {
  /** Attribute identifier */
  key: string;
  
  /** Attribute value */
  value: string;
}

// ------------------------
// Output Types
// ------------------------

/**
 * Response output for carrier service requests
 */
export interface CarrierServiceOutput {
  /** Available shipping rates */
  rates: OutputRate[];
}

/**
 * Output rate details for a shipping option
 */
export interface OutputRate {
  /**
   * The name of the rate, which customers see at checkout
   * @example Expedited Mail
   */
  service_name: string;
  
  /**
   * A description of the rate, which customers see at checkout
   * @example Includes tracking and insurance
   */
  description?: string;
  
  /**
   * A unique code associated with the rate
   * @example expedited_mail
   */
  service_code: string;
  
  /**
   * The currency of the shipping rate
   */
  currency: string;
  
  /**
   * The total price expressed in subunits. If the currency doesn't use subunits,
   * then the value must be multiplied by 100
   * @example "500" for 5.00 CAD, "100000" for 1000 JPY
   */
  total_price: string;
  
  /**
   * Whether the rate requires a phone number
   * @default false
   */
  phone_required?: boolean;
  
  /**
   * The earliest delivery date for the rate
   */
  min_delivery_date?: Date;
  
  /**
   * The latest delivery date for the displayed rate to still be valid
   */
  max_delivery_date?: Date;
}

/**
 * Pricing structure for different shipping methods
 */
export interface ShippingMethodRate {
  /** Pricing for same-day delivery */
  same_day: number | null;
  
  /** Pricing for express delivery */
  express: number | null;
  
  /** Pricing for delayed express delivery */
  delayed_express: number | null;
  
  /** Pricing for standard delivery */
  standard: number | null;
  
  /** Pricing for Saturday delivery */
  saturday: number | null;
  
  /** Pricing for air delivery */
  air: number | null;
}