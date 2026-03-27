import {
  reactExtension,
  Banner,
  BlockStack,
  useApi,
  useApplyAttributeChange,
  useTranslate,
  DatePicker,
  useDeliveryGroupListTarget,
  useAttributeValues,
  useShippingAddress,
  useSettings
} from "@shopify/ui-extensions-react/checkout";
import { DeliveryGroupList, DisabledDate } from "@shopify/ui-extensions/checkout";
import { useEffect, useState } from "react";
import { ItemsWeightResponse, ItemWeightResponse, Settings } from "./Types";

export default reactExtension("purchase.checkout.shipping-option-list.render-before", () => (
  <Extension />
));

const formatDate = (inputDate: string | Date): string | null => {
  const date = new Date(inputDate);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  const resultDate = `${year}-${month}-${day}`;

  if(resultDate === "NaN-NaN-NaN") return null;
  return resultDate;
};

const isValidDeliveryDate = (deliveryDate: string) => {
  const parsedDate = new Date(deliveryDate);
  if(parsedDate.toString() === 'Invalid Date') return false;

  const toCheckDate = parsedDate.getTime();
  const minAllowedDate = new Date(new Date().setDate(new Date().getDate() - 1)).getTime();
  const maxAllowedDate = new Date(new Date().setDate(new Date().getDate() + 30)).getTime();

  if(toCheckDate < minAllowedDate || toCheckDate > maxAllowedDate) return false;
  return true;
}

function Extension() {
  const shippingAddress = useShippingAddress();
  const rawDate = new Date();
  const date = formatDate(rawDate);
  const settings: Partial<Settings> = useSettings();
  const attributeKey = "__TMR_APP_DELIVERY_DATE";
  // [x] Update the URL in the checkout extension
  const extentionCarrierServiceUrl= new URL(settings.url ?? "https://teach-milton-dsl-eva.trycloudflare.com/carrier-service-v2");
  const translate = useTranslate();
  const [carrierService, setCarrierService] = useState({data: null, loading: true, error: null});
  const { attributes, lines, localization, shop, query } = useApi();
  const attribueValues = useAttributeValues([attributeKey]);
  const attribute_date= attribueValues.at(0);

  const deliveryGroupList = useDeliveryGroupListTarget();
  const applyAttributeChange = useApplyAttributeChange();

  useEffect(() => {
    // Sets the initial date to today if the attribute is not defined.
    const handleUndefinedAttribute = async () => {
      setCarrierService({ data: null, loading: true, error: null });

      try {
        let enrichedItems= lines.current.filter(item=> item.merchandise.requiresShipping);
        if(!enrichedItems.length) return

        const itemsWeightVariables = { ids: enrichedItems.map(item => item.merchandise.id) };
        const itemsWeightQuery = `
          query getProductVariants($ids: [ID!]!) {
            nodes(ids: $ids) {
              id
              ... on ProductVariant {
                weight
                weightUnit
              }
            }
          }
        `;

        const itemsWeightResponse = await query(itemsWeightQuery, { variables: itemsWeightVariables });
        if (itemsWeightResponse.data) enrichedItems = (itemsWeightResponse.data as ItemsWeightResponse).nodes.map((item: ItemWeightResponse, index: number) => {
          return {
            ...enrichedItems[index],
            merchandiseWeight: {
              weight: item.weight,
              weightUnit: item.weightUnit,
            }
          };
        });


        const response = await fetch(extentionCarrierServiceUrl.toString(), {
          method: 'POST',
          headers: {
            'X-Shopify-Shop-Domain': shop.myshopifyDomain,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            isExtension: true,
            attributes: attributes.current,
            rate: {
              shippingAddress: shippingAddress,
              lines: enrichedItems,
              currency: localization.currency.current.isoCode,
              locale: localization.language.current.isoCode
            },
          })
        });

        if (!response.ok) console.error('Error fetching data', response);
        const result = await response.json();
        let reset = true;
        if(attribute_date && isValidDeliveryDate(attribute_date) && result?.includes(attribute_date)) reset = false;
        handleAttribute(reset, result?.at(0));
        setCarrierService({ data: result, loading: false, error: null });
      } catch (err) {
        setCarrierService({ data: null, loading: false, error: err.message });
        handleAttribute(true);
        console.error(err);
      }
    }

    const handleAttribute = async (reset: boolean, passedDate?: string) => {
      if(reset || (!attribute_date || !isValidDeliveryDate(attribute_date))){
        await applyAttributeChange({
          key: attributeKey,
          type: "updateAttribute",
          value: passedDate ?? date
        });
      }
    };

    handleUndefinedAttribute();
  }, [shippingAddress]);

  const handleDateChange = async (date: string) => {
    // Sets the attribute to the selected date. onChange event for the date picker.
    if(date) await applyAttributeChange({
      key: attributeKey,
      type: "updateAttribute",
      value: date,
    });
  }

  const getDisabledDates = (): DisabledDate[] => {
    // Generates a list of disabled dates based on the carrier service data.
    const defaultDisabled: DisabledDate[]= [{ end: formatDate(new Date((new Date()).setDate((new Date()).getDate() - 1)))},{ start: formatDate(new Date((new Date()).setDate((new Date()).getDate() + 30)))}];
    if(carrierService.data){
      const enabledDates = carrierService.data as string[];
      if(!enabledDates.length) return defaultDisabled;

      const allDates = Array.from({length: 30}, (_, i) => {
        const date = new Date();
        date.setDate(date.getDate() + i);
        return formatDate(date);
      });

      const disabledDates = allDates.filter(date => !enabledDates.includes(date));
      defaultDisabled.push(...disabledDates);
    }

    return defaultDisabled;
  }

  const BannerForCA = ({deliveryGroupList}: {deliveryGroupList: DeliveryGroupList}) => {
    if(!deliveryGroupList) return null;
    if(deliveryGroupList.deliveryGroups.find(deliveryGroup => deliveryGroup.deliveryOptions.find(deliveryOption => deliveryOption.code === '0_NOTAVAILABLE'))) return null;

    return (
      <Banner title="Delivery Date" status="info">
        {translate("deliveryDateDisclaimer")}
      </Banner>
    );
  }

  if(!shippingAddress.address1) return null;
  return (
    <BlockStack border={"dotted"} padding={"tight"}>
      {shippingAddress.countryCode == "CA" && <BannerForCA deliveryGroupList={deliveryGroupList} />}

      <DatePicker
        selected={attribute_date}
        onChange={handleDateChange}
        disabled={getDisabledDates()}
      />
    </BlockStack>
  );
}