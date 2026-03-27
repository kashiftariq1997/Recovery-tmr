export enum RateReqeustVersion {
  /**
   * Latest version of the API
   * @example v2403
   * @default v2403
  */
  V2403 = 'v2403'
}

export enum RateRequestOption {
  /**
   * The server rates (The default Request option is Rate if a Request Option is not provided).
   * * Rate is the only valid request option for UPS Ground Freight Pricing requests.
   * @example Rate
  */
  RATE = 'Rate',
  /**
   * The server validates the shipment, and returns rates for all UPS products from the ShipFrom to the ShipTo addresses.
   * @example Shop
  */
  SHOP = 'Shop',
  /**
   * The server rates with transit time information
   * @example Ratetimeintransit
  */
  RATETIMEINTRANSIT = 'Ratetimeintransit',
  /**
   * The server validates the shipment, and returns rates and transit times for all UPS products from the ShipFrom to the ShipTo addresses.
   * @example Shoptimeintransit
  */
  SHOPTIMEINTRANSIT = 'Shoptimeintransit'
}

// ! Request Interfaces

export interface RatingRequest {
  Request:                        Request;
  Shipment:                       Shipment;
  PickupType?:                    PickupType;
  CustomerClassification?:        CustomerClassification;
}

export interface Request {
  RequestOption:              RateRequestOption;
  SubVersion?:                SubVersion;
  TransactionReference?:      TransactionReference;
}

export enum SubVersion {
  V1601 = 1601,
  V1607 = 1607,
  V1701 = 1701,
  V1707 = 1707,
  V2108 = 2108,
  V2205 = 2205,
}

export interface TransactionReference {
  CustomerContext?:   string;
}

export interface Shipment {
  /**
   * The time that the request was made from the originating system. UTC time down to milliseconds. Example - 2016-07-14T12:01:33.999 Applicable only for HazMat request and with subversion greater than or equal to 1701.
  */
  OriginRecordTransactionTimestamp?:          string;
  /**
   * Shipper container. Information associated with the UPS account number.
  */
  Shipper:                                    Shipper;
  /**
   * Ship To Container
  */
  ShipTo:                                     ShipTo;
  /**
   * Ship From Container.
  */
  ShipFrom?:                                  ShipFrop;
  /**
   * Alternate Delivery Address container. Applies for deliveries to UPS Access Point™ locations.
   * Required for the following ShipmentIndicationType values:
   * - 01 - Hold for Pickup at UPS Access Point™
   * - 02 - UPS Access Point™ Delivery
  */
  AlternateDeliveryAddress?:                  AlternateDelivery;
  ShipmentIndicationType?:                    ShipmentIndicationType[];
  /**
   * Payment details container for detailed shipment charges. The two shipment charges that are available for specification are Transportation charges and Duties and Taxes. This container is used for Who Pays What functionality.
  */
  PaymentDetails?:                            PaymentDetails;
  /**
   * UPS Ground Freight Pricing (GFP) Payment Information container. Required only for GFP and when the FRSIndicator is present.
  */
  FRSPaymentInfromation?:                     FRSPaymentInfromation;
  /**
   * Container to hold Freight Shipment information.
  */
  FreightShipmentInformation?:                FreightShipmentInformation;
  /**
   * Goods Not In Free Circulation indicator. This is an empty tag, any value inside is ignored. This indicator is invalid for a package type of UPS Letter and DocumentsOnly.
  */
  GoodsNotInFreeCirculationIndicator?:        string;
  /**
   * Service Container. Only valid with RequestOption = Rate for both Small package and GFP Rating requests.
  */
  Service?:                                   Service;
  /**
   * Total number of pieces in all pallets. Required for UPS Worldwide Express Freight and UPS Worldwide Express Freight Midday shipments.
  */
  NumOfPieces?:                               string;
  /**
   * Shipment Total Weight Container. This container is only applicable for "ratetimeintransit" and "shoptimeintransit" request options. Required for all international shipments when retreiving time in transit information, including letters and documents shipments.
  */
  ShippingtotalWeight?:                       ShippingtotalWeight;
  /**
   * Valid values are Document and Non-document. If the indicator is present then the value is Document else Non-Document. Note: Not applicable for FRS rating requests. Empty Tag.
  */
  DocumentsOnlyIndicator?:                    string;
  Package:                                    Package[];
  /**
   * Shipment level Accessorials are included in this container.
  */
  ShippingServiceOptions?:                    ShippingServiceOptions;
  /**
   * Shipment Rating Options container.
  */
  ShipmentRatingOptions?:                     ShipmentRatingOptions;
  /**
   * Container to hold InvoiceLineTotal Information. Required if the shipment is from US/PR Outbound to non US/PR destination with the PackagingType of UPS PAK(04).Required for international shipments when using request option "ratetimeintransit" or "shoptimeintransit".
  */
  InvoiceLineTotal?:                          InvoiceLineTotal;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. RatingMethodRequestedIndicator is an indicator. If present, Billable Weight Calculation method and Rating Method information would be returned in response.
  */
  RatingMethodRequestedIndicator?:            string;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. TaxInformationIndicator is an indicator. The Tax related information includes any type of Taxes, corresponding Monetary Values, Total Charges with Taxes and disclaimers (if applicable) would be returned in response. If present, any taxes that may be applicable to a shipment would be returned in response. If this indicator is requested with NegotiatedRatesIndicator, Tax related information, if applicable, would be returned only for Negotiated Rates and not for Published Rates.
  */
  TaxInformationIndicator?:                   string;
  /**
   * PromotionalDiscountInformation container. This container contains discount information that the customer wants to request each time while placing a shipment.
  */
  PromotionalDiscountInformation?:            PromotionalDiscountInformation;
  /**
   * Container for requesting Time In Transit Information. Required to view time in transit information. Required to view any time in transit information.
  */
  DeliveryTimeInformation?:                   DeliveryTimeInformation;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. MasterCartonIndicator is an indicator and presence implies that shipment is Master Carton type. If present, the shipment will be rated as a Master Carton Type. If this indicator is requested with NegotiatedRatesIndicator, rates would be returned only for Negotiated Rates and not for Published Rates.
  */
  MasterCartonInformation?:                   string;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. WWEShipmentIndicator is an indicator and presence implies that WWE service details requested for RequestOption=Shop or RequestOption=Shoptimeintransit RequestOption=Shop or RequestOption=Shoptimeintransit
  */
  WWEShipmentIndicator?:                      string;
}

export interface ShipmentIndicationType {
  Code:           ShipmentIndicationTypeCode;
  Description?:   string;
}

export enum ShipmentIndicationTypeCode {
  /**
   * Hold for Pickup at UPS Access Point
   * @example 01
  */
  CODE_01 = '01',
  /**
   * UPS Access Point™ Delivery
   * @example 02
  */
  CODE_02 = '02'
}

export interface Package {
  /**
   * Packaging Type Container.
  */
  PackagingType?:                   PackagingType;
  /**
   * Dimensions Container. This container is not applicable for GFP Rating request. Required for Heavy Goods service. Package Dimension will be ignored for Simple Rate
  */
  Dimensions?:                      Dimensions;
  /**
   * Package Dimensional Weight container. Values in this container are ignored when package dimensions are provided. Please visit ups.com for instructions on calculating this value. Only used for non-US/CA/PR shipments.
  */
  DimWeight?:                       DimWeight;
  /**
   * Package Weight Container. Required for an GFP Rating request. Otherwise optional. Required for Heavy Goods service. Package Weight will be ignored for Simple Rate
  */
  PackageWeight?:                   PackageWeight;
  /**
   * Commodity Container. Required only for GFP rating when FRSShipmentIndicator is requested.
  */
  Commodity?:                       Commodity;
  /**
   * This element does not require a value and if one is entered it will be ignored. If present, it indicates the shipment will be categorized as a Large Package.
  */
  LargePackageIndicator?:           string;
  /**
   * PackageServiceOptions container.
  */
  PackageServiceOptions?:           PackageServiceOptions;
  /**
   * A flag indicating if the packages require additional handling. True if AdditionalHandlingIndicator tag exists; false otherwise. Additional Handling indicator indicates it's a non-corrugated package. Empty Tag.
  */
  AdditionalHandlingIndicator?:     string;
  /**
   * SimpleRate Container
  */
  SimpleRate?:                      SimpleRate;
  /**
   * UPS Premier
  */
  UPSPremier?:                      UPSPremier;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. It indicates if packge is oversized. Applicable for UPS Worldwide Economy DDU service
  */
  OversizeIndicator?:               string;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. It indicates if packge is qualified for minimum billable weight. Applicable for UPS Worldwide Economy DDU service
  */
  MinimumBillableWeightIndicator?:  string;
}

export interface Dimensions {
  UnitOfMeasurement: UnitOfMeasurement<DimensionUnitOfMeasurementCode>;
  Length:            string; 
  Width:             string;
  Height:            string;
}

export interface Service {
  Code:        ServiceCode;
  Description: string;
}

export interface PackagingType {
  Code:        PackagingTypeCode;
  Description: string;
}

export enum ServiceCode {
  /**
   * Next Day Air
   * @example 01
  */
  DOMESTIC_NEXT_DAY_AIR = '01',
  /**
   * 2nd Day Air
   * @example 02
  */
  DOMESTIC_2ND_DAY_AIR = '02',
  /**
   * Ground
   * @example 03
  */
  DOMESTIC_GROUND = '03',
  /**
   * 3 Day Select
   * @example 12
  */
  DOMESTIC_THREE_DAY_SELECT = '12',
  /**
   * Next Day Air Saver
   * @example 13
  */
  DOMESTIC_NEXT_DAY_AIR_SAVER = '13',
  /**
   * UPS Next Day Air Early
   * @example 14
  */
  DOMESTIC_NEXT_DAY_AIR_EARLY = '14',
  /**
   * 2nd Day Air A.M.
   * @example 59
  */
  DOMESTIC_2ND_DAY_AIR_AM = '59',
  /**
   * UPS Heavy Goods
   * @example 75
  */
  DOMESTIC_HEAVY_GOODS = '75',
  /**
   * Worldwide Express
   * @example 07
  */
  WORLDWIDE_EXPRESS = '07',
  /**
   * Worldwide Expedited
   * @example 08
  */
  WORLDWIDE_EXPEDITED = '08',
  /**
   * Standard
   * @example 11
  */
  WORLDWIDE_STANDARD = '11',
  /**
   * Worldwide Express Plus
   * @example 54
  */
  WORLDWIDE_EXPRESS_PLUS = '54',
  /**
   * Saver
   * @example 65
  */
  WORLDWIDE_SAVER = '65',
  /**
   * UPS Worldwide Express Freight
   * @example 96
  */
  WORLDWIDE_EXPRESS_FREIGHT = '96',
  /**
   * UPS Worldwide Express Freight Midday
   * @example 71
  */
  WORLDWIDE_EXPRESS_FREIGHT_MIDDAY = '71',
}

export enum PackagingTypeCode {
  /**
   * Unknown
   * @example 00
  */
  UNKNOWN = '00',
  /**
   * UPS Letter
   * @example 01
  */
  UPS_LETTER = '01',
  /**
   * Package
   * @example 02
  */
  PACKAGE = '02',
  /**
   * Tube
   * @example 03
  */
  TUBE = '03',
  /**
   * Pak
   * @example 04
  */
  PAK = '04',
  /**
   * Express Box
   * @example 21
  */
  EXPRESS_BOX = '21',
  /**
   * 25KG Box
   * @example 24
  */
  KG_BOX_25 = '24',
  /**
   * 10KG Box
   * @example 25
  */
  KG_BOX_10 = '25',
  /**
   * Pallet
   * @example 30
  */
  PALLET = '30',
  /**
   * Small Express Box
   * @example 2a
  */
  SMALL_EXPRESS_BOX = '2a',
  /**
   * Medium Express Box
   * @example 2b
  */
  MEDIUM_EXPRESS_BOX = '2b',
  /**
   * Large Express Box
   * @example 2c
  */
  LARGE_EXPRESS_BOX = '2c'
}

export interface PackageWeight {
  /**
   * UnitOfMeasurement Container.
  */
  UnitOfMeasurement:    UnitOfMeasurement<WeightUnitOfMeasurementCode>;
  /**
   * Actual package weight. Weight accepted for letters/envelopes.
   * string [ 1 .. 6 ] characters <= 1
  */
  Weight:               string;
}

export interface PaymentDetails {
  ShipmentCharge:           ShipmentCharge[];
  SplitDutyVATIndicator?:   string;
}

export interface ShipmentCharge {
  Type:                           string;
  BillShipper?:                   BillShipper;
  BillReceiver?:                  BillReceiver;
  BillThirdParty?:                BillThirdParty;
  ConsigneeBilledIndicator?:      string;
}

export interface BillShipper {
  AccountNumber: string;
}

export interface BillReceiver {
  AccountNumber: string;
  Address?:      BillReceiverAddress;
}

export interface BillReceiverAddress {
  PostalCode?:    string;
}

export interface BillThirdParty {
  AccountNumber: string;
  Address?:      BillThirdPartyAddress;
}

export interface BillThirdPartyAddress {
  CountryCode:            string;
  AddressLine?:           string[];
  City?:                  string;
  StateProvinceCode?:     string;
  PostalCode?:            string;
}

export interface ShipTo {
  /**
   * Destination attention name or company name. Length is not validated.
  */
  Name?:   string;
  /**
   * Destination attention name. Length is not validated.
  */
  AttentionName?: string;
  /**
   * Address Container.
  */
  Address: ShipToAddress;
}

export interface ShipFrop {
  /**
   * Origin attention name or company name. Length is not validated.
  */
  Name?:              string;
  /**
   * Origin attention name. Length is not validated.
  */
  AttentionName?:     string;
  /**
   * Address container for Ship From. Address Container
  */
  Address:            ShipperAddress;
}

export interface Shipper {
  /**
   * Shipper's name or company name. Length is not validated.
  */
  Name?:              string;
  /**
   * Shipper's attention name. Length is not validated.
  */
  AttentionName?:     string;
  /**
   * Shipper's UPS account number. A valid account number is required to receive negotiated rates. Optional otherwise. Cannot be present when requesting UserLevelDiscount.
  */
  ShipperNumber?:     string;
  /**
   * Address Container. If the ShipFrom container is not present then this address will be used as the ShipFrom. If this address is used as the ShipFrom, the shipment will be rated from this origin address.
  */
  Address:            ShipperAddress;
}

export interface ShipperAddress {
  /**
   * Shipper's street address including name and number (when applicable). Maximum Occurrence should be three. Length is not validated.
  */
  AddressLine:          string[];
  /**
   * Shipper's city. Required if country or territory does not utilize postal codes. Length is not validated.
  */
  City?:                string;
  /**
   * Shipper's state code. Length is not validated.
  */
  StateProvinceCode?:   string;
  /**
   * Shipper's postal code. Length is not validated.
  */
  PostalCode?:          string;
  /**
   * Country or Territory code. Refer to the Supported Country or Territory Tables located in Appendix.
  */
  CountryCode:          string;
}

export interface ShipToAddress extends ShipperAddress {
  /**
   * Residential Address flag. This field is a flag to indicate if the destination is a residential location. True if ResidentialAddressIndicator tag exists; false otherwise. This element does not require a value and if one is entered it will be ignored.
   * * Note: When requesting TimeInTransit information, this indicator must be passed to determine if Three Day Select or Ground shipment is eligible for Saturday Delivery at no charge. If this indicator is not present, address will be considered as commercial. Empty Tag.
  */
  ResidentialAddressIndicator?:          string;
}

export interface PickupType {
  Code:           string;
  Description?:   string;
}

export interface CustomerClassification {
  Code:           string;
  Description?:   string;
}

export interface FRSPaymentInfromation {
  Type:           string;
  AccountNumber:  string;
  Address:        FRSPaymentInfromationAddress;
}

export interface FRSPaymentInfromationAddress {
  PostalCode?:    string;
  CountryCode:    string;
}

export interface FreightShipmentInformation {
  FreightDensityInfo?:          FreightDensityInfo;
  DensityEligibleIndicator?:    string;
}

export interface FreightDensityInfo {
  AdjustedHeightIndicator?:     string;
  AdjustedHeight?:              FreightDensityInfoAdjustedHeight;
  HandlingUnits:                FreightDensityInfoHandlingUnit[];
}

export interface FreightDensityInfoAdjustedHeight {
  Value:              string;
  UnitOfMeasurement:  FreightDensityInfoAdjustedHeightUnitOfMeasurement;
}

export interface FreightDensityInfoAdjustedHeightUnitOfMeasurement {
  Code:         string;
  Description:  string;
}

export interface FreightDensityInfoHandlingUnit {
  Quantity:   string;
  Type:       string;
  Dimensions: Dimensions;
}

export interface ShippingtotalWeight {
  UnitOfMeasurement: UnitOfMeasurement;
  Weight:            string;
}

export interface UnitOfMeasurement<T = DimensionUnitOfMeasurementCode | WeightUnitOfMeasurementCode> {
  Code:         T;
  Description:  string;
}

export enum DimensionUnitOfMeasurementCode {
  IN = 'IN',
  CM = 'CM'
}

export enum WeightUnitOfMeasurementCode {
  LBS = 'LBS',
  KGS = 'KGS',
  /**
   * Unit of Measurement "OZS" is the only valid UOM for Worldwide Economy DDU Shipments.
  */
  OZS = 'OZS'
}

export interface DimWeight {
  UnitOfMeasurement: UnitOfMeasurement<WeightUnitOfMeasurementCode>;
  Weight:            string;
}

export interface Commodity {
  FreightClass:           string;
  NMFC?:                  NMFC;
}

export interface NMFC {
  PrimeCode:      string;
  SubCode?:       string;
}

export interface PackageServiceOptions {
  /**
   * Delivery Confirmation Container. For a list of valid origin/destination countries or territories please refer to appendix. DeliveryConfirmation and COD are mutually exclusive.
  */
  DeliveryConfirmation?:    DeliveryConfirmation;
  /**
   * Access Point COD indicates Package COD is requested for a shipment. Valid only for : 01 - Hold For Pickup At UPS Access Point, Shipment Indication type. Package Access Point COD is valid only for shipment without return service from US/PR to US/PR and CA to CA. Not valid with (Package) COD.
  */
  AccessPointCOD:          AccessPointCOD;
  /**
   * COD Container. Indicates COD is requested. Valid for the following country or territory combinations: US/PR to US/PRCA to CACA to USNot allowed for CA to US for packages that are designated as Letters or Envelopes.
  */
  COD:                     COD;
  /**
   * Declared Value Container
  */
  DeclaredValue:           DeclaredValue;
  /**
   * Shipper Paid Declared Value Charge at Package level. Valid for UPS World Wide Express Freight shipments.
  */
  ShipperDeclaredValue?:    ShipperDeclaredValue;
  /**
   * The presence indicates that the package may be released by driver without a signature from the consignee. Empty Tag. Only available for US50/PR to US50/PR packages without return service.
  */
  ShipperReleaseIndicator: string;
  /**
   * Any value associated with this element will be ignored. If present, the package is rated for UPS Proactive Response and proactive package tracking.Contractual accessorial for health care companies to allow package monitoring throughout the UPS system. Shippers account needs to have valid contract for UPS Proactive Response.
  */
  ProactiveIndicator:      string;
  /**
   * Presence/Absence Indicator. Any value is ignored. If present, indicates that the package contains an item that needs refrigeration. Shippers account needs to have a valid contract for Refrigeration
  */
  RefrigerationIndicator:  string;
  /**
   * Insurance Accesorial. Only one type of insurance can exist at a time on the shipment. Valid for UPS World Wide Express Freight shipments.
  */
  Insurance:               Insurance;
  /**
   * The UPSPremiumCareIndicator indicates special handling is required for shipment having controlled substances. Empty Tag means indicator is present.
   * Valid only for Canada to Canada movements.
   * * Available for the following Return Services:
   * - Returns Exchange (available with a contract)
   * - Print Return Label
   * - Print and Mail
   * - Electronic Return Label
   * - Return Service Three Attempt
   * * Not available for packages with the following:
   *  Delivery Confirmation - Signature Required
   *  Delivery Confirmation - Adult Signature Required.
  */
  UPSPremiumCareIndicator: UPSPremiumCareIndicator;
  /**
   * Container to hold HazMat information. Applies only if SubVersion is greater than or equal to 1701.
  */
  HazMat:                  HazMat;
  /**
   * Container to hold Dry Ice information. Lane check will happen based on postal code/ city.
  */
  DryIce:                  DryIce;
}

export interface DeliveryConfirmation {
  /**
   * Type of delivery confirmation. Valid values: 1 - Unsupported 2 - Delivery Confirmation Signature Required 3 - Delivery Confirmation Adult Signature Required
  */
  DCISType: string;
}

export interface AccessPointCOD {
  /**
   * Access Point COD Currency Code. Required if Access Point COD container is present. UPS does not support all international currency codes. Refer to the appendix for a list of valid codes.
  */
  CurrencyCode: string;
  /**
   * Access Point COD Monetary Value. Required if Access Point COD container is present.
   * 8 digits prior to the decimal place and 2 after.
   * [ 2 .. 11 ] characters
  */
  MonetaryValue: string;
}

export interface COD {
  /**
   * COD Funds Code. Indicates the type of funds that will be used for the C.O.D. payment. For valid values, refer to Rating and Shipping COD Supported Countries or Territories in the Appendix.
  */
  CODFundsCode: string;
  /**
   * COD Amount Container.
  */
  CODAmount: CODAmount;
}

export interface CODAmount {
  /**
   * Currency Code. Required if a value for the COD amount exists in the MonetaryValue tag. Must match one of the IATA currency codes. UPS does not support all international currency codes. Refer to Currency Codes in the Appendix for a list of valid codes.
  */
  CurrencyCode: string;
  /**
   * The COD value for the package. Required if COD option is present. The maximum amount allowed is 50,000 USD.
  */
  MonetaryValue: string;
}

export interface DeclaredValue {
  /**
   * Currency Code. Required if a value for the declared value amount exists in the MonetaryValue tag. Must match one of the IATA currency codes. UPS does not support all international currency codes. Refer to Currency Codes in the Appendix for a list of valid codes.
  */
  CurrencyCode: string;
  /**
   * The monetary value for the declared value amount associated with the package. Max value of 5,000 USD for Local and 50,000 USD for Remote. Absolute maximum value is 21474836.47
  */
  MonetaryValue: string;
}

export interface ShipperDeclaredValue {
  /**
   * The IATA currency code associated with the amount for the package. UPS does not support all international currency codes. Refer to the appendix for a list of valid codes.
  */
  CurrencyCode: string;
  /**
   * The monetary value for the amount associated with the package.
  */
  MonetaryValue: string;
}

export interface Insurance {
  /**
   * Container to hold Basic Flexible Parcel Indicator information. Valid for UPS World Wide Express Freight shipments.
  */
  BasicFlexibleParcelIndicator: FlexibleParcelIndicator;
  /**
    * Container for Extended Flexible Parcel Indicator Valid for UPS World Wide Express Freight shipments.
  */
  ExtendedFlexibleParcelIndicator: FlexibleParcelIndicator;
  /**
    * Container to hold Time In Transit Flexible Parcel Indicator information. Valid for UPS World Wide Express Freight shipments.
  */
  TimeInTransitFlexibleParcelIndicator: FlexibleParcelIndicator;
}

export interface FlexibleParcelIndicator {
  /**
   * The IATA currency code associated with the amount for the package. UPS does not support all international currency codes. Refer to the appendix for a list of valid codes. Valid for UPS World Wide Express Freight shipments.
   */
  CurrencyCode: string;
  /**
   * The monetary value associated with the package. Valid for UPS World Wide Express Freight shipments.
  */
  MonetaryValue: string;
}

export enum UPSPremiumCareIndicator {
  EXPRSS_EARLY = 'UPS Express® Early',
  EXPRESS = 'UPS Express',
  EXPRESS_SAVER = 'UPS Express Saver',
  STANDARD = 'UPS Standard'
}

export interface HazMat {
  /**
   * Identifies the package containing Dangerous Goods. Required if SubVersion is greater than or equal to 1701.
  */
  PackageIdentifier:            string;
  /**
   * QValue is required when a HazMat shipment specifies AllPackedInOneIndicator and the regulation set for that shipment is IATA. Applies only if SubVersion is greater than or equal to 1701. Valid values are : 0.1; 0.2; 0.3; 0.4; 0.5; 0.6; 0.7; 0.8; 0.9; 1.0
  */
  QValue:                       string;
  /**
   * Presence/Absence Indicator. Any value is ignored. Presence indicates that shipment is overpack. Applies only if SubVersion is greater than or equal to 1701.
  */
  OverPackedIndicator:          string;
  /**
   * Presence/Absence Indicator. Any value is ignored. Indicates the hazmat shipment/package is all packed in one. Applies only if SubVersion is greater than or equal to 1701.
  */
  AllPackedInOneIndicator:      string;
  HazMatChemicaRecord?:         HazMatChemicaRecord[];
}

export interface HazMatChemicaRecord {
  /**
   * Identifies the Chemcial Record. Required if SubVersion is greater than or equal to 1701.
  */
  ChemicalRecordIdentifier?:            string;
  /**
   * This is the hazard class associated to the specified commodity. Required if CommodityRegulatedLevelCode is 'LQ' or 'FR' Applies only if SubVersion is greater than or equal to 1701.
  */
  ClassDivisionNumber?:                 string;
  /**
   * This is the ID number (UN/NA/ID) for the specified commodity. Required if CommodityRegulatedLevelCode = LR, LQ or FR and if the field applies to the material by regulation. UN/NA/ID Identification Number assigned to the specified regulated good. (Include the UN/NA/ID as part of the entry). Applies only if SubVersion is greater than or equal to 1701.
  */
  IDNumber?:                            string;
  /**
   * The method of transport by which a shipment is approved to move and the regulations associated with that method. Only required when the CommodityRegulatedLevelCode is FR or LQ.Valid values: 01 - Highway02 - Ground03 - Passenger Aircraft04 - Cargo Aircraft Only Applies only if SubVersion is greater than or equal to 1701. For multiple ChemicalRecords per package having different TransportationMode, TransportationMode of first ChemicalRecord would be considered for validating and rating the package. All TransportationMode except for '04' are general service offering. If any chemical record contains '04' as TransportationMode, ShipperNumber needs to be authorized to use '04' as TransportationMode.
  */
  TransportationMode:                   string;
  /**
   * The Regulatory set associated with every regulated shipment. It must be the same across the shipment. Valid values: ADR - For Europe to Europe Ground Movement CFR - For HazMat regulated by US Dept. of Transportation within the U.S. or ground shipments to Canada, IATA - For Worldwide Air movement TDG - For Canada to Canada ground movement or Canada to U.S. standard movement Applies only if SubVersion is greater than or equal to 1701. For multiple ChemicalRecords per package or multiple packages containing different RegulationSet, RegulationSet of first ChemicalRecord would be considered for validating and rating the entire shipment.
  */
  RegulationSet:                        string;
  /**
   * 24 Hour Emergency Phone Number of the shipper. Valid values for this field are (0) through (9) with trailing blanks. For numbers within the U.S., the layout is '1', area code, 7-digit number. For all other countries or territories the layout is country or territory code, area code, number. Applies only if SubVersion is greater than or equal to 1701.
  */
  EmergencyPhone?:                       string;
  /**
   * The emergency information, contact name and/or contact number, required to be communicated when a call is placed to the EmergencyPhoneNumber. The information is required if there is a value in the EmergencyPhoneNumber field above and the shipment is with a US50 or PR origin and/or destination and the RegulationSet is IATA. Applies only if SubVersion is greater than or equal to 1701.
  */
  EmergencyContact?:                     string;
  /**
   * Required if CommodityRegulatedLevelCode = LQ or FR and if the field applies to the material by regulation. If reportable quantity is met, 'RQ' should be entered. Applies only if SubVersion is greater than or equal to 1701.
  */
  ReportableQuantity?:                   string;
  /**
   * Required if CommodityRegulatedLevelCode = LQ or FR and if the field applies to the material by regulation. Secondary hazardous characteristics of a package. (There can be more than one – separate each with a comma). Applies only if SubVersion is greater than or equal to 1701.
  */
  SubRiskClass?:                         string;
  /**
   * This is the packing group category associated to the specified commodity. Required if CommodityRegulatedLevelCode = LQ or FR and if the field applies to the material by regulation. Must be shown in Roman Numerals.Valid values are:I, II,III,blank. Applies only if SubVersion is greater than or equal to 1701.
  */
  PackagingGroupType?:                   string;
  /**
   * Required if CommodityRegulatedLevelCode = LQ or FR. The numerical value of the mass capacity of the regulated good. Applies only if SubVersion is greater than or equal to 1701.
  */
  Quantity?:                             string;
  /**
   * Required if CommodityRegulatedLevelCode = LQ or FR. The unit of measure used for the mass capacity of the regulated good. For Example: ml, L, g, mg, kg, cylinder, pound, pint, quart, gallon, ounce etc. Applies only if SubVersion is greater than or equal to 1701.
  */
  UOM?:                                  string;
  /**
   * The packing instructions related to the chemical record. Required if CommodityRegulatedLevelCode = LQ or FR and if the field applies to the material by regulation. Applies only if SubVersion is greater than or equal to 1701.
  */
  PackingInstructionCode?:               string;
  /**
   * The Proper Shipping Name assigned by ADR, CFR or IATA. Required if CommodityRegulatedLevelCode = LR, LQ or FR. Applies only if SubVersion is greater than or equal to 1701.
  */
  ProperShippingName?:                   string;
  /**
   * The technical name (when required) for the specified commodity. Required if CommodityRegulatedLevelCode = LQ or FR and if the field applies to the material by regulation. Applies only if SubVersion is greater than or equal to 1701.
  */
  TechnicalName?:                        string;
  /**
   * Additional remarks or special provision information. Required if CommodityRegulatedLevelCode = LQ or FR and if the field applies to the material by regulation.
   * Additional information that may be required by regulation about a hazardous material, such as, "Limited Quantity", DOT-SP numbers, EX numbers. Applies only if SubVersion is greater than or equal to 1701.
  */
  AdditionalDescription?:                string;
  /**
   * The package type code identifying the type of packaging used for the commodity. (Ex: Fiberboard Box). Required if CommodityRegulatedLevelCode = LQ or FR. Applies only if SubVersion is greater than or equal to 1701.
  */
  PackagingType?:                        string;
  /**
   * Defines the type of label that is required on the package for the commodity. Not applicable if CommodityRegulatedLevelCode = LR or EQ. Applies only if SubVersion is greater than or equal to 1701.
  */
  HazardLabelRequired?:                  string;
  /**
   * The number of pieces of the specific commodity. Required if CommodityRegulatedLevelCode = LQ or FR.Valid values are 1 to 999. Applies only if SubVersion is greater than or equal to 1701.
  */
  PackagingTypeQuantity?:                string;
  /**
   * Indicates the type of commodity - Fully Regulated (FR), Limited Quantity (LQ), Excepted Quantity (EQ), Lightly Regulated (LR). Default value is FR.Valid values are LR, FR, LQ, EQ. Applies only if SubVersion is greater than or equal to 1701.
  */
  CommodityRegulatedLevelCode?:          string;
  /**
   * Transport Category.Valid values are 0 to 4. Applies only if SubVersion is greater than or equal to 1701.
  */
  TransportCategory?:                    string;
  /**
   * Defines what is restricted to pass through a tunnel. Applies only if SubVersion is greater than or equal to 1701.
  */
  TunnelRestrictionCode?:                string;

}

export interface DryIce {
  /**
   * Regulation set for DryIce Shipment. Valid values: CFR = For HazMat regulated by US Dept of Transportation within the U.S. or ground shipments to Canada,IATA = For Worldwide Air movement. The following values are valid: CFR and IATA.
  */ 
  RegulationSet?:                        string;
  /**
   * Container for Weight information for Dry Ice.
  */ 
  DryIceWeight?:                         DryIceWeight;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. Relevant only in CFR regulation set. If present it is used to designate the Dry Ice is for any medical use and rates are adjusted for DryIce weight more than 2.5 KGS or 5.5 LBS.
  */ 
  MedicalUseIndicator:                   string;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. Indicates a Dry Ice audit will be performed per the Regulation Set requirements. Empty tag means indicator is present.
  */ 
  AuditRequired?:                        string;
}

export interface DryIceWeight {
  UnitOfMeasurement:    UnitOfMeasurement<WeightUnitOfMeasurementCode>;
  Weight:               string;
}

export interface SimpleRate {
  /**
   * Simple Rate Package Size Valid values: XS - Extra Small S - Small M - Medium L - Large XL - Extra Large
   * @example XS
  */
  Code:              SimpleRateCode;
  /**
   * Simple Rate Package Size Description
  */
  Description?:      string;
}

export enum SimpleRateCode {
  XS = 'XS',
  S = 'S',
  M = 'M',
  L = 'L',
  XL = 'XL'
}

export interface UPSPremier {
  /**
   * UPS Premier Category Valid values are 01,02,03
   * - UPS Premier Silver (01)
   * - UPS Premier Gold (02)
   * - UPS Premier Platinum (03)
  */
  Category:           UPSPremierCategory;
}

export enum UPSPremierCategory {
  SILVER = '01',
  GOLD = '02',
  PLATINUM = '03'
}

export interface DeliveryTimeInformation {
  /**
   * CIf 04 is included, Worldwide Express Freight and UPS Worldwide Express Freight Midday services (if applicable) will be included in the response.
  */
  PackageBillType:              PackageBillType;
  /**
   * Pickup container.
  */
  Pickup?:                      DeliveryTimeInformationPickup;
  ReturnContractServices?:      ReturnContractService[];
}

export enum PackageBillType {
  DOCUMENT_ONLY = '02',
  NON_DOCUMENT = '03',
  WWEF_PALLET = '04',
  DOMESTIC_PALLET = '07'
}

export interface DeliveryTimeInformationPickup {
  /**
   * Shipment Date; The Pickup date is a Shipment Date and it is a required input field. The user is allowed to query up to 35 days into the past and 60 days into the future. Format: YYYYMMDD If a date is not provided, it will be defaulted to the current system date.
  */
  Date:             string;
  /**
   * Reflects the time the package is tendered to UPS for shipping (can be dropped off at UPS or picked up by UPS). Military Time Format HHMMSS or HHMM. Invalid pickup time will not be validated.
  */
  Time?:            string;
}

export interface ReturnContractService {
  /**
   * Return contract Service code. Valid Code "01" - Heavy Goods. If 01 will return Heavy Goods service transit times for a given origin and destination (if applicable) Invalid Code will be ignore.
   */
  Code:             string;
  /**
   * Return contract service Description
   */
  Description?:     string;
}

export interface PromotionalDiscountInformation {
  /**
   * Promotion Code. A discount that is applied to the user. Required if PromotionalDiscountInformation container is present.
  */
  PromoCode:             string;
  /**
   * Promotion Alias code Required if PromotionalDiscountInformation container is present.
  */
  PromoAliasCode:        string;
}

export interface InvoiceLineTotal {
  /**
   * Invoice Line Total Currency type. The Currency code should match the origin country's or territory's currency code, otherwise the currency code entered will be ignored. Note: UPS doesn't support all international currency codes. Please check the developer guides for Supported Currency codes.
  */
  CurrencyCode:         string;
  /**
   * Total amount of the invoice accompanying the shipment. Required when the InvoiceLineTotal container exists in the rate request. Valid values are from 1 to 99999999.
  */
  MonetaryValue:        string;
}

export interface ShipmentRatingOptions {
  /**
   * NegotiatedRatesIndicator - Required to display two types of discounts: 1) Bids or Account Based Rates2) Web/Promotional Discounts BidsAccount Based Rates: If the indicator is present, the Shipper is authorized, and the Rating API XML Request is configured to return Negotiated Rates, then Negotiated Rates should be returned in the response. Web/Promotional Discounts: If the indicator is present, the Shipper is authorized for Web/Promotional Discounts then Negotiated Rates should be returned in the response.
  */
  NegotiatedRatesIndicator?:           string;
  /**
   * FRS Indicator. The indicator is required to obtain rates for UPS Ground Freight Pricing (GFP). The account number must be enabled for GFP.
  */
  FRSShipmentIndicator?:               string;
  /**
   * RateChartIndicator - If present in a request, the response will contain a RateChart element.
  */
  RateChartIndicator?:                 string;
  /**
   * UserLevelDiscountIndicator - required to obtain rates for User Level Promotions. This is required to obtain User Level Discounts. There must also be no ShipperNumber in the Shipper container.
  */
  UserLevelDiscountIndicator?:         string;
  /**
   * This indicator applies for a third party (3P) / Freight collect (FC) shipment only. For 3P/FC shipment if the shipper wishes to request for the negotiated rates of the third party then this indicator should be included in the request. If authorized the 3P/FC negotiated rates will be applied to the shipment and rates will be returned in response.
  */
  TPFCNegotiatedRatesIndicator?:       string;
}

export interface ShippingServiceOptions {
  /**
   * A flag indicating if the shipment requires a GlobalCheckoutIndicator. True if GlobalCheckoutIndicator tag exists; false otherwise Empty Tag.
  */
  GlobalCheckoutIndicator?:                   string;
  /**
   * A flag indicating if the shipment requires a Saturday pickup. True if SaturdayPickupIndicator tag exists; false otherwise. Not available for GFP rating requests. Empty Tag.
  */
  SaturdayPickupIndicator?:                   string;
  /**
   * A flag indicating if a shipment must be delivered on a Saturday. True if SaturdayDeliveryIndicator tag exists; false otherwise Empty Tag.
  */
  SaturdayDeliveryIndicator?:                 string;
  /**
   * A flag indicating if a shipment must be delivered on a Sunday. True if SundayDeliveryIndicator tag exists; false otherwise Empty Tag.
  */
  SundayDeliveryIndicator?:                   string;
  /**
   * If we need diferent available services in response, this option is used for shop request option. SaturdayDeliveryIndicator/ SundayDeliveryIndicator will be ignored in that case. Valid Values:1- Weekday+Saturday services2- Weekday+Sunday services3- Weekday+Sat services+Sun services
  */
  AvailableServicesOption?:                   string;
  /**
   * Access Point COD indicates Shipment level Access Point COD is requested for a shipment. Valid only for "01 - Hold For Pickup At UPS Access Point" Shipment Indication type.
   * Shipment Access Point COD is valid only for countries or territories within E.U.
   * Not valid with (Shipment) COD.
   * Not available to shipment with return service.
  */
  AccessPointCOD?:                            AccessPointCOD;
  /**
   * Presence/Absence Indicator. Any value inside is ignored.
   * DeliverToAddresseeOnlyIndicator is shipper specified restriction that requires the addressee to be the one who takes final delivery of the "Hold For PickUp at UPS Access Point" package.
   * Presence of indicator means shipper restriction will apply to the shipment. Only valid for Shipment Indication type "01 - Hold For PickUp at UPS Access Point".
  */
  DeliverToAddresseeOnlyIndicator?:           string;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. Direct Delivery Only (DDO) accessorial in a request would ensure that delivery is made only to the Ship To address on the shipping label.
  */
  DirectDeliveryOnlyIndicator?:               DirectDeliveryOnlyIndicator;
  /**
   * If present, indicates C.O.D. is requested for the shipment. Shipment level C.O.D. is only available for EU origin countries or territories.C.O.D. shipments are only available for Shippers with Daily Pickup and Drop Shipping accounts.
  */
  COD?:                                       COD;
  /**
   * Delivery Confirmation Container. DeliveryConfirmation and C.O.D. are mutually exclusive. Refer to the Appendix for a list of valid origin-destination country or territory pairs associated with each confirmation type.
  */
  DeliveryConfirmation?:                      DeliveryConfirmation;
  /**
   * Return of Documents Indicator - If the flag is present, the shipper has requested the ReturnOfDocument accessorial be added to the shipment Valid for Poland to Poland shipment.
  */
  ReturnofDocumentIndicator?:                 string;
  /**
   * UPS carbon neutral indicator. Indicates the shipment will be rated as carbon neutral.
  */
  UPScarbonneutralIndicator?:                 string;
  /**
   * The empty tag in request indicates that customer would be using UPS prepared SED form. Valid for UPS World Wide Express Freight shipments.
  */
  CertificateOfOriginIndicator?:              string;
  /**
   * Shipment Service Pickup Options Container. Valid for UPS Worldwide Express Freight and UPS Worldwide Express Freight Midday shipments.
  */
  PickupOptions?:                             PickupOptions;
  /**
   * Shipment Service Delivery Options Container. Valid for UPS Worldwide Express Freight and UPS Worldwide Express Freight Midday shipments.
  */
  DeliveryOptions?:                           DeliveryOptions;
  /**
   * Restricted Articles container. Valid for UPS World Wide Express Freight shipments.
  */
  RestrictedArticles?:                        RestrictedArticles;
  /**
   * The empty tag in request indicates that customer would be using UPS prepared SED form. Valid for UPS World Wide Express Freight shipments.
  */
  SihpperExportDeclarationIndicator?:         string;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. CommercialInvoiceRemovalIndicator - empty tag means indicator is present. CommercialInvoiceRemovalIndicator allows a shipper to dictate that UPS remove the Commercial Invoice from the user's shipment before the shipment is delivered to the ultimate consignee.
  */
  CommercialInvoiceRemovalIndicator?:         string;
  /**
   * Container for type of Import Control shipments.
  */
  ImportControl?:                             ImportControl;
  /**
   * Container for type of Return Services.
  */
  ReturnService?:                             ReturnService;
  /**
   * Empty Tag means the indicator is present. This field is a flag to indicate if the receiver needs SDL rates in response. True if SDLShipmentIndicator tag exists; false otherwise. If present, the State Department License (SDL) rates will be returned in the response.This service requires that the account number is enabled for SDL.
  */
  SDLShipmentIndicator?:                      string;
  /**
   * For valid values, refer to Rating and Shipping COD Supported Countries or Territories in the Appendix.Presence/Absence Indicator. Any value inside is ignored. This field is a flag to indicate Package Release Code is requested for shipment.
   * This accessorial is only valid with ShipmentIndicationType '01' - Hold for Pickup at UPS Access Point™.
  */
  EPRAIndicator?:                             string;
  InsideDelivery?:                            InsideDelivery;
  /**
   * Presence/Absence Indicator. Any value inside is ignored. If present, indicates that the customer would like items disposed. Shippers account needs to have a valid contract for Heavy Goods Service.
  */
  ItemDisposalIndicator?:                     string;
}

export enum InsideDelivery {
  WHITE_GLOVE = '01',
  ROOM_OF_CHOICE = '02',
  /**
   * Installation Shippers account needs to have a valid contract for Heavy Goods Service.
  */
  INSTALLATION = '03'
}

export interface ReturnService {
  Code:         ReturnServiceCode;
  Description?: string;
}

export enum ReturnServiceCode {
  UPS_PRINT_AND_MAIL_RETURN_LABEL = '2',
  UPS_ONE_ATTEMPT_RETURN_LABEL = '3',
  UPS_THREE_ATTEMPT_RETURN_LABEL = '5',
  UPS_ELECTRONIC_RETURN_LABEL = '8',
  UPS_PRINT_RETURN_LABEL = '9',
  UPS_EXCHANGE_PRINT_RETURN_LABEL = '10',
  UPS_PACK_AND_COLLECT_SERVICE_1_ATTEMPT_BOX_1 = '11',
  UPS_PACK_AND_COLLECT_SERVICE_1_ATTEMPT_BOX_2 = '12',
  UPS_PACK_AND_COLLECT_SERVICE_1_ATTEMPT_BOX_3 = '13',
  UPS_PACK_AND_COLLECT_SERVICE_1_ATTEMPT_BOX_4 = '14',
  UPS_PACK_AND_COLLECT_SERVICE_1_ATTEMPT_BOX_5 = '15',
  UPS_PACK_AND_COLLECT_SERVICE_3_ATTEMPT_BOX_1 = '16',
  UPS_PACK_AND_COLLECT_SERVICE_3_ATTEMPT_BOX_2 = '17',
  UPS_PACK_AND_COLLECT_SERVICE_3_ATTEMPT_BOX_3 = '18',
  UPS_PACK_AND_COLLECT_SERVICE_3_ATTEMPT_BOX_4 = '19',
  UPS_PACK_AND_COLLECT_SERVICE_3_ATTEMPT_BOX_5 = '20'
}

export interface ImportControl {
  Code:             ImportControlCode;
  Description?:     string;
}

export enum ImportControlCode {
  IMPORT_CONTROL_PRINT_AND_MAIL = '01',
  IMPORT_CONTROL_ONE_ATTEMPT = '02',
  IMPORT_CONTROL_THREE_ATTEMPT = '03',
  IMPORT_CONTROL_ELECTRONIC_LABEL = '04',
  IMPORT_CONTROL_PRINT_LABEL = '05'
}

export interface RestrictedArticles {
  /**
   * Alcoholic Beverages Indicator. This field is a flag to indicate if the package has Alcohol. True if present; false otherwise. Valid for UPS World Wide Express Freight shipments.
  */
  AlcoholicBeveragesIndicator?:          string;
  /**
   * Diagnostic Specimens Indicator. This field is a flag to indicate if the package has Biological substances. True if present; false otherwise. Valid for UPS World Wide Express Freight shipments. Lane check will happen based on postal code/ city.
  */
  DiagnosticSpecimensIndicator?:         string;
  /**
   * Perishables Indicator. This field is a flag to indicate if the package has Perishables. True if present; false otherwise. Valid for UPS World Wide Express Freight shipments.
  */
  PerishablesIndicator?:                 string;
  /**
   * Plants Indicator. This field is a flag to indicate if the package has Plants. True if present; false otherwise. Valid for UPS World Wide Express Freight shipments.
  */
  PlantsIndicator?:                      string;
  /**
   * Seeds Indicator. This field is a flag to indicate if the package has Seeds. True if present; false otherwise. Valid for UPS World Wide Express Freight shipments.
  */
  SeedsIndicator?:                       string;
  /**
   * Special Exceptions Indicator. This field is a flag to indicate if the package has Special Exceptions Restricted Materials. True if present; false otherwise. Valid for UPS World Wide Express Freight shipments.
  */
  SpecialExceptionsIndicator?:           string;
  /**
   * Tobacco Indicator. This field is a flag to indicate if the package has Tobacco. True if present; false otherwise. Valid for UPS World Wide Express Freight shipments.
  */
  TobaccoIndicator?:                     string;
  /**
   * E-Cigarettes Indicator. This field is a flag to indicate if the package has E-Cigarettes. True if present; false otherwise. Valid for UPS World Wide Express Freight shipments.
  */
  ECigarettesIndicator?:                 string;
  /**
   * Hemp/CBD Indicator. This field is a flag to indicate if the package has Hemp/CBD. True if present; false otherwise. Valid for UPS World Wide Express Freight shipments.
  */
  HempCBDIndicator?:                     string;
}

export interface DeliveryOptions {
  /**
   * The presence of the tag LiftGateAtDeliveryIndicator indicates that the shipment requires a lift gate for delivery.
  */
  LiftGateAtDeliveryIndicator:           string;
  /**
   * The presence of the tag DropOffAtUPSFacilityIndicator indicates the package will be dropped at a UPS facility for shipment.
  */
  DropOffAtUPSFacilityIndicator:         string;
}

export interface PickupOptions {
  /**
   * The presence of the tag LiftGateAtPickupIndicator indicates that the shipment requires a lift gate for pickup.
  */
  LiftGateAtPickupIndicator:             string;
  /**
   * The presence of the tag HoldForPickupIndicator indicates that the user opted to hold the shipment at UPS location for pickup.
  */
  HoldForPickupIndicator:                string;
}

export enum DirectDeliveryOnlyIndicator {
  HOLD_FOR_PICKUP_AT_ACCESS_POINT = '01',
  ACCESS_POINT_DELIVERY = '02'
}

export interface AlternateDelivery {
  Name:             string;
  Address:          AlternateDeliveryAddress;
}

export interface AlternateDeliveryAddress extends ShipToAddress {
  /**
   * Presence/Absence Indicator. Any value inside is ignored.
   * This field is a flag to indicate if the Alternate Delivery location is a PO box location.
   * True if POBoxIndicator tag exists; false otherwise. Not valid with Shipment Indication Types:
   * - 01 - Hold for Pickup at UPS Access Point
   * - 02 - UPS Access Point™ Delivery
   */
  POBoxIndicator?:   string;
}

// ! Response Interfaces

export interface RatingResponse {
  RateResponse: RateResponse;
}

export interface RateResponse {
  Response:      Response;
  RatedShipment: RatedShipment | RatedShipment[];
}

export interface RatedShipment {
  Disclaimer:                      ResponseStatus[];
  Service:                         ResponseStatus;
  RateChart:                       string;
  RatedShipmentAlert:              ResponseStatus[];
  BillableWeightCalculationMethod: string;
  RatingMethod:                    string;
  BillingWeight:                   BillingWeight;
  TransportationCharges:           BaseServiceCharge;
  BaseServiceCharge:               BaseServiceCharge;
  ItemizedCharges:                 ItemizedCharge[];
  FRSShipmentData:                 FRSShipmentData;
  ServiceOptionsCharges:           BaseServiceCharge;
  TaxCharges:                      TaxCharge[];
  TotalCharges:                    BaseServiceCharge;
  TotalChargesWithTaxes:           BaseServiceCharge;
  NegotiatedRateCharges:           NegotiatedRateCharges;
  RatedPackage:                    RatedPackage[];
  TimeInTransit:                   TimeInTransit;
  GuaranteedDelivery:              GuaranteedDelivery;
  ScheduledDeliveryDate:           string;
  RoarRatedIndicator:              string;
}

export interface BaseServiceCharge {
  CurrencyCode:  string;
  MonetaryValue: string;
}

export interface BillingWeight {
  UnitOfMeasurement: ResponseStatus;
  Weight:            string;
}

export interface ResponseStatus {
  Code:             string;
  Description:      string;
}

export interface FRSShipmentData {
  TransportationCharges: TransportationCharges;
  FreightDensityRate?:   FreightDensityRate;
  HandlingUnits?:        HandlingUnit[];
}

export interface FreightDensityRate {
  Density:        string;
  TotalCubicFeet: string;
}

export interface HandlingUnit {
  Quantity:           string;
  Type:               ResponseStatus;
  Dimensions:         Dimensions;
  AdjustedHeight?:    AdjustedHeight;
}

export interface AdjustedHeight {
  Value:             string;
  UnitOfMeasurement: {
    Code:        string;
    Description: string;
  };
}

// export interface Dimensions {
//   UnitOfMeasurement: {
//     Code:         string;
//     Description:  string;
//   };
//   Length:            string;
//   Width:             string;
//   Height:            string;
// }

export interface TransportationCharges {
  GrossCharge:        BaseServiceCharge;
  DiscountAmount:     BaseServiceCharge;
  DiscountPercentage: string;
  NetCharge:          BaseServiceCharge;
}

export interface GuaranteedDelivery {
  BusinessDaysInTransit: string;
  DeliveryByTime:        string;
  ScheduledDeliveryDate: string;
}

export interface ItemizedCharge {
  Code:                   string;
  Description:            string;
  CurrencyCode:           string;
  MonetaryValue:          string;
  SubType:                string;
}

export interface NegotiatedRateCharges {
  ItemizedCharges:       ItemizedCharge[];
  TaxCharges:            TaxCharge[];
  TotalCharge:           BaseServiceCharge;
  TotalChargesWithTaxes: BaseServiceCharge;
}

export interface TaxCharge {
  Type:          string;
  MonetaryValue: string;
}

export interface RatedPackage {
  BaseServiceCharge:     BaseServiceCharge;
  TransportationCharges: BaseServiceCharge;
  ServiceOptionsCharges: BaseServiceCharge;
  TotalCharges:          BaseServiceCharge;
  Weight:                string;
  BillingWeight:         BillingWeight;
  Accessorial:           ResponseStatus[];
  ItemizedCharges:       ItemizedCharge[];
  NegotiatedCharges:     NegotiatedCharges;
  SimpleRate:            SimpleRate;
  RateModifier:          RateModifier[];
}

export interface NegotiatedCharges {
  ItemizedCharges: null[];
}

export interface RateModifier {
  ModifierType:           string;
  ModifierDesc:           string;
  Amount:                 string;
}

// export interface SimpleRate {
//   Code: string;
// }

export interface TimeInTransit {
  PickupDate:             string;
  DocumentsOnlyIndicator: string;
  PackageBillType:        string;
  ServiceSummary:         ServiceSummary;
  AutoDutyCode:           string;
  Disclaimer:             string;
}

export interface ServiceSummary {
  Service:                    Service;
  GuaranteedIndicator:        string;
  Disclaimer:                 string;
  EstimatedArrival:           EstimatedArrival;
  SaturdayDelivery:           string;
  SaturdayDeliveryDisclaimer: string;
  SundayDelivery:             string;
  SundayDeliveryDisclaimer:   string;
}

export interface EstimatedArrival {
  Arrival:               Arrival;
  BusinessDaysInTransit: string;
  Pickup:                Arrival;
  DayOfWeek:             string;
  CustomerCenterCutoff:  string;
  DelayCount:            string;
  HolidayCount:          string;
  RestDays:              string;
  TotalTransitDays:      string;
}

export interface Arrival {
  Date: string;
  Time: string;
}

export interface Service {
  Description: string;
}

export interface Response {
  ResponseStatus:       ResponseStatus;
  Alert:                ResponseStatus[];
  AlertDetail:          AlertDetail[];
  TransactionReference: TransactionReference;
}

export interface AlertDetail {
  Code:                    string;
  Description:             string;
  ElementLevelInformation: ElementLevelInformation;
}

export interface ElementLevelInformation {
  Level:             string;
  ElementIdentifier: ElementIdentifier[];
}

export interface ElementIdentifier {
  Code:  string;
  Value: string;
}

// export interface TransactionReference {
//   CustomerContext: string;
// }