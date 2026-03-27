import { reactExtension, Banner, BlockStack, useApi, useApplyAttributeChange, useTranslate, DatePicker, useDeliveryGroupListTarget, useAttributeValues, useShippingAddress, useSettings, useBuyerJourneyActiveStep, Choice, ChoiceList, DisabledDate, Icon, Heading, Text, useExtension, useApplyCartLinesChange, useCartLines } from "@shopify/ui-extensions-react/checkout";
import { BuyerJourneyActiveStep, CheckoutType, CountryCode, DeliveryOption, ItemsWeightResponse, ItemWeightResponse, Settings, CarrierServiceResponse } from "./Types";
import { CONFIG } from "./Config";
import { useEffect, useState, useMemo } from "react";

// Extension registration points
reactExtension("purchase.checkout.shipping-option-list.render-before", () => (
  <DeliveryFilterDatePicker />
));

reactExtension("purchase.checkout.shipping-option-list.render-after", () => (
  <DeliveryFilterFailSafe />
));

reactExtension("purchase.checkout.block.render", () => (
  <DeliveryFilterDatePicker />
));

/**
 * Formats a date to YYYY-MM-DD format
 * @param inputDate The date to format
 * @returns Formatted date string or null if invalid
 */
const formatDate = (inputDate: string | Date): string | null => {
  const date = new Date(inputDate);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  const resultDate = `${year}-${month}-${day}`;

  return resultDate === "NaN-NaN-NaN" ? null : resultDate;
};

/**
 * Validates if a delivery date is within acceptable range
 * @param deliveryDate Date string to validate
 * @returns boolean indicating if date is valid
 */
const isValidDeliveryDate = (deliveryDate: string): boolean => {
  const parsedDate = new Date(deliveryDate);
  if (parsedDate.toString() === 'Invalid Date') return false;

  const toCheckDate = parsedDate.getTime();
  const minAllowedDate = new Date(new Date().setDate(new Date().getDate() - 1)).getTime();
  const maxAllowedDate = new Date(new Date().setDate(new Date().getDate() + 30)).getTime();

  return toCheckDate >= minAllowedDate && toCheckDate <= maxAllowedDate;
};

/**
 * Main component for delivery date selection that decides which picker to render
 */
function DeliveryFilterDatePicker() {
  const extension = useExtension();
  const { to: activeStep } = useBuyerJourneyActiveStep();

  if (extension.target == 'purchase.checkout.block.render' && activeStep == BuyerJourneyActiveStep.SHOP_PAY) return;
  if (extension.target == 'purchase.checkout.shipping-option-list.render-before' && activeStep != BuyerJourneyActiveStep.SHOP_PAY) return;

  const { attributes, lines, shop, localization, query } = useApi();
  const settings: Partial<Settings> = useSettings();
  const shippingAddress = useShippingAddress();
  const applyAttributeChange = useApplyAttributeChange();
  const [deliveryDateAttribute, deliveryOptionAttribute, checkoutTypeAttribute, failSafeAttribute] = useAttributeValues([
    CONFIG.deliveryDateAttributeKey,
    CONFIG.deliveryOptionAttributeKey,
    CONFIG.checkoutTypeAttributeKey,
    CONFIG.failSafeAttributeKey,
  ]);

  const [carrierService, setCarrierService] = useState({
    data: null,
    target: null,
    loading: false
  });

  const rawDate = new Date();
  const date = formatDate(rawDate);
  const enableShippingOptions = (settings.shipping_options ?? CONFIG.shipping_options) === true;
  const extensionCarrierServiceUrl = new URL(settings.url ?? CONFIG.carrierServiceFallbackUrl);

  useEffect(() => {
    let handleDeliveryDate = false;

    let updateDeliveryOption = false;
    let targetDeliveryOption = deliveryOptionAttribute as DeliveryOption;

    if (!deliveryOptionAttribute && shippingAddress.countryCode === CountryCode.Us && enableShippingOptions && checkoutTypeAttribute === CheckoutType.FREE_OR_SCHEDULE) {
      targetDeliveryOption = DeliveryOption.FREE;
      updateDeliveryOption = true;
      handleDeliveryDate = true;
    } else if (deliveryOptionAttribute === DeliveryOption.FREE && checkoutTypeAttribute !== CheckoutType.FREE_OR_SCHEDULE) {
      targetDeliveryOption = DeliveryOption.SCHEDULE;
      updateDeliveryOption = true;
      handleDeliveryDate = true;
    } else if (deliveryOptionAttribute === DeliveryOption.FREE && shippingAddress.countryCode === CountryCode.Us && !enableShippingOptions) {
      targetDeliveryOption = DeliveryOption.SCHEDULE;
      updateDeliveryOption = true;
      handleDeliveryDate = true;
    }

    if (!handleDeliveryDate && ((!deliveryDateAttribute || !isValidDeliveryDate(deliveryDateAttribute)) || (carrierService.target != shippingAddress))) {
      handleDeliveryDate = true;
    }

    /**
     * Updates attributes based on determined changes
     */
    const updateAttributes = async () => {
      if (updateDeliveryOption && targetDeliveryOption !== deliveryOptionAttribute) await handleDeliveryOptionAttribute(targetDeliveryOption);
      if (handleDeliveryDate) await handleUndefinedDeliveryDateAttribute();
    };

    updateAttributes();
  }, [deliveryOptionAttribute, shippingAddress, checkoutTypeAttribute, deliveryDateAttribute]);

  /**
   * Fetches available delivery dates from carrier service
   */
  const handleUndefinedDeliveryDateAttribute = async () => {
    setCarrierService({ data: null, target: shippingAddress, loading: true });

    try {
      let enrichedItems = lines.current.filter(item => item.merchandise.requiresShipping);

      // ? Uncomment if you need to fetch merchandise weights
      // const itemsWeightPromise = async () => {
      //   if (!enrichedItems.length) return enrichedItems;

      //   const itemsWeightVariables = { ids: enrichedItems.map(item => item.merchandise.id) };
      //   const itemsWeightQuery = `
      //     query getProductVariants($ids: [ID!]!) {
      //       nodes(ids: $ids) {
      //         id
      //         ... on ProductVariant {
      //           weight
      //           weightUnit
      //         }
      //       }
      //     }
      //   `;

      //   const itemsWeightResponse = await query(itemsWeightQuery, { variables: itemsWeightVariables });
      //   if (itemsWeightResponse.data) {
      //     return (itemsWeightResponse.data as ItemsWeightResponse).nodes.map((item: ItemWeightResponse, index: number) => {
      //       return {
      //         ...enrichedItems[index],
      //         merchandiseWeight: {
      //           weight: item.weight,
      //           weightUnit: item.weightUnit,
      //         }
      //       };
      //     });
      //   }
      //   return enrichedItems;
      // };

      // const itemsWeightPromiseResult = itemsWeightPromise();
      // enrichedItems = await itemsWeightPromiseResult;

      const url = extensionCarrierServiceUrl.toString();
      const response = await fetch(url, {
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

      if (!response.ok) throw new Error('Error fetching data');

      const result = await response.json() as CarrierServiceResponse;

      const shouldReset = !(deliveryDateAttribute && isValidDeliveryDate(deliveryDateAttribute) && result.available_days.includes(deliveryDateAttribute));

      const getInitialSelectedDay = (): string => {
        if (!shouldReset && deliveryDateAttribute) {
          return deliveryDateAttribute;
        }

        if (settings.initial_selected_day === "Cheapest" && result.least_expensive_day) {
          return result.least_expensive_day;
        }

        return result.available_days.at(0) || date;
      };

      handleDeliveryDateAttribute(shouldReset, getInitialSelectedDay());
      setCarrierService({
        data: result.available_days,
        target: shippingAddress,
        loading: false
      });
    } catch (error) {
      console.error(error);
      setCarrierService({
        data: null,
        target: shippingAddress,
        loading: false
      });
      handleDeliveryDateAttribute(true);
    }
  };

  /**
   * Updates the delivery date attribute
   */
  const handleDeliveryDateAttribute = async (reset: boolean, passedDate?: string) => {
    if (reset || (!deliveryDateAttribute || !isValidDeliveryDate(deliveryDateAttribute))) {
      await applyAttributeChange({
        key: CONFIG.deliveryDateAttributeKey,
        type: "updateAttribute",
        value: passedDate ?? date
      });
    }
  };

  /**
   * Resets the delivery date attribute
   */
  const resetDeliveryDateAttribute = async () => {
    if (!deliveryDateAttribute) return;
    await applyAttributeChange({
      key: CONFIG.deliveryDateAttributeKey,
      type: "updateAttribute",
      value: '',
    });
  };

  /**
   * Updates the delivery option attribute
   */
  const handleDeliveryOptionAttribute = async (value: DeliveryOption) => {
    await applyAttributeChange({
      key: CONFIG.deliveryOptionAttributeKey,
      type: "updateAttribute",
      value: value,
    });
  };

  /**
   * Updates the selected date
   */
  const handleDateChange = async (date: string) => {
    if (date) {
      await applyAttributeChange({
        key: CONFIG.deliveryDateAttributeKey,
        type: "updateAttribute",
        value: date,
      });
    }
  };

  /**
   * Returns array of disabled dates for DatePicker
   */
  const getDisabledDates = useMemo((): DisabledDate[] => {
    const defaultDisabled: DisabledDate[] = [
      { end: formatDate(new Date((new Date()).setDate((new Date()).getDate() - 1))) },
      { start: formatDate(new Date((new Date()).setDate((new Date()).getDate() + 30))) }
    ];

    if (carrierService.data) {
      const enabledDates = carrierService.data as string[];
      const allDates = Array.from({ length: 30 }, (_, i) => {
        const date = new Date();
        date.setDate(date.getDate() + i);
        return formatDate(date);
      });

      const disabledDates = allDates.filter(date => !enabledDates.includes(date));
      defaultDisabled.push(...disabledDates);
    }

    return defaultDisabled;
  }, [carrierService.data]);

  // Decide which component to render based on country, checkout type, and shipping options setting
  if (checkoutTypeAttribute !== CheckoutType.PICKUP && shippingAddress.countryCode === CountryCode.Us && enableShippingOptions) {
    return (
      <USDeliveryDatePicker
        carrierService={carrierService}
        deliveryDateAttribute={deliveryDateAttribute}
        deliveryOptionAttribute={deliveryOptionAttribute}
        checkoutTypeAttribute={checkoutTypeAttribute}
        handleDateChange={handleDateChange}
        getDisabledDates={getDisabledDates}
        handleDeliveryOptionAttribute={handleDeliveryOptionAttribute}
        resetDeliveryDateAttribute={resetDeliveryDateAttribute}
        handleUndefinedDeliveryDateAttribute={handleUndefinedDeliveryDateAttribute}
        activeStep={activeStep}
      />
    );
  }

  return (
    <DefaultDeliveryDatePicker
      carrierService={carrierService}
      deliveryDateAttribute={deliveryDateAttribute}
      handleDateChange={handleDateChange}
      getDisabledDates={getDisabledDates}
      shippingAddress={shippingAddress}
      checkoutTypeAttribute={checkoutTypeAttribute}
      handleUndefinedDeliveryDateAttribute={handleUndefinedDeliveryDateAttribute}
      activeStep={activeStep}
    />
  );
}

/**
 * Component that renders delivery options specifically for US customers
 */
function USDeliveryDatePicker({
  carrierService,
  deliveryDateAttribute,
  deliveryOptionAttribute,
  checkoutTypeAttribute,
  handleDateChange,
  getDisabledDates,
  handleDeliveryOptionAttribute,
  resetDeliveryDateAttribute,
  handleUndefinedDeliveryDateAttribute,
  activeStep
}) {
  const translate = useTranslate();

  /**
   * Handles changes to the delivery option selection
   * @param value - The selected delivery option
   */
  const handleDeliveryOptionChange = async (value: DeliveryOption) => {
    if (value === DeliveryOption.FREE) {
      if (checkoutTypeAttribute === CheckoutType.FREE_OR_SCHEDULE) {
        // await resetDeliveryDateAttribute();
        await handleDeliveryOptionAttribute(DeliveryOption.FREE);
      } else {
        if (!deliveryDateAttribute || !isValidDeliveryDate(deliveryDateAttribute)) {
          await handleUndefinedDeliveryDateAttribute();
        }
        await handleDeliveryOptionAttribute(DeliveryOption.SCHEDULE);
      }
    } else if (value === DeliveryOption.SCHEDULE) {
      if (!deliveryDateAttribute || !isValidDeliveryDate(deliveryDateAttribute)) {
        await handleUndefinedDeliveryDateAttribute();
      }
      await handleDeliveryOptionAttribute(DeliveryOption.SCHEDULE);
    }
  };

  /**
   * Renders the appropriate heading based on the active step
   * @returns BlockStack component with appropriate heading
   */
  const renderHeading = () => {
    if (activeStep === BuyerJourneyActiveStep.SHOP_PAY) {
      return (
        <BlockStack spacing="none">
          <Text size="small" appearance="subdued">{translate("deliveryOptions.title")}</Text>
          <Text size="small" appearance="subdued">{translate("deliveryOptions.subtitle")}</Text>
        </BlockStack>
      );
    }

    return (
      <BlockStack>
        <Heading level={1}>{translate("deliveryOptions.title")}</Heading>
        <Text size="medium" appearance="subdued">{translate("deliveryOptions.subtitle")}</Text>
      </BlockStack>
    );
  };

  /**
   * Renders the free shipping option choice
   * @returns Choice component for free shipping option
   */
  const renderFreeDeliveryOption = () => (
    <Choice
      secondaryContent={<Icon source="truck" />}
      id={DeliveryOption.FREE}
    >
      <BlockStack spacing="none">
        <Text size="medium" emphasis="bold">{translate("deliveryOptions.options.free.title")}</Text>
        <Text size="base" appearance="subdued">{translate("deliveryOptions.options.free.subtitle")}</Text>
        <Text size="small" appearance="subdued">{translate("deliveryOptions.options.free.information")}</Text>
      </BlockStack>
    </Choice>
  );

  /**
   * Renders the scheduled delivery option choice
   * @returns Choice component for scheduled delivery option
   */
  const renderScheduledDeliveryOption = () => (
    <Choice
      secondaryContent={<Icon source="calendar" />}
      id={DeliveryOption.SCHEDULE}
      details={deliveryOptionAttribute === DeliveryOption.SCHEDULE && (
        <DatePicker
          selected={deliveryDateAttribute}
          onChange={handleDateChange}
          disabled={getDisabledDates}
        />
      )}
    >
      <BlockStack spacing="none">
        <Text size="medium" emphasis="bold">{translate("deliveryOptions.options.scheduled.title")}</Text>
        <Text size="base" appearance="subdued">{translate("deliveryOptions.options.scheduled.subtitle")}</Text>
        <Text size="small" appearance="subdued">{translate("deliveryOptions.options.scheduled.information")}</Text>
      </BlockStack>
    </Choice>
  );

  // if (carrierService.loading) {
  //   return <USDeliveryDatePickerLoading translate={translate} activeStep={activeStep} />;
  // }

  return (
    <BlockStack>
      {renderHeading()}

      <ChoiceList
        name="delivery-option"
        variant="group"
        value={deliveryOptionAttribute}
        onChange={handleDeliveryOptionChange}
      >
        {renderFreeDeliveryOption()}
        {renderScheduledDeliveryOption()}
      </ChoiceList>
    </BlockStack>
  );
}

/**
 * Component that renders delivery options for non-US countries
 */
function DefaultDeliveryDatePicker({
  carrierService,
  deliveryDateAttribute,
  handleDateChange,
  getDisabledDates,
  shippingAddress,
  checkoutTypeAttribute,
  handleUndefinedDeliveryDateAttribute,
  activeStep
}) {
  const translate = useTranslate();

  // useEffect(() => {
  //   if (!deliveryDateAttribute || !isValidDeliveryDate(deliveryDateAttribute)) {
  //     handleUndefinedDeliveryDateAttribute();
  //   }
  // }, []);

  /**
   * Banner component for Canadian customers
   * @returns Banner component with Canadian-specific messaging
   */
  const BannerForCA = () => (
    <Banner title={translate("banner.ca.title")} status="info">
      {translate("banner.ca.description")}
    </Banner>
  );

  return (
    <BlockStack>
      {activeStep === BuyerJourneyActiveStep.SHOP_PAY ?
        <Text size="small" appearance="subdued">{translate(`default.${checkoutTypeAttribute === CheckoutType.PICKUP ? 'pickup' : 'delivery'}.title`)}</Text> :
        <Heading level={1}>{translate(`default.${checkoutTypeAttribute === CheckoutType.PICKUP ? 'pickup' : 'delivery'}.title`)}</Heading>
      }
      <BlockStack border="base" padding="tight">
        {shippingAddress.countryCode === "CA" && <BannerForCA />}
        <DatePicker
          selected={deliveryDateAttribute}
          onChange={handleDateChange}
          disabled={getDisabledDates}
        />
      </BlockStack>
    </BlockStack>
  );
}

/**
 * Component to handle fallback delivery options
 */
function DeliveryFilterFailSafe() {
  const deliveryGroupList = useDeliveryGroupListTarget();
  const applyAttributeChange = useApplyAttributeChange();
  const [failSafeAttribute] = useAttributeValues([CONFIG.failSafeAttributeKey]);

  const optionNotAvailableExists = deliveryGroupList?.deliveryGroups.some(
    group => group.deliveryOptions.some(option => option.code === '0_NOTAVAILABLE')
  );

  const optionBackupExists = deliveryGroupList?.deliveryGroups.some(
    group => group.deliveryOptions.some(option => option.code === 'backup_rate')
  );

  useEffect(() => {
    const shouldDisableCalendar = optionNotAvailableExists || optionBackupExists;
    if ((shouldDisableCalendar && failSafeAttribute !== "DISABLED_CALENDAR") ||
      (!shouldDisableCalendar && failSafeAttribute === "DISABLED_CALENDAR")) {
      applyAttributeChange({
        key: CONFIG.failSafeAttributeKey,
        type: "updateAttribute",
        value: shouldDisableCalendar ? "DISABLED_CALENDAR" : undefined
      });
    }
  }, [optionNotAvailableExists, optionBackupExists, failSafeAttribute, applyAttributeChange]);

  return null;
}