import {
  BlockStack,
  InlineLayout,
  ScrollView,
  Button,
  ProductThumbnail,
  Text,
  View,
  useApi,
  useTranslate,
  Pressable
} from "@shopify/ui-extensions-react/checkout";
import { ProductSelectorProps, Variant } from "../Types";
import { config } from "../Config";

export function ProductSelector({
  variants,
  selectedVariantId,
  onVariantSelect,
  maxDisplay,
  scrollDirection,
  isCollapsed,
  isQualified = false,
  cardWidth = 260,
  peekAmount = 80,
  maxTitleLength = 40,
  scrollHeight = 300
}: ProductSelectorProps) {
  const translate = useTranslate();
  const { i18n } = useApi();

  if (isCollapsed) {
    return null;
  }

  // Show all variants, but control how many are visible at once with scrolling
  const needsScroll = variants.length > maxDisplay;
  const renderVariant = (variant: Variant) => {
    const { id, price, compareAtPrice, title, product } = variant;
    const renderTitle = title === 'Default Title' ? product.title : title;
    const priceAmount = parseFloat(price.amount);
    const renderPrice = i18n.formatCurrency(priceAmount);
    const imageUrl = product.featuredImage?.url ?? config.default_image_url;
    const isSelected = selectedVariantId === id;

    // Handle compare-at price formatting
    const hasCompareAtPrice = compareAtPrice && parseFloat(compareAtPrice.amount) > priceAmount;
    // Product is free if price is 0 or if user is qualified for the offer
    const isFree = priceAmount === 0 || isQualified;

    return (
      <Pressable
        key={id}
        onPress={() => onVariantSelect(id)}
        accessibilityRole="button"
        accessibilityLabel={translate('offer.selectProduct', { title: renderTitle })}>
        <View
          padding="tight"
          background={isSelected ? 'subdued' : undefined}
        >
          <InlineLayout
            spacing='tight'
            columns={[64, 'fill']}
            blockAlignment='start'
            inlineAlignment='start'
          >
            <ProductThumbnail
              source={imageUrl}
              accessibilityLabel={renderTitle}
            />
            <BlockStack spacing='extraTight' inlineAlignment='start'>
              <Text size='small' emphasis={isSelected ? 'bold' : undefined}>
                {renderTitle.length > maxTitleLength ?
                  renderTitle.substring(0, maxTitleLength) + '...' :
                  renderTitle}
              </Text>
              {isQualified ? (
                // When qualified, always show FREE with either compare-at price or regular price struck through
                <InlineLayout spacing="tight" blockAlignment="start" columns={['auto', 'auto']}>
                  <Text size='extraSmall' appearance='subdued' accessibilityRole="deletion">
                    {hasCompareAtPrice
                      ? i18n.formatCurrency(parseFloat(compareAtPrice.amount))
                      : renderPrice}
                  </Text>
                  <Text size='extraSmall' emphasis="bold" appearance="success">
                    {translate('offer.free')}
                  </Text>
                </InlineLayout>
              ) : (
                // When not qualified, use regular pricing logic
                hasCompareAtPrice ? (
                  <InlineLayout spacing="tight" blockAlignment="start" columns={['auto', 'auto']}>
                    <Text size='extraSmall' appearance='subdued' accessibilityRole="deletion">
                      {i18n.formatCurrency(parseFloat(compareAtPrice.amount))}
                    </Text>
                    <Text size='extraSmall' emphasis="bold" appearance={isFree ? "success" : undefined}>
                      {isFree ? translate('offer.free') : renderPrice}
                    </Text>
                  </InlineLayout>
                ) : (
                  <Text size='extraSmall' appearance='subdued' emphasis={isFree ? "bold" : undefined}>
                    {isFree ? translate('offer.free') : renderPrice}
                  </Text>
                )
              )}
            </BlockStack>
          </InlineLayout>
        </View>
      </Pressable>
    );
  };

  if (needsScroll) {
    if (scrollDirection === 'horizontal') {
      // Horizontal scrolling: Show one product with a peek of the next
      // Card width and peek amount provided via props

      return (
        <View border="base" borderRadius="base" padding="tight">
          <ScrollView direction="inline">
            <InlineLayout spacing="tight" blockAlignment="center">
              {variants.map((variant) => (
                <View
                  key={variant.id}
                  maxInlineSize={cardWidth}
                  minInlineSize={cardWidth}
                >
                  {renderVariant(variant)}
                </View>
              ))}
              {/* Add a small spacer at the end for better scrolling experience */}
              <View minInlineSize={peekAmount}></View>
            </InlineLayout>
          </ScrollView>
        </View>
      );
    } else {
      // Vertical scrolling: Use max_products_display setting
      return (
        <View border="base" borderRadius="base" padding="tight">
          <ScrollView
            direction="block"
            maxBlockSize={scrollHeight}
          >
            <BlockStack spacing="tight">
              {variants.map(renderVariant)}
            </BlockStack>
          </ScrollView>
        </View>
      );
    }
  }

  return (
    <BlockStack spacing="tight">
      {variants.map(renderVariant)}
    </BlockStack>
  );
}
