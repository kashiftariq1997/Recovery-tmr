import {
  reactExtension,
  Banner,
  BlockStack,
  Button,
  Text,
  List,
  ListItem,
  useCartLines,
  useShippingAddress,
  useApplyCartLinesChange,
  useTranslate,
  useBuyerJourneyActiveStep,
  useDeliveryGroups,
} from "@shopify/ui-extensions-react/checkout";
import { useEffect, useState, useRef } from "react";
import { BuyerJourneyActiveStep } from "./Types";

reactExtension("purchase.checkout.delivery-address.render-before", () => (
  <DeluxeDomeDeliveryFilter />
));

reactExtension("purchase.checkout.shipping-option-list.render-before", () => (
  <DeluxeDomeDeliveryFilter />
));

function isDeluxeDomeProduct(title: string): boolean {
  const regex = /\bDeluxe\b.*\bDome\b|\bDome\b.*\bDeluxe\b/i;
  return regex.test(title);
}

function DeluxeDomeDeliveryFilter() {
  const cartLines = useCartLines();
  const shippingAddress = useShippingAddress();
  const applyCartLinesChange = useApplyCartLinesChange();
  const translate = useTranslate();
  const deliveryGroups = useDeliveryGroups();
  const { to: activeStep } = useBuyerJourneyActiveStep();

  const [isAddressChanging, setIsAddressChanging] = useState(false);
  const addressChangeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const previousAddressRef = useRef<string>('');

  const currentAddressKey = !shippingAddress ? '' : JSON.stringify({
    address1: shippingAddress.address1,
    address2: shippingAddress.address2,
    city: shippingAddress.city,
    countryCode: shippingAddress.countryCode,
    provinceCode: shippingAddress.provinceCode,
    zip: shippingAddress.zip
  });

  useEffect(() => {
    if (previousAddressRef.current === '') {
      previousAddressRef.current = currentAddressKey;
      return;
    }

    if (previousAddressRef.current !== currentAddressKey) {
      setIsAddressChanging(true);

      if (addressChangeTimeoutRef.current) {
        clearTimeout(addressChangeTimeoutRef.current);
      }

      addressChangeTimeoutRef.current = setTimeout(() => {
        setIsAddressChanging(false);
      }, 3000);

      previousAddressRef.current = currentAddressKey;
    }

    return () => {
      if (addressChangeTimeoutRef.current) {
        clearTimeout(addressChangeTimeoutRef.current);
      }
    };
  }, [shippingAddress]);

  const problematicProducts = cartLines.filter(line => {
    const productTitle = line.merchandise.title || '';
    return isDeluxeDomeProduct(productTitle);
  });

  const shouldShowBanner = (() => {
    if (isAddressChanging) {
      return false;
    }

    return problematicProducts.length > 0 &&
      shippingAddress?.countryCode === 'US' &&
      shippingAddress?.provinceCode === 'CA' &&
      deliveryGroups.length === 0 &&
      (activeStep === BuyerJourneyActiveStep.SHIPPING || activeStep === BuyerJourneyActiveStep.SHOP_PAY);
  })();

  if (!shouldShowBanner) {
    return null;
  }

  const handleRemoveItems = async () => {
    try {
      const removePromises = problematicProducts.map(line =>
        applyCartLinesChange({
          type: 'removeCartLine',
          id: line.id,
          quantity: line.quantity,
        })
      );

      await Promise.all(removePromises);
    } catch (error) {
      console.error('Error removing items:', error);
    }
  };

  return (
    <Banner status="critical">
      <BlockStack spacing="tight">
        <Text emphasis="bold">
          {translate('unavailableProductsTitle')}
        </Text>

        <List>
          {problematicProducts.map((line) => (
            <ListItem key={line.id}>
              {(line.merchandise.title || translate('unknownProduct'))}
              {line.merchandise.subtitle && ` / ${line.merchandise.subtitle}`}
              {line.quantity > 1 && ` (${translate('quantity')}: ${line.quantity})`}
            </ListItem>
          ))}
        </List>

        <Text size="small" appearance="subdued">
          {translate('deluxeDomeLocationRestriction')}
        </Text>

        <Text>
          {translate('changeAddressOrRemove')}
          {' '}
          <Button kind="plain" onPress={handleRemoveItems}>
            {translate('removeUnavailableItems')}
          </Button>
          {'.'}
        </Text>
      </BlockStack>
    </Banner>
  );
}