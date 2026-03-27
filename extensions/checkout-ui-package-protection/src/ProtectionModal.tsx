import {
  Divider,
  Button,
  Modal,
  BlockLayout,
  View,
  Switch,
  Checkbox,
  InlineLayout,
  Text,
  Icon,
  InlineSpacer,
  Link,
  useTranslate,
} from '@shopify/ui-extensions-react/checkout';
import type { ProtectionSettings, PackageProtectionConfigJSON } from './types';

interface ProtectionModalProps {
  settings: ProtectionSettings;
  shippingProtection: PackageProtectionConfigJSON | null;
  isProtectionSelected: boolean;
  onProtectionChange: (checked: boolean) => Promise<void>;
  isLoading: boolean;
  formattedPrice: string | null;
  children?: React.ReactNode;
}

export function ProtectionModal({
  settings,
  shippingProtection,
  isProtectionSelected,
  onProtectionChange,
  isLoading,
  formattedPrice,
  children
}: ProtectionModalProps) {
  const translate = useTranslate();
  // Determine control type (default to 'switch' if not specified)
  const controlType = settings.control_type === 'checkbox' ? 'checkbox' : 'switch';

  // Don't render modal if no package protection config
  if (!shippingProtection) {
    return null;
  }

  return (
    <Modal
      padding
      size={settings.modal_size}
      title={translate(
        isProtectionSelected ? "popup.title.selected" : "popup.title.unselected"
      )}
    >
      <BlockLayout rows={['auto', 'auto', 'auto', 'auto', 'auto', 'auto']} spacing={['base', 'base']}>
        <Divider />

        {/* Control directly under title */}
        <InlineLayout columns={['auto', 'auto', 'fill', 'auto']} blockAlignment="center">
          {controlType === 'checkbox' ? (
            <Checkbox
              checked={isProtectionSelected}
              onChange={onProtectionChange}
              disabled={isLoading}
              accessibilityLabel={translate("label")}
            />
          ) : (
            <Switch
              checked={isProtectionSelected}
              onChange={onProtectionChange}
              disabled={isLoading}
              accessibilityLabel={translate("label")}
            />
          )}
          <InlineSpacer spacing="tight" />
          <Text emphasis="bold">
            {translate("label")}
          </Text>
          {/* Price display */}
          {formattedPrice && (
            <Text appearance="subdued">
              {formattedPrice}
            </Text>
          )}
        </InlineLayout>

        {/* Subtitle */}
        <View>
          <Text emphasis="bold" size="large">
            {translate("popup.subtitle")}
          </Text>
        </View>

        {/* Features List */}
        <View>
          <BlockLayout spacing="tight">
            {['protection', 'instantResolution', 'claimSupport', 'carbonNeutral'].map((featureKey) => (
              <InlineLayout key={featureKey} columns={['auto', 'fill']} spacing="tight" blockAlignment="start">
                <View>
                  <Text emphasis="bold">•</Text>
                </View>
                <BlockLayout spacing="extraTight">
                  <Text emphasis="bold">
                    {translate(`popup.features.${featureKey}.title`)}
                  </Text>
                  <Text appearance="subdued">
                    {translate(`popup.features.${featureKey}.description`)}
                  </Text>
                </BlockLayout>
              </InlineLayout>
            ))}
          </BlockLayout>
        </View>

        {/* Separator */}
        <Divider />

        {/* Disclaimer */}
        <View>
          <Text appearance="subdued" size="small">
            {translate("popup.disclaimer")}
          </Text>
        </View>

        {/* Links */}
        {(settings.file_claim_url || settings.privacy_url || settings.terms_url) && (
          <View>
            <InlineLayout inlineAlignment={'center'} blockAlignment={'center'} spacing="tight">
              {settings.file_claim_url && (
                <Link to={settings.file_claim_url} external>
                  <Text size="small">
                    {translate("popup.links.fileClaim")}
                  </Text>
                </Link>
              )}
              {settings.privacy_url && (
                <Link to={settings.privacy_url} external>
                  <Text size="small">
                    {translate("popup.links.privacy")}
                  </Text>
                </Link>
              )}
              {settings.terms_url && (
                <Link to={settings.terms_url} external>
                  <Text size="small">
                    {translate("popup.links.terms")}
                  </Text>
                </Link>
              )}
            </InlineLayout>
          </View>
        )}
      </BlockLayout>
    </Modal>
  );
}
