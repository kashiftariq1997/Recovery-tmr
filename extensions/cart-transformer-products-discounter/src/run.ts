import type { CartTransformRunResult, Operation, RunInput } from "../generated/api";

interface ProductsDiscounterConfig {
  enabled: boolean;
  variantId: string;
  minCartTotal: number;
  discountedPrice: number;
  originalPrice: number;
  metaobjectHandle?: string;
  metaobjectId?: string;
  lastUpdated?: string;
}

const NO_CHANGES: CartTransformRunResult = {
  operations: [],
};

export function run(input: RunInput): CartTransformRunResult {
  const configData = input?.shop?.productsDiscounterConfigJson?.jsonValue;
  if (!configData) return NO_CHANGES;

  const config: ProductsDiscounterConfig = configData;

  if (!config.enabled) return NO_CHANGES;
  if (!config.variantId || !config.discountedPrice || !config.minCartTotal) return NO_CHANGES;
  if (!input?.cart?.lines?.length) return NO_CHANGES;

  const targetVariantId = config.variantId;
  let targetCartLineId: string | null = null;
  let cartTotal = 0;

  for (const line of input.cart.lines) {
    if (
      line.merchandise?.__typename === "ProductVariant" &&
      line.merchandise.id === targetVariantId
    ) {
      targetCartLineId = line.id;
      continue;
    }
    cartTotal += parseFloat(line.cost.subtotalAmount.amount) || 0;
  }

  if (!targetCartLineId) return NO_CHANGES;

  if (cartTotal < config.minCartTotal) return NO_CHANGES;

  const operations: Operation[] = [
    {
      lineUpdate: {
        cartLineId: targetCartLineId,
        price: {
          adjustment: {
            fixedPricePerUnit: {
              amount: config.discountedPrice.toFixed(2),
            },
          },
        },
      },
    },
  ];

  return { operations };
}
