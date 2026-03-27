// TypeScript interfaces and types for Total Savings extension

export interface Settings {
  enable_debug_logs: boolean;
  [key: string]: boolean | string | number | undefined;
}

export interface CompareAtPriceNode {
  price: {
    amount: string;
    currencyCode: string;
  };
  compareAtPrice: {
    amount: string;
    currencyCode: string;
  } | null;
}

export interface CompareAtPriceResponseData {
  nodes: (CompareAtPriceNode | null)[];
}

