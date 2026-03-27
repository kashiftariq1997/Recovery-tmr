import { Card, BlockStack, Text, Badge, InlineStack, Button, Banner } from "@shopify/polaris";
import { AlertTriangleIcon, CheckIcon } from "@shopify/polaris-icons";
import { useMemo, useState, useEffect } from "react";
import { REQUIRED_SCOPES } from "../constants/required-scopes";

interface AccessScope {
  handle: string;
  description: string;
}

interface ScopeStatusProps {
  scopes?: AccessScope[];
}

export function ScopeStatus({ scopes }: ScopeStatusProps) {
  const [isAppBridgeAvailable, setIsAppBridgeAvailable] = useState(false);
  const [isRequestingScopes, setIsRequestingScopes] = useState(false);

  // Check if App Bridge is available and ready
  useEffect(() => {
    const checkAppBridge = async () => {
      if (typeof window !== 'undefined' && window.shopify?.scopes) {
        try {
          await window.shopify.ready;
          setIsAppBridgeAvailable(true);
        } catch (error) {
          console.error('App Bridge initialization failed:', error);
        }
      }
    };

    checkAppBridge();
  }, []);

  const missingScopes = useMemo(() => {
    if (!scopes) return [];

    const currentScopeHandles = scopes.map(scope => scope.handle);
    return REQUIRED_SCOPES.filter(requiredScope =>
      !currentScopeHandles.includes(requiredScope)
    );
  }, [scopes]);

  const handleFixScopes = async () => {
    if (!isAppBridgeAvailable || !window.shopify?.scopes) {
      console.warn('Shopify App Bridge scopes API not available');
      return;
    }

    setIsRequestingScopes(true);

    try {
      await window.shopify.scopes.request(missingScopes);

      // Show success toast if available
      if (window.shopify.toast) {
        window.shopify.toast.show('Permissions requested successfully. Please refresh the page.');
      }
    } catch (error) {
      console.error('Failed to request scopes:', error);

      // Show error toast if available
      if (window.shopify?.toast) {
        window.shopify.toast.show('Failed to request permissions. Please try again.', { isError: true });
      }
    } finally {
      setIsRequestingScopes(false);
    }
  };

  const hasAllScopes = missingScopes.length === 0;

  return (
    <Card>
      <BlockStack gap="400">
        <InlineStack align="space-between">
          <Text as="h2" variant="headingMd">
            App Permissions Status
          </Text>
          <Badge
            tone={hasAllScopes ? "success" : "critical"}
            icon={hasAllScopes ? CheckIcon : AlertTriangleIcon}
          >
            {hasAllScopes ? "All Scopes Valid" : `${missingScopes.length} Missing`}
          </Badge>
        </InlineStack>

        {hasAllScopes ? (
          <Text as="p" variant="bodyMd" tone="subdued">
            All required permissions are properly configured.
          </Text>
        ) : (
          <BlockStack gap="300">
            <Banner title="Missing Permissions" tone="critical">
              <p>
                Your app is missing {missingScopes.length} required permission{missingScopes.length !== 1 ? 's' : ''}.
                Click "Request Permissions" to request these scopes dynamically, or redeploy the app to update the configuration.
              </p>
            </Banner>

            <Button
              variant="primary"
              tone="critical"
              onClick={handleFixScopes}
              loading={isRequestingScopes}
              disabled={!isAppBridgeAvailable}
            >
              {isRequestingScopes ? 'Requesting...' : 'Request Permissions'}
            </Button>

            {missingScopes.length <= 5 && (
              <BlockStack gap="200">
                <Text as="p" variant="bodySm" fontWeight="medium">
                  Missing permissions:
                </Text>
                {missingScopes.map((scope) => (
                  <Text key={scope} as="p" variant="bodySm" tone="subdued">
                    • {scope}
                  </Text>
                ))}
              </BlockStack>
            )}
          </BlockStack>
        )}
      </BlockStack>
    </Card>
  );
}
