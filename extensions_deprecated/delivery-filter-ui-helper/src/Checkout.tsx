import {
  Banner,
  reactExtension,
  useApi,
  useApplyAttributeChange,
  useAttributeValues,
  useExtension
} from "@shopify/ui-extensions-react/checkout";
import { useEffect } from "react";

export default reactExtension("purchase.checkout.contact.render-after", () => (
  <Extension />
));

function Extension() {
  const attributeKey = "__TMR_APP_DELIVERY_DATE";
  const { rendered } = useExtension();
  const attribueValues = useAttributeValues([attributeKey]);
  const attribute_date= attribueValues.at(0);

  const applyAttributeChange = useApplyAttributeChange();

  useEffect(() => {
    reset();
  }, [attribute_date, rendered.current]);

  const reset = async () => {
    if(!rendered.current || !attribute_date || attribute_date === "NaN-NaN-NaN") return;

    await applyAttributeChange({
      key: attributeKey,
      type: "updateAttribute",
      value: "NaN-NaN-NaN",
    })
  }

  return null;
}