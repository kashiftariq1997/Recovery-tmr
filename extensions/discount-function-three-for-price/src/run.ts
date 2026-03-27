import type {
  CartLinesDiscountsGenerateRunResult,
  ProductDiscountCandidate,
  ProductDiscountCandidateTarget,
  RunInput
} from "../generated/api";
import {
  ProductDiscountSelectionStrategy
} from "../generated/api";

interface Configuration {
  targetPrice?: number;
  titleKeyword?: string;
  minimumQuantity?: number;
}

const EMPTY_RESULT: CartLinesDiscountsGenerateRunResult = {
  operations: [],
};

interface GroupedItem {
  cartLineId: string;
  quantity: number;
  currentPrice: number;
}

function extractKeywordFromTitle(title: string, titleKeyword?: string): string | null {
  if (!titleKeyword) return null;

  const lowerTitle = title.toLowerCase();
  const lowerKeyword = titleKeyword.toLowerCase();

  if (lowerTitle.includes(lowerKeyword)) {
    return titleKeyword;
  }

  return null;
}

export function run(input: RunInput): CartLinesDiscountsGenerateRunResult {
  const configuration: Configuration = JSON.parse(
    input?.discount?.metafield?.value ?? "{}"
  );

  const targetPrice = configuration.targetPrice || 100;
  const minimumQuantity = configuration.minimumQuantity || 3;
  const titleKeyword = configuration.titleKeyword;

  if (!titleKeyword) {
    return EMPTY_RESULT;
  }

  const groupedByKeyword: Map<string, GroupedItem[]> = new Map();

  for (const cartLine of input.cart.lines) {
    if (!cartLine.merchandise || cartLine.merchandise.__typename !== "ProductVariant") {
      continue;
    }

    const hasExcludedTag = cartLine.merchandise.product?.hasTags?.some(
      tagObject => (
        (tagObject.tag === "shipping-protection-plus" || tagObject.tag === "tmr-app-discount-exempt")
        && tagObject.hasTag
      )
    );

    if (hasExcludedTag) {
      continue;
    }

    if (!cartLine.cost?.amountPerQuantity?.amount) {
      continue;
    }

    const productTitle = cartLine.merchandise.product?.title || "";
    const variantTitle = cartLine.merchandise.title || "";
    const fullTitle = `${productTitle} ${variantTitle}`;

    const matchedKeyword = extractKeywordFromTitle(fullTitle, titleKeyword);

    if (!matchedKeyword) {
      continue;
    }

    const currentPrice = Number(cartLine.cost.amountPerQuantity.amount);

    if (!groupedByKeyword.has(matchedKeyword)) {
      groupedByKeyword.set(matchedKeyword, []);
    }

    const items = groupedByKeyword.get(matchedKeyword);
    if (!items) continue;

    for (let i = 0; i < cartLine.quantity; i++) {
      items.push({
        cartLineId: cartLine.id,
        quantity: 1,
        currentPrice: currentPrice
      });
    }
  }

  const candidates: ProductDiscountCandidate[] = [];

  for (const [_keyword, items] of groupedByKeyword.entries()) {
    if (items.length < minimumQuantity) {
      continue;
    }

    items.sort((a, b) => b.currentPrice - a.currentPrice);

    const groupsOfThree = Math.floor(items.length / minimumQuantity);

    for (let groupIndex = 0; groupIndex < groupsOfThree; groupIndex++) {
      const startIndex = groupIndex * minimumQuantity;
      const groupItems = items.slice(startIndex, startIndex + minimumQuantity);

      for (const item of groupItems) {
        if (item.currentPrice <= targetPrice) {
          continue;
        }

        const discountAmount = item.currentPrice - targetPrice;
        const discountPercentage = (discountAmount / item.currentPrice) * 100;

        const target: ProductDiscountCandidateTarget = {
          cartLine: {
            id: item.cartLineId,
            quantity: 1
          }
        };

        candidates.push({
          targets: [target],
          value: {
            percentage: {
              value: parseFloat(discountPercentage.toFixed(2))
            }
          }
        });
      }
    }
  }

  if (candidates.length === 0) {
    return EMPTY_RESULT;
  }

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: candidates,
          selectionStrategy: ProductDiscountSelectionStrategy.All
        }
      }
    ]
  };
}
