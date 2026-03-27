import { describe, expect, it } from "vitest";
import type { RunInput } from "../generated/api";
import { ProductDiscountSelectionStrategy } from "../generated/api";
import { run } from "./run";

describe("Three for Price Discount Function", () => {
  it("should return empty result when no configuration is provided", () => {
    const input: RunInput = {
      presentmentCurrencyRate: "1.0",
      cart: {
        lines: []
      },
      discount: {
        metafield: null
      }
    } as RunInput;

    const result = run(input);

    expect(result.operations).toHaveLength(0);
  });

  it("should apply discount to 3 products with matching title keyword", () => {
    const input = {
      presentmentCurrencyRate: "1.0",
      cart: {
        lines: [
          {
            id: "line1",
            quantity: 1,
            cost: {
              amountPerQuantity: {
                amount: "150.00",
                currencyCode: "EUR"
              }
            },
            merchandise: {
              __typename: "ProductVariant" as const,
              id: "variant1",
              title: "Red Roses",
              product: {
                id: "product1",
                handle: "baby-heart-box",
                title: "Baby Heart Box",
                hasTags: [
                  { tag: "shipping-protection-plus", hasTag: false },
                  { tag: "tmr-app-discount-exempt", hasTag: false }
                ]
              }
            }
          },
          {
            id: "line2",
            quantity: 1,
            cost: {
              amountPerQuantity: {
                amount: "150.00",
                currencyCode: "EUR"
              }
            },
            merchandise: {
              __typename: "ProductVariant" as const,
              id: "variant2",
              title: "Pink Roses",
              product: {
                id: "product2",
                handle: "baby-heart-box",
                title: "Baby Heart Box",
                hasTags: [
                  { tag: "shipping-protection-plus", hasTag: false },
                  { tag: "tmr-app-discount-exempt", hasTag: false }
                ]
              }
            }
          },
          {
            id: "line3",
            quantity: 1,
            cost: {
              amountPerQuantity: {
                amount: "150.00",
                currencyCode: "EUR"
              }
            },
            merchandise: {
              __typename: "ProductVariant" as const,
              id: "variant3",
              title: "White Roses",
              product: {
                id: "product3",
                handle: "baby-heart-box",
                title: "Baby Heart Box",
                hasTags: [
                  { tag: "shipping-protection-plus", hasTag: false },
                  { tag: "tmr-app-discount-exempt", hasTag: false }
                ]
              }
            }
          }
        ]
      },
      discount: {
        metafield: {
          value: JSON.stringify({
            targetPrice: 100,
            titleKeyword: "Baby Heart",
            minimumQuantity: 3
          })
        }
      }
    } as RunInput;

    const result = run(input);

    expect(result.operations).toHaveLength(1);
    expect(result.operations[0].productDiscountsAdd).toBeDefined();
    expect(result.operations[0].productDiscountsAdd?.candidates).toHaveLength(3);
    expect(result.operations[0].productDiscountsAdd?.selectionStrategy).toBe(ProductDiscountSelectionStrategy.All);
  });

  it("should not apply discount when less than 3 products", () => {
    const input = {
      presentmentCurrencyRate: "1.0",
      cart: {
        lines: [
          {
            id: "line1",
            quantity: 2,
            cost: {
              amountPerQuantity: {
                amount: "150.00",
                currencyCode: "EUR"
              }
            },
            merchandise: {
              __typename: "ProductVariant" as const,
              id: "variant1",
              title: "Red Roses",
              product: {
                id: "product1",
                handle: "baby-heart-box",
                title: "Baby Heart Box",
                hasTags: [
                  { tag: "shipping-protection-plus", hasTag: false },
                  { tag: "tmr-app-discount-exempt", hasTag: false }
                ]
              }
            }
          }
        ]
      },
      discount: {
        metafield: {
          value: JSON.stringify({
            targetPrice: 100,
            titleKeyword: "Baby Heart",
            minimumQuantity: 3
          })
        }
      }
    } as RunInput;

    const result = run(input);

    expect(result.operations).toHaveLength(0);
  });
});
