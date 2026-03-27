import { LegacyCard, Badge, Text, Box, Button, InlineStack, InlineGrid } from "@shopify/polaris";

interface OperationCardProps {
  /**
   * The title of the operation card
   */
  title: string;
  /**
   * The description that appears below the title
   */
  description: string;
  /**
   * The URL for the illustration
   */
  illustration: string;
  /**
   * The URL to navigate to when clicking the action button
   */
  url: string;
  /**
   * Optional badge to show the status of the operation
   * @default undefined
   */
  badge?: {
    content: string;
    tone: "info" | "success" | "warning" | "critical" | "attention" | "magic";
  };
}

/**
 * A reusable card component for displaying operations in the Kinkly Shop App
 */
export function OperationCard({
  title,
  description,
  illustration,
  url,
  badge,
}: OperationCardProps) {
  return (
    <LegacyCard>
      <Box padding="400">
        <Box
          paddingBlockEnd="400"
          borderBlockEndWidth="025"
          borderColor="border"
        >
          <InlineGrid columns={'auto 1fr'} gap="200">
            <img
              src={illustration}
              alt=""
              style={{ width: '32px', height: '32px' }}
            />
            <InlineStack align="space-between" blockAlign="center">
              <Text variant="headingMd" as="h3">
                {title}
              </Text>
              {badge && (
                <Badge tone={badge.tone}>{badge.content}</Badge>
              )}
            </InlineStack>
          </InlineGrid>
          <Text as="p" variant="bodyMd">
            {description}
          </Text>
        </Box>
        <Box paddingBlockStart="400">
          <Button
            variant="primary"
            url={url}
            disabled={badge?.content === "Deprecated"}
          >
            Dive in
          </Button>
        </Box>
      </Box>
    </LegacyCard >
  );
}
