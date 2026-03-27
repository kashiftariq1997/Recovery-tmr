/* global shopify */
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { config } from './config.js';

function getSettings() {
  const extensionSettings = shopify.settings?.value || {};
  return { ...config.defaultSettings, ...extensionSettings };
}

function debugLog(message, data) {
  const settings = getSettings();
  if (settings.enable_debug_logs) {
    console.debug(`[ConditionalOfferRemove] ${message}`, data !== undefined ? data : '');
  }
}

export default function () {
  render(<Remove />, document.body);
}

function Remove() {
  const [removing, setRemoving] = useState(false);
  const [showError, setShowError] = useState(false);
  const translate = shopify.i18n.translate;

  const target = shopify.target.value;
  const { id, attributes, quantity } = target;

  useEffect(() => {
    if (showError) {
      const timer = setTimeout(() => setShowError(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [showError]);

  if (!attributes?.find(({ key }) => key === config.attribute_key)) {
    return null;
  }

  async function handleRemove() {
    setRemoving(true);
    debugLog('Removing from cart', { id, quantity });
    const result = await shopify.applyCartLinesChange({
      type: 'removeCartLine',
      id,
      quantity,
    });
    setRemoving(false);
    if (result.type === 'error') {
      debugLog('Remove error', result);
      setShowError(true);
    }
  }

  return (
    <s-stack gap="small" alignItems="start">
      <s-clickable onClick={handleRemove} accessibilityLabel={translate('remove.removeButtonText')}>
        <s-text tone="critical">{removing ? translate('remove.removingText') : translate('remove.removeButtonText')}</s-text>
      </s-clickable>
      {showError && (
        <s-banner tone="critical">{translate('remove.removeError')}</s-banner>
      )}
    </s-stack>
  );
}
