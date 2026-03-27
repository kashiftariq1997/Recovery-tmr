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
  SkeletonText,
  SkeletonImage,
  useCartLines,
  useApplyCartLinesChange,
  useApi,
  useTranslate,
  useSettings,
  useAppMetafields,
} from "@shopify/ui-extensions-react/checkout";
import { FetchVariantsResponse, FetchVariantsResponseData, Settings, Variant } from "./Types";
import { config } from "./Config";

reactExtension("purchase.checkout.cart-line-list.render-after", () => <Offer />);
reactExtension("purchase.thank-you.cart-line-list.render-after", () => <Offer />);

function Offer() {
  const translate = useTranslate();
  // const settings: Partial<Settings> = useSettings();
  const settings: Partial<Settings> = config.development.settings;
  const appMetafields = useAppMetafields();
  const { query, i18n } = useApi();
  const applyCartLinesChange = useApplyCartLinesChange();
  const [variants, setVariants] = useState({ firstVariant: null, secondVariant: null });
  const [loading, setLoading] = useState([false, false]);
  const [adding, setAdding] = useState([false, false]);
  const [showError, setShowError] = useState(false);
  const lines = useCartLines();
  console.debug('Lines', lines);

  console.debug('App metafields', appMetafields);

  useEffect(() => {
    fetchVariants();
  }, []);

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
          value: 'true',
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

  // async function fetchMetaobject() {
  //   setLoading(true);
  //   try {
  //     const fetchMetaObjectVariables = { 
  //       id: settings.metaobject_id,
  //     };
  //     const fetchMetaObjectQuery = `
  //       query ($id: ID!) {
  //         metaobject(id: $id) {
  //           id
  //           handle
  //           type
  //           updatedAt
  //           fields {
  //             key
  //             type
  //             value
  //             references(first: 50){
  //               nodes{
  //                 __typename
  //                 ... on Collection {
  //                   id
  //                   handle
  //                 }
  //                 ... on Product {
  //                   id
  //                   handle
  //                   featuredImage{
  //                     altText
  //                     url
  //                   }
  //                   title
  //                   variants(first: 1){
  //                     nodes{
  //                       id
  //                       availableForSale
  //                       iamge{
  //                         altText
  //                         url  
  //                       }
  //                       unitPrice{
  //                         amount
  //                         currencyCode
  //                       }
  //                     }
  //                   }
  //                 }
  //                 ... on MediaImage {
  //                   id
  //                   alt
  //                   image{
  //                     altText
  //                     url
  //                   }
  //                 }
  //               }
  //             }
  //           }
  //         }
  //       }
  //     `;

  //     const fetchMetaObjectResponse = await query(fetchMetaObjectQuery, {variables: fetchMetaObjectVariables});
  //     if(fetchMetaObjectResponse.errors) {
  //       throw new Error(fetchMetaObjectResponse.errors[0].message);
  //     }

  //     const fetchMetaObjectSuccessfulResponse = fetchMetaObjectResponse;
  //     console.debug("fetchMetaObjectSuccessfulResponse")
  //     console.debug(fetchMetaObjectSuccessfulResponse)


  //     const fetchVariantsVariables = { 
  //       productsFirst: 2,
  //       imagesFirst: 1,
  //       variantsFirst: 1,
  //     };
  //     const fetchVariantsQuery = `
  //       query ($productsFirst: Int!, $imagesFirst: Int!, $variantsFirst: Int!) {
  //         products(first: $productsFirst) {
  //           nodes {
  //             id
  //             title
  //             images(first: $imagesFirst) {
  //               nodes {
  //                 url
  //               }
  //             }
  //             variants(first: $variantsFirst) {
  //               nodes {
  //                 id
  //                 price {
  //                   amount
  //                 }
  //               }
  //             }
  //           }
  //         }
  //       }
  //     `;

  //     const fetchVariantsResponse = await query(fetchVariantsQuery, {variables: fetchVariantsVariables});
  //     if(fetchVariantsResponse.errors) {
  //       throw new Error(fetchVariantsResponse.errors[0].message);
  //     }

  //     const fetchVariantsSuccessfulResponse = fetchVariantsResponse as FetchVariantsResponse;
  //     console.debug(fetchVariantsSuccessfulResponse)
  //     setProducts(fetchVariantsSuccessfulResponse.data.products.nodes);
  //   } catch (error) {
  //     console.error(error);
  //   } finally {
  //     setLoading(false);
  //   }
  // }

  async function fetchVariants() {
    setLoading([true, true]);
    try {
      const fetchVariantsVariables = {
        firstVariantId: settings.variant_id_1,
        secondVariantId: settings.variant_id_2,
      };
      const fetchVariantsQuery = `
        query ($firstVariantId: ID!, $secondVariantId: ID!) {
          firstVariant: node(id: $firstVariantId) {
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
          }
          secondVariant: node(id: $secondVariantId) {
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
          }
        }
      `;

      const fetchVariantsResponse = await query(fetchVariantsQuery, { variables: fetchVariantsVariables });
      if (fetchVariantsResponse.errors) {
        throw new Error(fetchVariantsResponse.errors[0].message);
      }

      const fetchVariantsSuccessfulResponse = fetchVariantsResponse as FetchVariantsResponse;
      console.debug(fetchVariantsSuccessfulResponse)
      setVariants(fetchVariantsSuccessfulResponse.data);
    } catch (error) {
      console.debug(error);
    } finally {
      setLoading([false, false]);
    }
  }

  if (loading.some((load) => load)) {
    return null;
  }

  if (!loading.every((load) => !load) && !variants.firstVariant && !variants.secondVariant) {
    return null;
  }

  const variantsToOffer = getVariantssOnOffer(lines, variants, settings);
  console.debug('Variants to offer', variantsToOffer);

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
  const variantsToOffer = [];
  if (variants.firstVariant) {
    if (settings.regex_test_1) {
      const regex = new RegExp(settings.regex_test_1, 'i');
      if (lines.some((line) => regex.test(line.merchandise.title))) {
        variantsToOffer.push(variants.firstVariant);
      }
    } else {
      variantsToOffer.push(variants.firstVariant);
    }
  }

  if (variants.secondVariant) {
    if (settings.regex_test_2) {
      const regex = new RegExp(settings.regex_test_2, 'i');
      if (lines.some((line) => regex.test(line.merchandise.title))) {
        variantsToOffer.push(variants.secondVariant);
      }
    } else {
      variantsToOffer.push(variants.secondVariant);
    }
  }

  return variantsToOffer.filter((variant) => !cartLineProductVariantIds.includes(variant.id));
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
