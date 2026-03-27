import { useEffect, useState } from "react";
import {
  reactExtension,
  Divider,
  Image,
  Banner,
  Heading,
  Button,
  InlineLayout,
  BlockStack,
  Text,
  useCartLines,
  useApplyCartLinesChange,
  useApi,
  useTranslate,
  useLocalizationCountry,
  useSettings,
} from "@shopify/ui-extensions-react/checkout";
import { FetchVariantsResponse, FetchVariantsResponseData, Settings, Variant } from "./Types";
import { config } from "./Config";

reactExtension("purchase.checkout.block.render", () => <Offer />);
reactExtension("purchase.checkout.cart-line-list.render-after", () => <Offer />);
reactExtension("purchase.thank-you.cart-line-list.render-after", () => <Offer />);

function Offer() {
  const translate = useTranslate();
  const settings: Partial<Settings> = useSettings();
  // const settings: Partial<Settings> = config.development.settings;
  const { query, i18n } = useApi();
  const applyCartLinesChange = useApplyCartLinesChange();
  const [variants, setVariants] = useState({ firstVariant: null, secondVariant: null });
  const [loading, setLoading] = useState([false, false]);
  const [adding, setAdding] = useState([false, false]);
  const [showError, setShowError] = useState(false);
  const lines = useCartLines();
  const { isoCode } = useLocalizationCountry();

  useEffect(() => {
    if(settings.variant_id_1 || settings.variant_id_2) fetchVariants();
  }, [isoCode]);

  useEffect(() => {
    if (showError) {
      const timer = setTimeout(() => setShowError(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [showError]);

  async function handleAddToCart(variantId: string, index: number) {
    setAdding((prev) => {
      const newAdding = [...prev];
      newAdding[index] = true;
      return newAdding;
    });

    const result = await applyCartLinesChange({
      type: 'addCartLine',
      merchandiseId: variantId,
      quantity: 1,
      attributes: [
        {
          key: config.attribute_key,
          value: '',
        },
      ]
    });
    
    setAdding((prev) => {
      const newAdding = [...prev];
      newAdding[index] = false;
      return newAdding;
    });
    if (result.type === 'error') {
      setShowError(true);
      console.error(result.message);
    }
  }

  async function fetchVariants() {
    setLoading([true, true]);
    try {
      const fetchVariantsQuery = `
        query @inContext(country: ${isoCode}) {
          ${settings.variant_id_1 ? `firstVariant: node(id: "${settings.variant_id_1}") {
            ... on ProductVariant {
              id
              title
              availableForSale
              product{
                id
                title
              }
              image{
                url
                altText
              }
              price{
                amount
                currencyCode
              }
              compareAtPrice{
                amount
                currencyCode
              }
            }
          }`: ''}
          ${settings.variant_id_2 ? `secondVariant: node(id: "${settings.variant_id_2}") {
            ... on ProductVariant {
              id
              title
              availableForSale
              product{
                id
                title
              }
              image{
                url
                altText
              }
              price{
                amount
                currencyCode
              }
              compareAtPrice{
                amount
                currencyCode
              }
            }
          }`: ''}
        }
      `;

      const fetchVariantsResponse = await query(fetchVariantsQuery);
      if(fetchVariantsResponse.errors) {
        throw new Error(fetchVariantsResponse.errors[0].message);
      }

      const fetchVariantsSuccessfulResponse = fetchVariantsResponse as FetchVariantsResponse;
      setVariants(fetchVariantsSuccessfulResponse.data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading([false, false]);
    }
  }

  if (!loading.every((load) => !load) && !variants.firstVariant && !variants.secondVariant) {
    return null;
  }

  const variantsToOffer = getVariantssOnOffer(lines, variants, settings);

  if (!variantsToOffer.length) {
    return null;
  }

  return (
    <BlockStack spacing='loose'>
      <Divider />
      <Heading level={2}>{translate('offer.heading')}</Heading>
      <BlockStack spacing='loose'>
        {variantsToOffer.map((variant, index) => (
          <VariantOffer
            key={variant.id}
            variant={variant}
            i18n={i18n}
            adding={adding[index]}
            handleAddToCart={(id) => handleAddToCart(id, index)}
            showError={showError}
            translate={translate}
          />
        ))}
      </BlockStack>
      {showError && <ErrorBanner translate={translate} />}
    </BlockStack>
  );
}

function getVariantssOnOffer(lines, variants: FetchVariantsResponseData, settings: Partial<Settings>) {
  const cartLineProductVariantIds = lines.map((item) => item.merchandise.id);
  const variantsToOffer: Variant[] = [];

  const shouldOfferVariant = (settings: {
    excluded_flowers: string | null,
    regex_test: string | null,
  }) => {
    if (settings.excluded_flowers) {
      const parsedFlowers = settings.excluded_flowers.split('\n');
      return lines.some((line) => {
        const merchandiseFlower = line.merchandise.title.split('|').map((part) => part.trim()).find((part) => part.toUpperCase().includes('ROSE'));
        if (!merchandiseFlower || merchandiseFlower.toUpperCase().includes('&')) return true;
        if (parsedFlowers.some((flower) => merchandiseFlower.toUpperCase().includes(flower.toUpperCase()))) return false;
        return true;
      });
    } else if (settings.regex_test) {
      const regex = new RegExp(settings.regex_test, 'i');
      return lines.some((line) => regex.test(line.merchandise.title));
    }
    return true;
  };

  if (variants.firstVariant && shouldOfferVariant({
    excluded_flowers: settings.excluded_flowers_1,
    regex_test: settings.regex_test_1,
  })) variantsToOffer.push(variants.firstVariant);

  if (variants.secondVariant && shouldOfferVariant({
    excluded_flowers: settings.excluded_flowers_2,
    regex_test: settings.regex_test_2,
  })) variantsToOffer.push(variants.secondVariant);

  return variantsToOffer.filter((variant) => (variant.availableForSale && !cartLineProductVariantIds.includes(variant.id)));
}

function VariantOffer({ variant, i18n, adding, handleAddToCart, showError, translate }) {
  const { id, price, image, title, product } = variant as Variant;
  const renderTitle = title == 'Default Title' ? product.title : title;
  const renderPrice = i18n.formatCurrency(price.amount);
  const imageUrl = image.url ?? config.default_image_url;

  return (
    <InlineLayout
      spacing='base'
      columns={[64, 'fill', 'auto']}
      blockAlignment='center'
    >
      <Image
        border='base'
        borderWidth='base'
        borderRadius='loose'
        source={imageUrl}
        accessibilityDescription={renderTitle}
        aspectRatio={1}
      />
      <BlockStack spacing='none'>
        <Text size='medium' emphasis='bold'>
          {renderTitle}
        </Text>
        <Text appearance='subdued'>{renderPrice}</Text>
      </BlockStack>
      <Button
        kind='secondary'
        loading={adding}
        accessibilityLabel={translate('offer.addToCartLabel', { title: renderTitle })}
        onPress={() => handleAddToCart(id)}
      >
        {translate('offer.addToCart')}
      </Button>
    </InlineLayout>
  );
}

function ErrorBanner({ translate }) {
  return (
    <Banner status='critical'>
      {translate('offer.addError')}
    </Banner>
  );
}
