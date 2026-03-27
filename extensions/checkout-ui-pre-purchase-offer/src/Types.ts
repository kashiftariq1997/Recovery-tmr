export interface FetchVariantsResponse {
  data: FetchVariantsResponseData;
}

export interface FetchVariantsResponseData {
  firstVariant:  Variant | null;
  secondVariant: Variant | null;
}

export interface Variant {
  id:               string;
  title:            string;
  availableForSale: boolean;
  image:            Image;
  price:            Price;
  compareAtPrice:   Price | null;
  product:          Product;
}

export interface Image {
  url:     string;
  altText: string | null;
}

export interface Price {
  amount:       string;
  currencyCode: string;
}

export interface Product {
  id:    string;
  title: string;
}

export interface Settings {
  metaobject_id: string;

  variant_id_1: string;
  valid_from_1: Date;
  valid_until_1: Date;
  regex_test_1: string;
  excluded_flowers_1: string;

  variant_id_2: string;
  valid_from_2: Date;
  valid_until_2: Date;
  regex_test_2: string;
  excluded_flowers_2: string;
}