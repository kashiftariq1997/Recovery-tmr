import {
  BlockStack,
  Disclosure,
  Pressable,
  View,
  InlineLayout,
  Icon,
  Text,
  Badge,
  ProductThumbnail,
  Button,
  useTranslate,
  useApi
} from "@shopify/ui-extensions-react/checkout";
import { Variant, Settings } from "../Types";
import { config as extensionConfig } from "../Config";
import { ProductSelector } from "./ProductSelector";

interface ClaimedOfferProps {
  selectedVariant: Variant;
  currentOfferVariantId: string;
  isDisclosureOpen: boolean;
  setIsDisclosureOpen: (open: boolean) => void;
  isChangingSelection: boolean;
  setIsChangingSelection: (changing: boolean) => void;
  setIsCollapsed: (collapsed: boolean) => void;
  selectedVariantId: string | null;
  setSelectedVariantId: (id: string | null) => void;
  variantsToOffer: Variant[];
  settings: Settings;
  adding: boolean;
  handleChangeSelection: () => void;
}

export function ClaimedOffer({
  selectedVariant,
  currentOfferVariantId,
  isDisclosureOpen,
  setIsDisclosureOpen,
  isChangingSelection,
  setIsChangingSelection,
  setIsCollapsed,
  selectedVariantId,
  setSelectedVariantId,
  variantsToOffer,
  settings,
  adding,
  handleChangeSelection
}: ClaimedOfferProps) {
  const translate = useTranslate();
  const { i18n } = useApi();

  return (
    <Disclosure defaultOpen={isDisclosureOpen}>
      <Pressable
        toggles="claimed-offer-content"
        onPress={() => setIsDisclosureOpen(!isDisclosureOpen)}
        accessibilityRole="button"
        accessibilityLabel={`${translate('offer.heading')} - ${isDisclosureOpen ? 'Collapse' : 'Expand'} offer details`}
      >
        <View padding="base" borderRadius="base" border="base" background={isDisclosureOpen ? 'subdued' : undefined}>
          <InlineLayout spacing="base" blockAlignment="center" columns={['auto', 'fill', 'auto', 'auto']}>
            <Icon source="gift" appearance="subdued" />
            <Text size='small' emphasis='bold'>{translate('offer.heading')}</Text>
            <Badge>{translate('offer.progress.claimed')}</Badge>
            <Icon source={isDisclosureOpen ? "chevronUp" : "chevronDown"} appearance="subdued" />
          </InlineLayout>
        </View>
      </Pressable>

      <BlockStack spacing="base" id="claimed-offer-content">
        <InlineLayout spacing='base' columns={[64, 'fill', 'auto']} blockAlignment='center'>
          <ProductThumbnail
            source={selectedVariant.product.featuredImage?.url ?? extensionConfig.default_image_url}
            accessibilityLabel={selectedVariant.title}
          />
          <BlockStack spacing='none'>
            <Text size='small' emphasis='bold'>
              {selectedVariant.title === 'Default Title' ? selectedVariant.product.title : selectedVariant.title}
            </Text>
            <InlineLayout spacing="tight" blockAlignment="center" columns={['auto', 'auto']}>
              <Text appearance='subdued' accessibilityRole="deletion">
                {selectedVariant.compareAtPrice && parseFloat(selectedVariant.compareAtPrice.amount) > parseFloat(selectedVariant.price.amount)
                  ? i18n.formatCurrency(parseFloat(selectedVariant.compareAtPrice.amount))
                  : i18n.formatCurrency(parseFloat(selectedVariant.price.amount))}
              </Text>
              <Text emphasis="bold" appearance="success">{translate('offer.free')}</Text>
            </InlineLayout>
          </BlockStack>
        </InlineLayout>

        {isChangingSelection ? (
          <BlockStack spacing="extraTight">
            <ProductSelector
              variants={variantsToOffer}
              selectedVariantId={selectedVariantId}
              onVariantSelect={setSelectedVariantId}
              maxDisplay={settings.max_products_display || 3}
              scrollDirection={settings.scroll_direction || 'horizontal'}
              isCollapsed={false}
              isQualified={true}
              cardWidth={settings.card_width}
              peekAmount={settings.peek_amount}
              maxTitleLength={settings.max_title_length}
              scrollHeight={settings.scroll_height}
            />
            <InlineLayout spacing="base">
              <Button kind="secondary" onPress={() => {
                setIsChangingSelection(false);
                setIsCollapsed(true);
                setIsDisclosureOpen(false);
                if (currentOfferVariantId) setSelectedVariantId(currentOfferVariantId);
              }}>
                {translate('offer.cancelChange')}
              </Button>
              {selectedVariantId && selectedVariantId !== currentOfferVariantId && (
                <Button kind="primary" loading={adding} onPress={handleChangeSelection}>
                  {translate('offer.updateSelection')}
                </Button>
              )}
            </InlineLayout>
          </BlockStack>
        ) : (
          <Button kind="secondary" onPress={() => {
            setIsChangingSelection(true);
            setIsDisclosureOpen(true);
            setIsCollapsed(false);
          }}>
            {translate('offer.changeSelection')}
          </Button>
        )}
      </BlockStack>
    </Disclosure>
  );
}
