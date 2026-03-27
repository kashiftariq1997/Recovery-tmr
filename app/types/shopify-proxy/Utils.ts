export interface ProxyParams {
  logged_in_customer_id: string;
  path_prefix:           string;
  product_id:            string;
  shop:                  string;
  signature:             string;
  timestamp:             string;
  [key: string]:         string;
}