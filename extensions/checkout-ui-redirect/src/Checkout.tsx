import {
  reactExtension,
  Banner,
  BlockStack,
  Button,
  Text,
  useTranslate,
} from "@shopify/ui-extensions-react/checkout";

// 1. Choose an extension target
export default reactExtension("purchase.checkout.block.render", () => (
  <Extension />
));

function Extension() {
  const translate = useTranslate();

  // Render domain change disclaimer banner
  return (
    <BlockStack border={"base"} padding={"base"} cornerRadius={"base"}>
      <Banner title={translate("domainChangeTitle")} status="critical">
        <BlockStack spacing={"tight"}>
          <Text>{translate("domainChangeMessage")}</Text>
          <Text appearance="subdued" size="small">
            {translate("domainChangeSubMessage")}
          </Text>
        </BlockStack>
      </Banner>

      <Button
        kind="primary"
        to="https://themillionroses.com"
        accessibilityLabel={translate("redirectButtonAccessibility")}
      >
        {translate("redirectButtonText")}
      </Button>

      <Text appearance="subdued" size="small">
        {translate("apologyMessage")}
      </Text>
    </BlockStack>
  );
}