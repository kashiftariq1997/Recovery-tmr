import type { LoaderFunctionArgs } from "@remix-run/node";
import {
  Banner,
  BlockStack,
  Box,
  Button,
  Card,
  Icon,
  InlineStack,
  Layout,
  LegacyCard,
  Page,
  Text,
} from "@shopify/polaris";
import {
  CartIcon,
  CashDollarIcon,
  DeliveryIcon,
  EmailNewsletterIcon,
  LanguageTranslateIcon,
  MobileIcon,
  NotificationIcon,
  PageIcon,
  ShippingLabelIcon,
  TransferIcon,
} from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);

  return null;
};

function SetupCard({
  title,
  description,
  primaryAction,
  secondaryAction,
  icon,
  disabled = false,
  status = "pending",
}: {
  title: string;
  description: string;
  primaryAction: { content: string; url: string };
  secondaryAction: { content: string; url: string };
  icon: React.ReactElement;
  disabled?: boolean;
  status?: "pending" | "completed";
}) {
  return (
    <Card>
      <Box padding="400">
        <BlockStack gap="400">
          <InlineStack align="start" gap="300">
            <Box
              padding="200"
              background={
                status === "completed"
                  ? "bg-surface-success"
                  : "bg-surface-secondary"
              }
              borderRadius="100"
            >
              {icon}
            </Box>
            <BlockStack gap="100">
              <Text variant="headingMd" as="h3">
                {title}
              </Text>
              {status === "completed" && (
                <Text variant="bodyMd" as="p" tone="success">
                  ✓ Configured
                </Text>
              )}
            </BlockStack>
          </InlineStack>

          <Text variant="bodyMd" as="p" tone="subdued">
            {description}
          </Text>

          <InlineStack gap="200">
            <Button
              variant={status === "pending" ? "primary" : "secondary"}
              url={primaryAction.url}
              disabled={disabled}
            >
              {primaryAction.content}
            </Button>
            <Button
              variant="plain"
              url={secondaryAction.url}
              target="_blank"
              disabled={disabled}
            >
              {secondaryAction.content}
            </Button>
          </InlineStack>
        </BlockStack>
      </Box>
    </Card>
  );
}

export default function SetupPage() {
  return (
    <Page>
      <BlockStack gap="200">
        <Box paddingBlockEnd="400">
          <LegacyCard>
            <Box padding="600">
              <img
                alt="Setup"
                width="100%"
                height="300px"
                style={{
                  objectFit: "cover",
                  objectPosition: "center",
                  borderRadius: "8px",
                  marginBottom: "16px",
                }}
                src="/assets/shopify/banners/intro.png"
              />
              <Text variant="headingLg" as="h1">
                App Setup
              </Text>
              <Text as="p" tone="subdued">
                Configure your integrations to unlock powerful features and
                enhance your store's capabilities.
              </Text>
            </Box>
          </LegacyCard>
        </Box>
        <Layout>
          <Layout.Section>
            <Banner tone="info">
              <p>
                <strong>Quick Setup Guide:</strong> Complete these integrations
                to enable advanced shipping options and email marketing
                capabilities for your store.
              </p>
            </Banner>
          </Layout.Section>

          <Layout.Section>
            <BlockStack gap="400">
              <SetupCard
                title="Carrier Service"
                description="Configure your carrier service to provide custom shipping rates at checkout. This service handles dynamic rate calculations for your store."
                primaryAction={{
                  content: "Configure Carrier Service",
                  url: "/app/setup/carrier-service",
                }}
                secondaryAction={{
                  content: "Learn about carrier services",
                  url: "https://help.shopify.com/en/manual/shipping/rates-and-methods/custom-calculated-shipping",
                }}
                icon={<Icon source={TransferIcon} />}
                status="pending"
              />

              <SetupCard
                title="UPS Shipping Integration"
                description="Connect your UPS account to provide real-time shipping rates and accurate delivery estimates to your customers at checkout."
                primaryAction={{
                  content: "Configure UPS",
                  url: "/app/setup/ups",
                }}
                secondaryAction={{
                  content: "Learn about shipping",
                  url: "https://help.shopify.com/en/manual/shipping",
                }}
                disabled={true}
                icon={<Icon source={DeliveryIcon} />}
                status="pending"
              />

              <SetupCard
                title="Klaviyo Email Marketing"
                description="Integrate with Klaviyo to track customer behavior, segment your audience, and send personalized email campaigns that drive sales."
                primaryAction={{
                  content: "Configure Klaviyo",
                  url: "/app/setup/klaviyo",
                }}
                secondaryAction={{
                  content: "Learn about email marketing",
                  url: "https://help.shopify.com/en/manual/promoting-marketing/email-marketing",
                }}
                icon={<Icon source={EmailNewsletterIcon} />}
                status="pending"
              />

              <SetupCard
                title="Attentive SMS Marketing"
                description="Integrate with Attentive to capture SMS opt-ins, track customer events, and send targeted SMS campaigns for higher engagement and conversions."
                primaryAction={{
                  content: "Configure Attentive",
                  url: "/app/setup/attentive",
                }}
                secondaryAction={{
                  content: "Learn about SMS marketing",
                  url: "https://docs.attentivemobile.com/",
                }}
                icon={<Icon source={MobileIcon} />}
                status="pending"
              />

              <SetupCard
                title="Translation API"
                description="Configure AI translation services (DeepL, Azure AI Translation) for high-quality automated translations. Enable automatic translation of your store content into multiple languages."
                primaryAction={{
                  content: "Configure Translation",
                  url: "/app/setup/translation",
                }}
                secondaryAction={{
                  content: "Learn about Translation",
                  url: "https://shopify.dev/docs/apps/markets/translate-content",
                }}
                icon={<Icon source={LanguageTranslateIcon} />}
                status="pending"
              />

              <SetupCard
                title="Persisting Templates"
                description="Set up the metaobject system for managing persistent template configurations. This enables dynamic content management and template persistence across your store."
                primaryAction={{
                  content: "Configure Templates",
                  url: "/app/setup/persisting-templates",
                }}
                secondaryAction={{
                  content: "Learn about metaobjects",
                  url: "https://help.shopify.com/en/manual/metaobjects",
                }}
                icon={<Icon source={PageIcon} />}
                status="pending"
              />

              <SetupCard
                title="Package Protection"
                description="Configure package protection insurance for your customers. Choose between Shopify Plus dynamic pricing or standard multi-variant pricing based on your plan."
                primaryAction={{
                  content: "Configure Protection",
                  url: "/app/setup/package-protection",
                }}
                secondaryAction={{
                  content: "Learn about insurance",
                  url: "https://help.shopify.com/en/manual/shipping/understanding-shipping",
                }}
                icon={<Icon source={ShippingLabelIcon} />}
                status="pending"
              />

              <SetupCard
                title="Abandoned Checkout Management"
                description="Sync abandoned checkouts and configure offers to recover lost sales with personalized product recommendations."
                primaryAction={{
                  content: "Manage Abandoned Checkouts",
                  url: "/app/setup/abandoned-checkout",
                }}
                secondaryAction={{
                  content: "Learn more",
                  url: "#",
                }}
                icon={<Icon source={CartIcon} />}
                status="pending"
              />

              <SetupCard
                title="Products Discounter"
                description="Configure conditional product discounting based on cart total. Pairs a checkout UI pre-purchase offer with a cart transformer that adjusts pricing when the cart exceeds a threshold."
                primaryAction={{
                  content: "Configure Discounter",
                  url: "/app/setup/products-discounter",
                }}
                secondaryAction={{
                  content: "Learn about cart transforms",
                  url: "https://shopify.dev/docs/api/functions/reference/cart-transform",
                }}
                icon={<Icon source={CashDollarIcon} />}
                status="pending"
              />

              <SetupCard
                title="Promo Banner Timer"
                description="Create promotional banners with countdown timers, advanced targeting options, and scheduling. Perfect for flash sales, limited-time offers, and event promotions."
                primaryAction={{
                  content: "Manage Promo Banners",
                  url: "/app/setup/promo-banners",
                }}
                secondaryAction={{
                  content: "Learn about banners",
                  url: "https://help.shopify.com/en/manual/online-store/themes/theme-structure/theme-features",
                }}
                icon={<Icon source={NotificationIcon} />}
                status="pending"
              />
            </BlockStack>
          </Layout.Section>

          <Layout.Section>
            <Card>
              <Box padding="400">
                <BlockStack gap="300">
                  <Text variant="headingMd" as="h3">
                    Need assistance?
                  </Text>
                  <Text variant="bodyMd" as="p" tone="subdued">
                    Our documentation and support team are here to help you get
                    the most out of The Million Roses App.
                  </Text>
                  <InlineStack gap="200">
                    <Button variant="secondary">View Documentation</Button>
                    <Button variant="plain">Contact Support</Button>
                  </InlineStack>
                </BlockStack>
              </Box>
            </Card>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
