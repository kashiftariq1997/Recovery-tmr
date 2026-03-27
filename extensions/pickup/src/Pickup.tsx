import {
  reactExtension,
  Checkbox,
  useTranslate,
  useApplyShippingAddressChange,
  useShippingAddress,
  Text,
  BlockLayout,
  useApplyAttributeChange,
  useAttributeValues
} from "@shopify/ui-extensions-react/checkout";
import { useEffect, useState } from "react";
import { CountryCode as CheckoutCountryCode, ShippingAddress } from "@shopify/ui-extensions/checkout";
import { CountryCode, CheckoutType } from "./Types";
import { pickups } from "./Config";

const CONFIG = {
  checkoutTypeAttributeKey: "__TMR_APP_CHECKOUT_TYPE"
};

reactExtension("purchase.checkout.delivery-address.render-before", () => (
  <Pickup />
));

reactExtension("purchase.checkout.contact.render-after", () => (
  <Pickup />
));

function Pickup() {
  const translate = useTranslate();
  const shippingAddress = useShippingAddress();
  const applyShippingAddressChange = useApplyShippingAddressChange();
  const applyAttributeChange = useApplyAttributeChange();

  const [checkoutType] = useAttributeValues([CONFIG.checkoutTypeAttributeKey]);
  const [isPickupSelected, setIsPickupSelected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const isPickupAddress = (shippingAddress: ShippingAddress, targetPickupAddress: any): boolean => {
    return (
      shippingAddress.address1 === targetPickupAddress.address1 &&
      (!shippingAddress.address2 || shippingAddress.address2 === targetPickupAddress.address2) &&
      shippingAddress.city === targetPickupAddress.city &&
      shippingAddress.provinceCode === targetPickupAddress.provinceCode &&
      shippingAddress.zip === targetPickupAddress.zip
    );
  };

  useEffect(() => {
    if (!shippingAddress) return;
    let newCheckoutType: CheckoutType;
    const targetPickupAddress = pickups[shippingAddress.countryCode as CountryCode];
    if (targetPickupAddress && isPickupAddress(shippingAddress, targetPickupAddress)) {
      setIsPickupSelected(true);
      newCheckoutType = CheckoutType.PICKUP;
    } else {
      setIsPickupSelected(false);

      newCheckoutType = shippingAddress.countryCode === CountryCode.Us
        ? CheckoutType.FREE_OR_SCHEDULE
        : CheckoutType.STANDARD;
    }

    if (checkoutType !== newCheckoutType || checkoutType === undefined) {
      updateCheckoutType(newCheckoutType);
    }
  }, [shippingAddress, checkoutType]);

  const updateCheckoutType = async (value: CheckoutType) => {
    try {
      await applyAttributeChange({
        key: CONFIG.checkoutTypeAttributeKey,
        type: "updateAttribute",
        value: value
      });
    } catch (err) {
      console.error("Failed to update checkout type:", err);
    }
  };

  const getCorrectCheckoutType = (address: ShippingAddress, isPickup: boolean): CheckoutType => {
    if (isPickup) {
      return CheckoutType.PICKUP;
    } else {
      return address.countryCode === CountryCode.Us
        ? CheckoutType.FREE_OR_SCHEDULE
        : CheckoutType.STANDARD;
    }
  };

  const onCheckboxChange = async () => {
    if (!shippingAddress || !applyShippingAddressChange) return;

    setIsLoading(true);

    try {
      if (isPickupSelected) {
        await applyShippingAddressChange({
          type: "updateShippingAddress",
          address: {
            ...shippingAddress,
            address1: undefined,
            address2: undefined,
            city: undefined,
            zip: undefined,
            provinceCode: undefined
          }
        });
        setIsPickupSelected(false);

        const newCheckoutType = getCorrectCheckoutType(shippingAddress, false);
        await updateCheckoutType(newCheckoutType);
      } else {
        const targetPickupAddress = pickups[shippingAddress.countryCode as CountryCode];
        if (!targetPickupAddress) {
          throw new Error("Pickup location not available for this country");
        }

        await applyShippingAddressChange({
          type: "updateShippingAddress",
          address: {
            ...targetPickupAddress,
            countryCode: targetPickupAddress.countryCode as CheckoutCountryCode,
            firstName: shippingAddress.firstName,
            lastName: shippingAddress.lastName,
            phone: shippingAddress.phone,
            company: shippingAddress.company
          }
        });
        setIsPickupSelected(true);

        await updateCheckoutType(CheckoutType.PICKUP);
      }
    } catch (err) {
      console.error("Failed to update shipping address:", err);

      if (shippingAddress) {
        const fallbackCheckoutType = getCorrectCheckoutType(shippingAddress, isPickupSelected);
        await updateCheckoutType(fallbackCheckoutType);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const isPickupEligible = (shippingAddress: ShippingAddress) => {
    return [CountryCode.Us, CountryCode.Hu].includes((shippingAddress.countryCode as CountryCode));
  };

  if (!shippingAddress || !isPickupEligible(shippingAddress)) return null;

  const targetPickupAddress = pickups[shippingAddress.countryCode as CountryCode];
  if (!targetPickupAddress) return null;

  return (
    <Checkbox
      onChange={onCheckboxChange}
      checked={isPickupSelected}
      disabled={isLoading}
      accessibilityLabel={translate('pickUpHeader')}
    >
      <BlockLayout>
        <Text>
          {translate('pickUpHeader')}
        </Text>
        <Text appearance="subdued">
          {`${targetPickupAddress.address1}, ${targetPickupAddress.city}, ${targetPickupAddress.provinceCode ?? ''} ${targetPickupAddress.zip}`}
        </Text>
      </BlockLayout>
    </Checkbox>
  );
}