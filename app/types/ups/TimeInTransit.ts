export enum TimeInTransitReqeustVersion {
  /**
   * Latest version of the API
   * @example v1
   * @default v1
  */
  V1 = 'v1'
}


// ! Request
export interface TimeInTransitRequest {
  /**
   * The country code of the origin shipment. Valid Values: Must conform to the ISO-defined, two-letter country or territory codes. Refer to Country or Territory Codes in the Appendix above for valid values.
   * @example US
   * @default US
   * @minLength 2
   * @maxLength 2
   * @pattern ^[A-Z]{2}$
   * @required
   * @readonly
   * @format iso-country-code
  */
  originCountryCode: string;
  /**
   * The shipment origin state or province. For U.S. addresses, the value must be a valid 2-character value (per U.S. Mail standards) For non-U.S. addresses the full State or Province name should be provided.
   * @example CA
   * @default CA
   * @minLength 1
   * @maxLength 50
   * @required
  */
  originStateProvince?: string;
  /**
   * The shipment origin city. Required for International requests for those countries that do not utilize postal codes.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
   * @required
  */
  originCityName?: string;
  /**
   * The shipment origin town. Town is a subdivision of city.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
   * @required
  */
  originTownName?: string;
  /**
   * Required for Domestic requests. The shipment origin postal code. Either the 5, or 9-digit US zip codes must be used for U.S. addresses. For non-U.S. addresses, this is recommended for all countries that utilize postal codes.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   * @required
  */
  originPostalCode?: string;
  /**
   * The country code of the destination. Valid values: Must conform to ISO-defined country codes.
   * @example US
   * @default US
   * @minLength 2
   * @maxLength 2
   * @pattern ^[A-Z]{2}$
   * @required
   * @readonly
   * @format iso-country-code
  */
  destinationCountryCode?: string;
  /**
   * The shipment destination state or province. For U.S. addresses, the value must be a valid 2-character value (per U.S. Mail standards). For non-U.S. addresses the full State or Province name should be provided.
   * @example CA
   * @default CA
   * @minLength 1
   * @maxLength 50
   * @required
  */
  destinationStateProvince?: string;
  /**
   * The shipment destination city. Required for International Requests for those countries that do not utilize postal codes.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
   * @required
  */
  destinationCityName?: string;
  /**
   * The shipment destination town. Town is a subdivision of city.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
   * @required
  */
  destinationTownName?: string;
  /**
   * The shipment destination postal code. Required for Domestic requests. Either 5, or 9-digit U.S. zip codes must be used for U.S. addresses. For non-U.S. addresses, this is recommended for all countries that utilize postal codes.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   * @required
  */
  destinationPostalCode?: string;
  /**
   * Indicates if address is residential or commercial. Required for Domestic requests.
   * @example 01
   * @default 01
   * @minLength 2
   * @maxLength 2
   * @required
  */
  residentialIndicator?: string;
  /**
   * The date the shipment is tendered to UPS for shipping (can be dropped off at UPS or picked up by UPS). Allowed range is up to 60 days in future and 35 days in past. This date may or may not be the UPS business date.
   * @example 2021-10-01
   * @default 2021-10-01
   * @minLength 1
   * @maxLength 10
  */
  shipDate?: string;
  /**
   * The time the shipment is tendered to UPS for shipping (can be dropped off at UPS or picked up by UPS).
   * @example 12:00:00
   * @default 12:00:00
   * @minLength 1
   * @maxLength 8
  */
  shipTime?: string;
  /**
   * The weight of the shipment. Required for International requests.
   * @example 1
   * @default 1
   * @minimum 1
   * @maximum 70
  */
  weight?: number;
  /**
   * Required for International requests and when weight value is provided.
   * @example LBS
   * @default LBS
   * @minLength 1
   * @maxLength 3
   * @required
  */
  weightUnitOfMeasure?: string;
  /**
   * The monetary value of shipment contents.
   * @example 100
   * @default 100
   * @minimum 1
   * @maximum 99999999999
  */
  shipmentContentsValue?: number;
  /**
   * The unit of currency used for values. Required if ShipmentContentsValue is populated. Valid value: must conform to ISO standards.
   * @example USD
   * @default USD
   * @minLength 1
   * @maxLength 3
  */
  shipmentContentsCurrencyCode?: string;
  /**
   * Required for International Requests. Valid values: "02","03","04" 02 - Document 03 - Non Document 04 - WWEF (Pallet)
   * @example 02
   * @default 02
   * @minLength 2
   * @maxLength 2
   * @required
  */
  billType?: string;
  /**
   * Used to bypass address validation when the address has already been validated by the calling application.
   * @example true
   * @default true
  */
  avvFlag?: boolean;
  /**
   * Sets the number of packages in shipment. Default value is 1.
   * @example 1
   * @default 1
   * @minimum 1
  */
  numberOfPackages?: number;
  /**
   * Sets the indicator for an international Freight Pallet shipment that is going to be dropped off by shipper to a UPS facility. The indicator is used when the Bill Type is "04".
   * @example 0
   * @default 0
  */
  dropOffAtFacilityIndicator?: DropOffAtFacilityIndicator;
  /**
   * Sets the indicator for an international Freight Pallet shipment that is going to be pick-up by consignee in a destination facility. The indicator is used when the Bill Type is "04".
   * @example 0
   * @default 0
  */
  holdForPickupIndicator?: number;
  /**
   * Used to get back a full list of services - bypassing current WWDT business rules to remove services from the list being returned to clients for US domestic that are slower than UPS Ground.
   * @example false
   * @default false
  */
  returnUnfilterdServices?: boolean;
  /**
   * Sets the limit for the number of candidates returned in candidate list.
   * @example 200
   * @default 200
  */
  maxList?: number;
}

export enum DropOffAtFacilityIndicator {
  PICKUP_BY_UPS = 0,
  DROPOFF_BY_SHIPPER = 1
}



// ! Response

export interface TimeInTransitResponse {
  validationList: ValidationList;
  destinationPickList: DestinationPickList[];
  originPickList: OriginPickList;
  emsResponse: EmsResponse;
}

export interface ValidationList {
  /**
   * Array of strings
   * @example ["01","02","03"]
   * @default ["01","02","03"]
   */
  invalidFieldList: string[];
  /**
   * Array of strings
   * @example ["01","02","03"]
   * @default ["01","02","03"]
   */
  invalidFieldListCodes: string[];
  /**
   * boolean <= 1
   * @example true
   * @default true
   */
  destinationAmbiguous: boolean;
  /**
   * boolean <= 1
   * @example true
   * @default true
   */
  originAmbiguous: boolean;
}

export interface DestinationPickList {
  /**
   * Spelled out country name.
   * @example United States
   * @default United States
   * @minLength 1
   * @maxLength 50
   * @required
   */
  countryName: string;
  /**
   * Country code, follows ISO-defined country codes.
   * @example US
   * @default US
   * @minLength 2
   * @maxLength 2
   * @required
   */
  countryCode: string;
  /**
   * Present on response when candidate value has a political division 1 value available.
   * @example CA
   * @default CA
   * @minLength 1
   * @maxLength 50
   */
  stateProvince?: string;
  /**
   * Present on response when candidate value has a political division 2 value available.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
   */
  city?: string;
  /**
   * Present on response when candidate value has a political division 3 value available.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
   */
  town?: string;
  /**
   * Present on response when candidate has a postal code value available
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   */
  postalCode?: string;
  /**
   * Present on response when candidate value has a postal code range value available. This is the postal range low value.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   */
  postalCodeLow?: string;
  /**
   * Present on response when candidate value has a postal code range value available. This is the postal range high value.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   */
  postalCodeHigh?: string;
}

export interface OriginPickList {
  /**
   * Spelled out country name.
   * @example United States
   * @default United States
   * @minLength 1
   * @maxLength 50
   * @required
   */
  countryName: string;
  /**
   * Country code, follows ISO-defined country codes.
   * @example US
   * @default US
   * @minLength 2
   * @maxLength 2
   * @required
   */
  countryCode: string;
  /**
   * Present on response when candidate value has a political division 1 value available.
   * @example CA
   * @default CA
   * @minLength 1
   * @maxLength 50
   */
  stateProvince?: string;
  /**
   * Present on response when candidate value has a political division 2 value available.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
   */
  city?: string;
  /**
   * Present on response when candidate value has a political division 3 value available.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
   */
  town?: string;
  /**
   * Present on response when candidate has a postal code value available
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   */
  postalCode?: string;
  /**
   * Present on response when candidate value has a postal code range value available. This is the postal range low value.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   */
  postalCodeLow?: string;
  /**
   * Present on response when candidate value has a postal code range value available. This is the postal range high value.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   */
  postalCodeHigh?: string;
}

export interface EmsResponse {
  /**
   * The date the shipment is tendered to UPS for shipping (can be dropped off at UPS or picked up by UPS). This date may or may not be the UPS business date.
   * @example 2021-10-01
   * @default 2021-10-01
   * @minLength 8
   * @maxLength 8
   * @required
   */
  shipDate: string;
  /**
   * The time the shipment is tendered to UPS for shipping (can be dropped off at UPS or picked up by UPS).
   * @example 12:00:00
   * @default 12:00:00
   * @minLength 1
   * @maxLength 8
   * @required
   */
  shipTime: string;
  /**
   * Service Levels being returned.
   * @example A
   * @default A
   * @minLength 1
   * @maxLength 3
   * @required
   */
  serviceLevel: string;
  /**
   * Represents the shipment type.
   * @example 02
   * @default 02
   * @minLength 2
   * @maxLength 2
   * @required
   */
  billType: string;
  /**
   * Populated with valid duty types for international transactions only.
   * @example 01
   * @default 01
   * @minLength 2
   * @maxLength 2
   */
  dutyType?: string;
  /**
   * residential Indicator that was sent in on the request.
   * @example 01
   * @default 01
   * @minLength 2
   * @maxLength 2
   * @required
   */
  residentialIndicator: string;
  /**
   * Destination country name value
   * @example United States
   * @default United States
   * @minLength 1
   * @maxLength 50
   * @required
   */
  destinationCountryName: string;
  /**
   * Destination country code, conforms to ISO-defined country codes.
   * @example US
   * @default US
   * @minLength 2
   * @maxLength 2
   * @required
   */
  destinationCountryCode: string;
  /**
   * The shipment destination postal code. Required for US domestic requests.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   * @required
   */
  destinationPostalCode: string;
  /**
   * The shipment destination postal code low range. Value may or may not differ from destinationPostalCode.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
  */
  destinationPostalCodeLow?: string;
  /**
   * The shipment destination postal code high range. Value may or may not differ from destinationPostalCode.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
  */
  destinationPostalCodeHigh?: string;
  /**
   * The shipment destination state or province.
   * @example CA
   * @default CA
   * @minLength 1
   * @maxLength 50
   */
  destinationStateProvince?: string;
  /**
   * The shipment destination city.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
   */
  destinationCityName?: string;
  /**
   * Origin country name value
   * @example United States
   * @default United States
   * @minLength 1
   * @maxLength 50
   * @required
   */
  originCountryName: string;
  /**
   * Origin country code, conforms to ISO-defined country codes.
   * @example US
   * @default US
   * @minLength 2
   * @maxLength 2
   * @required
   */
  originCountryCode: string;
  /**
   * The shipment origin postal code. Required for US domestic requests.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
   * @required
   */
  originPostalCode: string;
  /**
   * The shipment origin postal code low range. Value may or may not differ from destinationPostalCode.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
  */
  originPostalCodeLow?: string;
  /**
   * The shipment origin postal code high range. Value may or may not differ from destinationPostalCode.
   * @example 94105
   * @default 94105
   * @minLength 1
   * @maxLength 10
  */
  originPostalCodeHigh?: string;
  /**
   * The shipment origin state or province.
   * @example CA
   * @default CA
   * @minLength 1
   * @maxLength 50
  */
  originStateProvince?: string;
  /**
   * The shipment origin city.
   * @example San Francisco
   * @default San Francisco
   * @minLength 1
   * @maxLength 50
  */
  originCityName?: string;
  /**
   * Shipment weight. Value is only required for international shipment.
   * @example 1
   * @default 1
   * @minLength 1
   * @maxLength 8
  */
  weight?: string;
  /**
   * Returned on response when weight was present on the request.
   * @example LBS
   * @default LBS
   * @minLength 1
   * @maxLength 3
  */
  weightUnitOfMeasure?: string;
  /**
   * Shipment contents value. Value is only required for international shipment.
   * @example 100
   * @default 100
   * @minLength 1
   * @maxLength 11
  */
  shipmentContentsValue?: string;
  /**
   * Returned on response when shipmentContentsValue was present on the request.
   * @example USD
   * @default USD
   * @minLength 3
   * @maxLength 3
  */
  shipmentContentsCurrencyCode?: string;
  /**
   * Returns TRUE if the shipment dates fall within a defined peak date range. When the guarantee is suspended, it is suspended for all services in the response.
   * @example true
   * @default true
  */
  guaranteeSuspended: boolean;
  /**
   * Number of services being returned in the services array.
   * @example 1
   * @default 1
  */
  numberOfServices: number;
  services: Service[];
}

export interface Service {
  /**
   * Service level code
   * @example 1DMS
   * @default 1DMS
   * @minLength 2
   * @maxLength 2
   * @required
   */
  serviceLevel: string;
  /**
   * Service name. Examples are: UPS Next Day Air, UPS Ground, UPS Expedited, UPS Worldwide Express Freight
   * @example UPS Next Day Air
   * @default UPS Next Day Air
   * @required
  */
  serviceLevelDescription: string;
  /**
   * The date the shipment is tendered to UPS for shipping (can be dropped off at UPS or picked up by UPS). This date may or may not be the UPS business date.
   * @example 2021-10-01
   * @default 2021-10-01
   * @minLength 10
   * @maxLength 10
   * @required
  */
  shipDate: string;
  /**
   * Scheduled delivery date.
   * @example 2021-10-01
   * @default 2021-10-01
   * @minLength 10
   * @maxLength 10
   * @required
  */
  deliveryDate: string;
  /**
   * Scheduled commit time.
   * @example 12:00:00
   * @default 12:00:00
   * @minLength 8
   * @maxLength 8
   * @required
  */
  commitTime: string;
  /**
   * Scheduled Delivery Time, value may be later then commit time.
   * @example 12:00:00
   * @default 12:00:00
   * @minLength 8
   * @maxLength 8
   * @required
  */
  deliveryTime: string;
  /**
   * Three character scheduled delivery day of week.
   * @example MON
   * @default MON
   * @minLength 3
   * @maxLength 3
   @required
  */
  deliveryDayOfWeek: string;
  /**
   * Returns a "1" if the requested shipped on date was changed. This data is available only for international transactions.
   * @example 1
   * @default 1
   * @minLength 1
   * @maxLength
   * @required
   */
  nextDayPickupIndicator: string;
  /**
   * Returns "1" if Saturday Pickup is available for an extra charge otherwise it will return "0".
   * @example 1
   * @default 1
   * @minLength 1
   * @maxLength 1
   * @required
   */
  saturdayPickupIndicator: string;
  /**
   * Delivery date of Saturday Delivery
   * @example 2021-10-01
   * @default 2021-10-01
   * @minLength 10
   * @maxLength 10
  */
  saturdayDeliveryDate?: string;
  /**
   * Delivery time of Saturday deliver
   * @example 12:00:00
   * @default 12:00:00
   * @minLength 8
   * @maxLength 8
  */
  saturdayDeliveryTime?: string;
  /**
   * Service remarks text. The contents of this field will represent text that the back end application/function needs to display to clarify the time in transit calculation.
   * @example Service remarks text
   * @default Service remarks text
  */
  serviceRemarksText?: string;
  /**
   * Return "1" Guaranteed, or "0" Not Guaranteed based on below conditions:
   * @example 1
   * @default 1
   * @minLength 1
   * @maxLength 1
   @required
  */
  guaranteeIndicator: string;
  /**
   * Available for International requests. Number of calendar days from origin location to destination location. TotalTransitDays = BusinessTransitDays + RestDaysCount + HolidayCount.
   * @example 1
   * @default 1
  */
  totalTransitDays: number;
  /**
   * Returns the number of UPS business days from origin location to destination location.
   * @example 1
   * @default 1
  */
  businessTransitDays: number;
  /**
   * Returns the number of rest days encountered at the origin location. this data is available only for international transactions.
   * @example 1
   * @default 1
  */
  restDaysCount: number;
  /**
   * Returns the number of holidays encountered at the origin and destination location, if it effects the time and transit. This data is available only for international transactions.
   * @example 1
   * @default 1
  */
  holidayCount: number;
  /**
   * Returns the number of delay needed for customs encounter at the origin or destination location. This data is available only for international transactions.
   * @example 1
   * @default 1
  */
  delayCount: number;
  /**
   * Planned pickup date.
   * @example 2021-10-01
   * @default 2021-10-01
   * @minLength 10
   * @maxLength 10
   @required
  */
  pickupDate: string;
  /**
   * Latest possible pickup time. This data is available only for international transactions. If the package was not actually picked by UPS before this time, the services will not meet the guarantee commitment.
   * @example 12:00:00
   * @default 12:00:00
   * @minLength 8
   * @maxLength 8
   @required
  */
  pickupTime: string;
  /**
   * Latest time a customer can contact UPS CST to be notified for requesting a pickup. This data is available only for international transactions. If customer does not notify UPS for a pickup before this time, the services will not meet the guarantee commitment.
   * @example 12:00:00
   * @default 12:00:00
   * @minLength 8
   * @maxLength 8
   @required
  */
  cstccutoffTime: string;
  /**
   * Returns the date proof of delivery information would be available. This data is available only for international transactions.
   * @example 2021-10-01
   * @default 2021-10-01
   * @minLength 10
   * @maxLength 10
  */
  poddate?: string;
  /**
   * Returns the number of days proof of delivery information will be available. This data is available only for international transactions.
   * @example 1
   * @default 1
  */
  poddays?: number;
}