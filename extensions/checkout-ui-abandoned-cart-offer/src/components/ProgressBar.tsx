import {
  BlockStack,
  InlineLayout,
  Text,
  Progress,
  useApi,
  useTranslate,
  Badge,
} from "@shopify/ui-extensions-react/checkout";
import { ProgressBarProps } from "../Types";

export function ThresholdProgress({ currentValue, targetValue, currency, isClaimed = false }: ProgressBarProps) {
  const translate = useTranslate();
  const { i18n } = useApi();

  const progress = Math.min((currentValue / targetValue) * 100, 100);
  const remaining = Math.max(targetValue - currentValue, 0);
  const isQualified = currentValue >= targetValue;

  let statusText;
  if (isClaimed) {
    statusText = <Badge>{translate('offer.progress.claimed')}</Badge>;
  } else if (isQualified) {
    statusText = <Badge>{translate('offer.progress.qualified')}</Badge>;
  } else {
    statusText = <Badge tone="subdued">{translate('offer.progress.remaining', { amount: i18n.formatCurrency(remaining) })}</Badge>;
  }

  return (
    <BlockStack spacing="tight">
      <InlineLayout
        columns={['fill', 'auto']}
        blockAlignment="center"
      >
        <Text size="small" appearance="subdued">
          {translate('offer.progress.label')}
        </Text>
        <Text size="small" emphasis="bold" appearance={isClaimed ? "success" : undefined}>
          {statusText}
        </Text>
      </InlineLayout>
      <Progress value={isClaimed ? 100 : progress} max={100} />
      {!isClaimed && remaining > 0 && (
        <Text size="small" appearance="subdued">
          {translate('offer.progress.description', {
            amount: i18n.formatCurrency(targetValue),
            remaining: i18n.formatCurrency(remaining)
          })}
        </Text>
      )}
    </BlockStack>
  );
}
