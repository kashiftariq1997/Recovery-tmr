import { reactExtension, useApplyAttributeChange, useAttributeValues, useBuyerJourneyActiveStep, useApplyCartLinesChange, useCartLines } from "@shopify/ui-extensions-react/checkout";
import { BuyerJourneyActiveStep, Surface } from "./Types";
import { CONFIG } from "./Config";
import { useEffect } from "react";

export default reactExtension("purchase.checkout.header.render-after", () => (
  <DeliveryPickerHelpers />
));

function isDeluxeDomeProduct(title: string): boolean {
  const regex = /\bDeluxe\b.*\bDome\b|\bDome\b.*\bDeluxe\b/i;
  return regex.test(title);
}

function DeliveryPickerHelpers() {
  return (
    <>
      <DeliveryFilterBuyerJourneyInformation />
      {/* <DeluxeDomeDetector /> */}
    </>
  );
}

function DeliveryFilterBuyerJourneyInformation() {
  const applyAttributeChange = useApplyAttributeChange();
  const { to: activeStep } = useBuyerJourneyActiveStep();
  const [attributeSurface] = useAttributeValues([CONFIG.surfaceAttributeKey]);

  useEffect(() => {
    const isInInformationStep = activeStep === BuyerJourneyActiveStep.INFORMATION;
    const targetSurface = isInInformationStep ? Surface.ACCELERATED : Surface.SHOPIFY;

    if (attributeSurface !== targetSurface) {
      applyAttributeChange({
        key: CONFIG.surfaceAttributeKey,
        type: "updateAttribute",
        value: targetSurface
      });
    }
  }, [attributeSurface, activeStep, applyAttributeChange]);

  return null;
}

function DeluxeDomeDetector() {
  const applyCartLinesChange = useApplyCartLinesChange();
  const cartLines = useCartLines();

  useEffect(() => {
    const updateCartLines = async () => {
      for (const line of cartLines) {
        const isDeluxeDome = isDeluxeDomeProduct(line.merchandise.title);
        const hasDeluxeDomeAttribute = line.attributes.some(attr => attr.key === "__DELUXE_DOME");

        if (isDeluxeDome && !hasDeluxeDomeAttribute) {
          await applyCartLinesChange({
            type: "updateCartLine",
            id: line.id,
            attributes: [
              ...line.attributes,
              {
                key: "__DELUXE_DOME",
                value: ""
              }
            ]
          });
        }
      }
    };

    updateCartLines();
  }, [cartLines, applyCartLinesChange]);

  return null;
}
