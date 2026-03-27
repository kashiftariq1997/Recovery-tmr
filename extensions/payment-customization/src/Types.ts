export interface PaymentCustomizationConfigMetafieldValue {
  status?: "draft" | "live";
  preset?:
    | "hide-paypal-us"
    | "disable-credit-card"
    | "disable-shop-pay-keep-installments";
  draftCustomer?: {
    firstName: string;
    lastName: string;
  };
  rules?: Rule[];
}

export interface Rule {
  tests: Test[];
  regex: string;
}

export interface Test {
  path: string;
  regex: string;
}
