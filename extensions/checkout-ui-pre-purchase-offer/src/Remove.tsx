import { useEffect, useState } from "react";
import {
  reactExtension,
  Banner,
  Button,
  BlockStack,
  useApplyCartLinesChange,
  useCartLineTarget,
  useTranslate,
} from "@shopify/ui-extensions-react/checkout";
import { config } from "./Config";

reactExtension("purchase.checkout.cart-line-item.render-after", () => <Remove />);
reactExtension("purchase.thank-you.cart-line-item.render-after", () => <Remove />);

function Remove() {
  const translate = useTranslate();
  const applyCartLinesChange = useApplyCartLinesChange();
  const [removing, setRemoving] = useState(false);
  const [showError, setShowError] = useState(false);
  const { id, attributes, quantity } = useCartLineTarget();

  useEffect(() => {
    if (showError) {
      const timer = setTimeout(() => setShowError(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [showError]);

  async function handleRemoveFromCart(id: string, quantity: number) {
    setRemoving(true);
    const result = await applyCartLinesChange({
      type: 'removeCartLine',
      id, quantity
    });
    setRemoving(false);
    if (result.type === 'error') {
      setShowError(true);
      console.error(result.message);
    }
  }

  if (!attributes.find(({ key }) => key === config.attribute_key)) {
    return null;
  }

  return (
    <BlockStack
      spacing='tight'
      inlineAlignment={'start'}
    >
      <RemoveButton
        handleRemoveFromCart={() => handleRemoveFromCart(id, quantity)}
        removing={removing}
        translate={translate}
      />
      {showError && <ErrorBanner translate={translate} />}
    </BlockStack>
    
  );
}

function RemoveButton({ handleRemoveFromCart, removing, translate }) {
  return (
    <Button
      onPress={handleRemoveFromCart}
      kind='plain'
      accessibilityRole="button"
      appearance="critical"
      loading={removing}
    >
      {translate('remove.removeButtonText')}
    </Button>
  );
}

function ErrorBanner({ translate }) {
  return (
    <Banner status='critical'>
      {translate('remove.removeError')}
    </Banner>
  );
}
