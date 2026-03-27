import { CountryCode } from "./codegen/admin/admin.types";

export interface ExtensionCarrierServiceInput {
  shippingAddress: ShippingAddress;
  attributes:      Attributes;
  lines:           Lines;
}

export interface Attributes {
  current: AttributesCurrent[];
}

export interface AttributesCurrent {
  key:   string;
  value: Date;
}

export interface Lines {
  current: LinesCurrent[];
}

export interface LinesCurrent {
  id:                  string;
  quantity:            number;
  cost:                Cost;
  merchandise:         Merchandise;
  attributes:          any[];
  discountAllocations: any[];
  lineComponents:      any[];
}

export interface Cost {
  totalAmount: TotalAmount;
}

export interface TotalAmount {
  amount:       number;
  currencyCode: string;
}

export interface Merchandise {
  type:             string;
  id:               string;
  title:            string;
  image:            Image;
  selectedOptions:  SelectedOption[];
  product:          Product;
  requiresShipping: boolean;
  sku:              string;
}

export interface Image {
  url:     string;
  altText: string;
}

export interface Product {
  id:          string;
  vendor:      string;
  productType: string;
}

export interface SelectedOption {
  name:  string;
  value: string;
}

export interface ShippingAddress {
  address1:     string;
  address2:     string;
  city:         string;
  company:      string;
  countryCode:  CountryCode;
  firstName:    string;
  lastName:     string;
  name:         string;
  oneTimeUse:   boolean;
  phone:        string;
  provinceCode: string;
  zip:          string;
}
