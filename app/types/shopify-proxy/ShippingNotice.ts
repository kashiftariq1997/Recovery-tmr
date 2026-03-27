import { CountryCode, CurrencyCode } from "../codegen/admin/admin.types";

export interface RequestBody {
  localization: Localization;
  customer:     Customer;
}

export interface Customer {
  email:           string;
  first_name:      string;
  last_name:       string;
  name:            string;
  phone:           string | null;
  default_address: DefaultAddress;
}

export interface DefaultAddress {
  address1:   string;
  address2:   string | null;
  city:       string;
  company:    string | null;
  country:    Country;
  first_name: string;
  id:         number;
  last_name:  string;
  phone:      string | null;
  province:   string;
  zip:        string;
}

export interface Localization {
  country:  Country;
  language: Language;
  market:   Market;
}

export interface Country {
  available_languages: Language[];
  continent:           string;
  currency:            Currency;
  iso_code:            CountryCode;
  name:                string;
  "popular?":          boolean;
  unit_system:         string;
}

export interface Language {
  shop_locale: ShopLocale;
}

export interface ShopLocale {
  locale:    string;
  enabled:   boolean;
  primary:   boolean;
  published: boolean;
}

export interface Currency {
  iso_code: CurrencyCode;
  name:     string;
  symbol:   string;
}

export interface Market {
  handle: string;
  id:     number;
}