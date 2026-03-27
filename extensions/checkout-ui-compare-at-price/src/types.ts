export interface CompareAtPriceResponseData {
  node: Node;
}

export interface Node {
  price:          Price;
  compareAtPrice: Price;
}

export interface Price {
  amount:       string;
  currencyCode: string;
}