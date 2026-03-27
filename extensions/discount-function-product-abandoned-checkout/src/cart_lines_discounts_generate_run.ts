import type {
  RunInput,
  CartLinesDiscountsGenerateRunResult,
  ProductDiscountCandidate,
  ProductDiscountCandidateTarget,
  CartLine,
  ProductVariant
} from "../generated/api";
import {
  ProductDiscountSelectionStrategy
} from "../generated/api";

const ABANDONED_CHECKOUT_QUALIFIED_ATTRIBUTE = "__ABANDONED_CHECKOUT_QUALIFIED";

interface AbandonedCheckoutConfigJSON {
  enabled: boolean;
  variantIds: string[];
  discountCode: string;
  regexTest?: string;
  excludedProducts?: string;
  marketsConfig?: Array<{
    iso: string;
    min_cart_value: number;
  }>;
  metaobjectHandle: string;
  lastUpdated: string;
  metaobjectId: string;
}

const EMPTY_DISCOUNT: CartLinesDiscountsGenerateRunResult = {
  operations: [],
};

export function cartLinesDiscountsGenerateRun(input: RunInput): CartLinesDiscountsGenerateRunResult {
  if (!input?.cart?.lines?.length) {
    return EMPTY_DISCOUNT;
  }

  const abandonedCheckoutQualified = input.cart.attribute;

  if (!abandonedCheckoutQualified ||
    abandonedCheckoutQualified.key !== ABANDONED_CHECKOUT_QUALIFIED_ATTRIBUTE ||
    abandonedCheckoutQualified.value !== "true") {
    return EMPTY_DISCOUNT;
  }

  let config: AbandonedCheckoutConfigJSON | null = null;

  if (input.shop?.metafield?.jsonValue) {
    config = input.shop.metafield.jsonValue as AbandonedCheckoutConfigJSON;
  }

  if (!config || !config.discountCode || !config.variantIds) {
    return EMPTY_DISCOUNT;
  }

  if (!config.enabled) {
    return EMPTY_DISCOUNT;
  }

  const variantIds = config.variantIds.filter((id): id is string => Boolean(id && id.trim()));

  if (variantIds.length === 0) {
    return EMPTY_DISCOUNT;
  }

  if (config.marketsConfig && config.marketsConfig.length > 0) {
    const cartSubtotal = parseFloat(input.cart.cost.subtotalAmount.amount);
    const lowestMinValue = Math.min(...config.marketsConfig.map(market => market.min_cart_value));

    if (lowestMinValue > 0 && cartSubtotal < lowestMinValue) {
      return EMPTY_DISCOUNT;
    }
  }

  const cartLines = input.cart.lines as CartLine[];
  const cartVariantIds = cartLines.map((line: CartLine) => {
    if (line.merchandise.__typename === 'ProductVariant') {
      return (line.merchandise as ProductVariant).id;
    }
    return null;
  }).filter((id): id is string => Boolean(id));

  if (config.regexTest && config.regexTest.trim()) {
    try {
      const regex = new RegExp(config.regexTest);
      const hasMatchingProduct = cartLines.some((line: CartLine) => {
        if (line.merchandise.__typename === 'ProductVariant') {
          const merchandise = line.merchandise as ProductVariant;
          const productTitle = merchandise.product.title;
          const variantTitle = merchandise.title || '';
          return regex.test(productTitle) || regex.test(variantTitle);
        }
        return false;
      });

      if (!hasMatchingProduct) {
        return EMPTY_DISCOUNT;
      }
    } catch (error) {
      return EMPTY_DISCOUNT;
    }
  }

  if (config.excludedProducts && config.excludedProducts.trim()) {
    try {
      const excludeRegex = new RegExp(config.excludedProducts);
      const hasExcludedProduct = cartLines.some((line: CartLine) => {
        if (line.merchandise.__typename === 'ProductVariant') {
          const merchandise = line.merchandise as ProductVariant;
          const productTitle = merchandise.product.title;
          const variantTitle = merchandise.title || '';
          return excludeRegex.test(productTitle) || excludeRegex.test(variantTitle);
        }
        return false;
      });

      if (hasExcludedProduct) {
        return EMPTY_DISCOUNT;
      }
    } catch (error) {
    }
  }

  let targetVariantId: string | null = null;

  for (const variantId of variantIds) {
    if (cartVariantIds.includes(variantId)) {
      targetVariantId = variantId;
      break;
    }
  }

  if (!targetVariantId) {
    return EMPTY_DISCOUNT;
  }

  const targetCartLine = cartLines.find((line: CartLine) => {
    if (line.merchandise.__typename === 'ProductVariant') {
      return (line.merchandise as ProductVariant).id === targetVariantId;
    }
    return false;
  });

  if (!targetCartLine) {
    return EMPTY_DISCOUNT;
  }

  const discountCandidates: ProductDiscountCandidate[] = [
    {
      message: `FREE ${config.discountCode} - Abandoned Cart Offer`,
      targets: [
        {
          cartLine: {
            id: targetCartLine.id,
            quantity: 1
          }
        }
      ],
      value: {
        percentage: {
          value: 100
        }
      },
      ...(config.discountCode && {
        associatedDiscountCode: {
          code: config.discountCode
        }
      })
    }
  ];

  const operations: any[] = [];

  if (config.discountCode) {
    operations.push({
      enteredDiscountCodesAccept: {
        codes: [{ code: config.discountCode }]
      }
    });
  }

  operations.push({
    productDiscountsAdd: {
      candidates: discountCandidates,
      selectionStrategy: ProductDiscountSelectionStrategy.First
    }
  });

  return {
    operations
  };
}