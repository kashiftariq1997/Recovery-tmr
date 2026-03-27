import {
  BlockStack,
  Disclosure,
  Pressable,
  View,
  InlineLayout,
  Icon,
  Text,
  ProductThumbnail,
  Button,
  Banner,
  useTranslate,
  useApi
} from "@shopify/ui-extensions-react/checkout";
import { Variant, Settings, AbandonedCheckoutConfigJSON } from "../Types";
import { config as extensionConfig } from "../Config";
import { ProductSelector } from "./ProductSelector";
import { ThresholdProgress } from "./ProgressBar";

interface UnclaimedOfferProps {
  isQualified: boolean;
  isUnclaimedDisclosureOpen: boolean;
  setIsUnclaimedDisclosureOpen: (open: boolean) => void;
  cartTotal: number;
  thresholdValue: number;
  selectedVariant: Variant | null;
  variants: Variant[];
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  selectedVariantId: string | null;
  setSelectedVariantId: (id: string | null) => void;
  variantsToOffer: Variant[];
  settings: Settings;
  adding: boolean;
  handleAddToCart: () => void;
  handleChangeSelection: () => void;
  hasSelectedVariantInCart: boolean;
  showError: boolean;
  applyingDiscountCode: boolean;
  discountCodeApplied: boolean;
  config: AbandonedCheckoutConfigJSON | null;
}

export function UnclaimedOffer({
  isQualified,
  isUnclaimedDisclosureOpen,
  setIsUnclaimedDisclosureOpen,
  cartTotal,
  thresholdValue,
  selectedVariant,
  variants,
  isCollapsed,
  setIsCollapsed,
  selectedVariantId,
  setSelectedVariantId,
  variantsToOffer,
  settings,
  adding,
  handleAddToCart,
  handleChangeSelection,
  hasSelectedVariantInCart,
  showError,
  applyingDiscountCode,
  discountCodeApplied,
  config
}: UnclaimedOfferProps) {
  const translate = useTranslate();
  const { i18n } = useApi();

  if (isQualified) {
    return (
      <Disclosure defaultOpen={isUnclaimedDisclosureOpen}>
        <Pressable
          toggles="unclaimed-offer-content"
          onPress={() => setIsUnclaimedDisclosureOpen(!isUnclaimedDisclosureOpen)}
          accessibilityRole="button"
          accessibilityLabel={`${translate('offer.heading')} - ${isUnclaimedDisclosureOpen ? 'Collapse' : 'Expand'} offer details`}
        >
          <View padding="base" borderRadius="base" border="base" background={isUnclaimedDisclosureOpen ? 'subdued' : undefined}>
            <BlockStack>
              <InlineLayout spacing="base" blockAlignment="center" columns={['auto', 'fill', 'auto']}>
                <Icon source="gift" appearance="subdued" />
                <Text size='small' emphasis='bold'>{translate('offer.heading')}</Text>
                <Icon source={isUnclaimedDisclosureOpen ? "chevronUp" : "chevronDown"} appearance="subdued" />
              </InlineLayout>
              <ThresholdProgress
                currentValue={cartTotal}
                targetValue={thresholdValue}
                currency={selectedVariant?.price?.currencyCode || variants[0]?.price?.currencyCode || "USD"}
                isClaimed={false}
              />
            </BlockStack>
          </View>
        </Pressable>

        <BlockStack spacing="loose" id="unclaimed-offer-content">
          {selectedVariant && isCollapsed ? (
            <BlockStack spacing="base">
              <InlineLayout spacing='base' columns={[64, 'fill', 'auto']} blockAlignment='center'>
                <ProductThumbnail
                  source={selectedVariant.product.featuredImage?.url ?? extensionConfig.default_image_url}
                  accessibilityLabel={selectedVariant.title}
                />
                <BlockStack spacing='none'>
                  <Text size='medium' emphasis='bold'>
                    {selectedVariant.title === 'Default Title' ? selectedVariant.product.title : selectedVariant.title}
                  </Text>
                  <InlineLayout spacing="tight" blockAlignment="center">
                    <Text appearance='subdued' accessibilityRole="deletion">
                      {selectedVariant.compareAtPrice && parseFloat(selectedVariant.compareAtPrice.amount) > parseFloat(selectedVariant.price.amount)
                        ? i18n.formatCurrency(parseFloat(selectedVariant.compareAtPrice.amount))
                        : i18n.formatCurrency(parseFloat(selectedVariant.price.amount))}
                    </Text>
                    <Text emphasis="bold" appearance="success">{translate('offer.free')}</Text>
                  </InlineLayout>
                </BlockStack>
                <Pressable onPress={() => setIsCollapsed(false)} disabled={adding}>
                  <View padding="tight" border="base" borderRadius="base">
                    <Text size="small">{translate('offer.changeSelection')}</Text>
                  </View>
                </Pressable>
              </InlineLayout>
              <Button kind="primary" loading={adding} onPress={handleAddToCart}>
                {translate('offer.addToCart')}
              </Button>
            </BlockStack>
          ) : (
            <BlockStack spacing="extraTight">
              <ProductSelector
                variants={variantsToOffer}
                selectedVariantId={selectedVariantId}
                onVariantSelect={setSelectedVariantId}
                maxDisplay={settings.max_products_display || 3}
                scrollDirection={settings.scroll_direction || 'horizontal'}
                isCollapsed={isCollapsed}
                isQualified={isQualified}
                cardWidth={settings.card_width}
                peekAmount={settings.peek_amount}
                maxTitleLength={settings.max_title_length}
                scrollHeight={settings.scroll_height}
              />
              {selectedVariantId && (
                <Button kind="primary" loading={adding} onPress={hasSelectedVariantInCart ? handleChangeSelection : handleAddToCart}>
                  {hasSelectedVariantInCart ? translate('offer.updateSelection') : translate('offer.addToCart')}
                </Button>
              )}
            </BlockStack>
          )}
          {showError && <Banner status='critical'>{translate('offer.addError')}</Banner>}
          {applyingDiscountCode && (
            <Banner status='info'>
              {translate('offer.applyingDiscount', { code: config?.discountCode }) || `Applying discount code ${config?.discountCode}...`}
            </Banner>
          )}
          {discountCodeApplied && (
            <Banner status='success'>
              {translate('offer.discountApplied', { code: config?.discountCode }) || `Discount code ${config?.discountCode} applied successfully!`}
            </Banner>
          )}
        </BlockStack>
      </Disclosure>
    );
  }

  return (
    <View padding="base" borderRadius="base" border="base">
      <BlockStack>
        <InlineLayout spacing="base" blockAlignment="center" columns={['auto', 'fill']}>
          <Icon source="gift" appearance="subdued" />
          <Text size='small' emphasis='bold'>{translate('offer.heading')}</Text>
        </InlineLayout>
        <ThresholdProgress
          currentValue={cartTotal}
          targetValue={thresholdValue}
          currency={selectedVariant?.price?.currencyCode || variants[0]?.price?.currencyCode || "USD"}
          isClaimed={false}
        />
      </BlockStack>
    </View>
  );
}
