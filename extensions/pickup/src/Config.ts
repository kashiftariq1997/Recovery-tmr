import { CountryCode, PickUpAddress } from "./Types";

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