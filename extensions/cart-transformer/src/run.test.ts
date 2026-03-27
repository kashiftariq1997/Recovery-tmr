import { describe, it, expect } from 'vitest';
import { run } from './run';
import type { FunctionRunResult } from '../generated/api';

describe('Unified Cart Transformer', () => {
  it('returns no operations when cart is empty', () => {
    const result = run({
      shop: {},
      cart: {
        lines: []
      }
    } as any);
    const expected: FunctionRunResult = { operations: [] };

    expect(result).toEqual(expected);
  });

  it('returns no operations when no configurations are present', () => {
    const result = run({
      shop: {},
      cart: {
        lines: [
          {
            id: 'test-line-1',
            quantity: 1,
            merchandise: {
              __typename: 'ProductVariant',
              id: 'gid://shopify/ProductVariant/123',
              title: 'Test Product',
              product: {
                id: 'gid://shopify/Product/456',
                title: 'Test Product',
                hasTags: []
              }
            },
            cost: {
              amountPerQuantity: { amount: '10.00' },
              subtotalAmount: { amount: '10.00', currencyCode: 'USD' },
              totalAmount: { amount: '10.00' }
            }
          }
        ]
      }
    } as any);
    const expected: FunctionRunResult = { operations: [] };

    expect(result).toEqual(expected);
  });

  it('handles operation failures gracefully', () => {
    const result = run({
      shop: {
        packageProtectionConfigJson: {
          jsonValue: {
            enabled: true,
            implementationType: 'plus',
            variantId: 'invalid-variant',
            protectionPercentage: 5
          }
        }
      },
      cart: {
        lines: []
      }
    } as any);

    // Should not throw and should return empty operations
    expect(result).toBeDefined();
    expect(result.operations).toEqual([]);
  });
});