declare module "*.css";

declare module 'zipcode-to-timezone' {
  interface zipcodeToTimezone {
    lookup(zipcode: string): string;
  }

  const countryTimezone: zipcodeToTimezone;
  export = countryTimezone;
}

// declare module 'country-timezone' {
//   interface CountryTimezone {
//     getTimezones(countryOrCityName: string): string[];
//     getTimezonesWithCountryCode(countryCode: string): string[];
//   }

//   const countryTimezone: CountryTimezone;
//   export = countryTimezone;
// }