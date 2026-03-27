import {
  reactExtension,
  BlockStack,
  useTranslate,
  Button,
  View,
  useSettings,
  TextBlock,
  useCartLines,
} from "@shopify/ui-extensions-react/checkout";
import { Settings } from "./types";
import { useEffect, useState } from "react";


reactExtension("purchase.thank-you.block.render", () => (
  <MillionECard />
));

reactExtension("customer-account.order-status.block.render", () => (
  <MillionECard />
));

function MillionECard() {
  const translate = useTranslate();
  const cartLines = useCartLines();
  const [isVisibile, setIsVisible] = useState(false);
  const settings: Partial<Settings> = useSettings();

  useEffect(() => {
    if(settings.attribute && settings.values){
      const parsedValues = settings.values.split('\n');
      const target= cartLines.find((line) => {
        const targetAttribute= line.attributes.find((attribute) => attribute.key === settings.attribute);
        return targetAttribute && parsedValues.includes(targetAttribute.value);
      });

      setIsVisible(!!target);
    }
  }), [cartLines];

  if(!isVisibile) return null;
  return (
    <View padding="base" border="base" blockAlignment={"center"}>
      <Button
        kind="primary"
        to={settings.url ?? 'https://message.themillion.com/shopify_signup'}
        accessibilityRole="button"
        inlineAlignment="center"
      >
        {translate("main")}
      </Button>
      <BlockStack
        inlineAlignment="center"
        padding={"loose"}
      >
        <TextBlock
          inlineAlignment="center"
          appearance="subdued"
          size="medium"
        >
          {translate("description")}
        </TextBlock>
      </BlockStack>
    </View>
  );
}
