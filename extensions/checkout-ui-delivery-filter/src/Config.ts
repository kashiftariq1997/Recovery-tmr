import { CountryCode, PickUpAddress, ExtensionConfig } from "./Types";

export const CONFIG: ExtensionConfig = {
  surfaceAttributeKey: "__TMR_APP_SURFACE",
  failSafeAttributeKey: "__TMR_APP_FAILSAFE",
  deliveryDateAttributeKey: "__TMR_APP_DELIVERY_DATE",
  deliveryOptionAttributeKey: "__TMR_APP_DELIVERY_OPTION",
  checkoutTypeAttributeKey: "__TMR_APP_CHECKOUT_TYPE",
  carrierServiceFallbackUrl: "https://contractor-families-duncan-agencies.trycloudflare.com/carrier-service",
  shipping_options: false,
} as const;

export const pickups: { [CountryCode.Us]: PickUpAddress, [CountryCode.Hu]: PickUpAddress } = {
  [CountryCode.Us]: {
    countryCode: CountryCode.Us,
    zip: '90058',
    provinceCode: 'CA',
    city: 'Vernon',
    name: undefined,
    firstName: undefined,
    lastName: undefined,
    address1: '2914 Leonis Blvd',
    address2: '',
    phone: undefined,
    company: undefined
  },
  [CountryCode.Hu]: {
    countryCode: CountryCode.Hu,
    zip: '1037',
    provinceCode: undefined,
    city: 'Budapest',
    name: undefined,
    firstName: undefined,
    lastName: undefined,
    address1: 'Bojtár u. 55',
    address2: '',
    phone: undefined,
    company: undefined
  }
}