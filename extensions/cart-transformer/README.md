# Unified Cart Transformer

A unified Shopify Function that orchestrates multiple cart transformation operations in a single function to work around Shopify's limitation of only one active cart transformer per app.

## Overview

This function combines multiple cart transformation operations:

- **Package Protection**: Dynamic pricing based on cart value percentage
- **Abandoned Cart Offer**: Sets qualifying products to $0.00 for abandoned cart scenarios

Each operation is modular, independently configurable, and can be enabled/disabled without affecting others.

## Architecture

### Modular Operations System

The function uses a modular architecture where each transformation is implemented as a separate operation module:

```
src/
├── operations/           # Individual operation modules
│   ├── packageProtection.ts
│   ├── abandonedCartOffer.ts
│   └── index.ts
├── types/               # Shared type definitions
│   ├── common.ts
│   ├── packageProtection.ts
│   ├── abandonedCartOffer.ts
│   └── index.ts
├── utils/               # Shared utilities
│   ├── cartHelpers.ts
│   ├── validation.ts
│   └── index.ts
└── run.ts               # Main orchestrator
```

### Operation Interface

Each operation implements the `CartTransformOperation` interface:

```typescript
interface CartTransformOperation {
  name: string;
  description: string;
  enabled: boolean;
  validate(input: RunInput): boolean;
  execute(input: RunInput, context: OperationContext): Promise<CartOperation[]>;
}
```

## Operations

### Package Protection Operation

**Purpose**: Applies dynamic pricing to package protection products based on cart value percentage.

**Configuration**: `$app:tmr_app.package_protection_config_json`

**Key Features**:
- Only operates when `implementationType` is `'plus'`
- Calculates protection price as percentage of cart value (excluding protection items and exempt items)
- Excludes items tagged with `tmr-app-protection-exempt`
- Validates configuration and cart state before execution

**Example Configuration**:
```json
{
  "enabled": true,
  "implementationType": "plus",
  "variantId": "gid://shopify/ProductVariant/123",
  "protectionPercentage": 5,
  "excludedMarkets": [],
  "metaobjectHandle": "package-protection-config"
}
```

### Abandoned Cart Offer Operation

**Purpose**: Sets qualifying products to $0.00 when cart has abandoned checkout qualification.

**Configuration**: `$app:tmr_app.abandoned_checkout_config_json`

**Key Features**:
- Requires `__ABANDONED_CHECKOUT_QUALIFIED` cart attribute set to `"true"`
- Only processes items with `__ABANDONED_CART_OFFER` line attribute set to `"true"`
- Supports market-specific minimum cart value requirements
- Supports regex-based product inclusion/exclusion rules

**Example Configuration**:
```json
{
  "enabled": true,
  "variantIds": ["gid://shopify/ProductVariant/456", "gid://shopify/ProductVariant/789"],
  "discountCode": "ABANDONED_OFFER",
  "regexTest": "rose|flower",
  "excludedProducts": "gift-card",
  "marketsConfig": [
    {"iso": "US", "min_cart_value": 50},
    {"iso": "CA", "min_cart_value": 65}
  ]
}
```

## Execution Flow

1. **Initialization**: Creates operation context from input
2. **Operation Loop**: For each registered operation:
   - Check if operation is enabled
   - Validate operation prerequisites
   - Execute operation if valid
   - Collect results and handle errors
3. **Result Combination**: Combines all operation results
4. **Summary Logging**: Logs execution summary and performance metrics

## Error Handling

- **Operation-Level**: Each operation handles its own errors and returns empty operations on failure
- **Function-Level**: Failed operations don't stop execution of other operations
- **Graceful Degradation**: Function continues with remaining operations if some fail

## Performance Features

- **Early Validation**: Operations skip execution if prerequisites aren't met
- **Minimal Processing**: Only processes relevant cart lines for each operation
- **Execution Timing**: Tracks and logs execution time for each operation
- **Efficient Queries**: Combined GraphQL query fetches all required data in one request

## GraphQL Query

The function uses a unified GraphQL query that includes all fields needed by all operations:

```graphql
query RunInput {
  shop {
    packageProtectionConfigJson: metafield(namespace: "$app:tmr_app", key: "package_protection_config_json") {
      jsonValue
    }
    abandonedCheckoutConfigJson: metafield(namespace: "$app:tmr_app", key: "abandoned_checkout_config_json") {
      type
      jsonValue
    }
  }
  cart {
    attribute(key: "__ABANDONED_CHECKOUT_QUALIFIED") {
      key
      value
    }
    lines {
      id
      quantity
      attribute(key: "__ABANDONED_CART_OFFER") {
        key
        value
      }
      merchandise {
        __typename
        ... on ProductVariant {
          id
          title
          product {
            id
            title
            hasTags(tags: ["tmr-app-protection-exempt"]) {
              hasTag
              tag
            }
          }
        }
      }
      cost {
        compareAtAmountPerQuantity { amount }
        amountPerQuantity { amount }
        subtotalAmount { amount currencyCode }
        totalAmount { amount }
      }
    }
  }
}
```

## Development Workflow

### Adding New Operations

1. **Create Singleton Function**: Develop and test the operation in isolation in `extensions/cart-transformer-{operation-name}/`
2. **Extract Operation Module**: Create operation module in `src/operations/{operationName}.ts`
3. **Add Types**: Define operation-specific types in `src/types/{operationName}.ts`
4. **Update GraphQL Query**: Add required fields to `src/run.graphql`
5. **Register Operation**: Add to operations registry in `src/run.ts`
6. **Test Integration**: Ensure no conflicts with existing operations

### Testing Strategy

- **Unit Tests**: Each operation module has comprehensive unit tests
- **Integration Tests**: Main function tested with multiple operations
- **Singleton Testing**: Individual operations tested in isolation
- **Error Scenarios**: Test graceful handling of configuration and execution errors

## Logging and Debugging

### Consistent Logging Pattern

All operations use consistent logging with operation name prefixes:

```typescript
console.log(`[${operation.name}] Starting execution`);
console.log(`[${operation.name}] Configuration:`, config);
console.log(`[${operation.name}] Generated ${operations.length} operations`);
```

### Execution Summary

The function logs comprehensive execution summaries:

```
Cart Transformer - Execution Summary:
  - Operations executed: 2
  - Successful: 2
  - Failed: 0
  - Total cart operations: 3
  - Total execution time: 45ms
```

### Debug Information

Each operation logs relevant debug information:
- Configuration validation results
- Cart line processing decisions
- Transformation calculations
- Performance metrics

## Configuration Management

### Shop Metafields

Each operation's configuration is stored in separate shop metafields:
- Package Protection: `$app:tmr_app.package_protection_config_json`
- Abandoned Cart Offer: `$app:tmr_app.abandoned_checkout_config_json`

### Configuration Validation

Each operation validates its own configuration:
- Required field presence
- Data type validation
- Business rule validation (e.g., percentage ranges)
- Dependency validation (e.g., variant ID existence)

## Deployment

### Production Deployment

1. Deploy the unified function as the active cart transformer
2. Configure each operation via shop metafields
3. Monitor execution logs for performance and errors
4. Use singleton functions for testing individual operations

### Maintenance

- **Singleton Functions**: Maintained for isolated testing and development
- **Main Function**: Updated for production changes
- **Configuration Updates**: Can be made without code changes via metafields
- **Operation Updates**: Test in singleton before updating main function

## Related Functions

### Singleton Functions (Development/Testing)

- `extensions/cart-transformer-package-protection/`: Package protection standalone function
- `extensions/cart-transformer-abandoned-cart-offer/`: Abandoned cart offer standalone function

These functions serve as:
- Development environments for new features
- Testing environments for operation validation
- Reference implementations for operation logic
- Backup implementations if needed

## Extension Configuration

- **API Version**: `2025-07`
- **Handle**: `cart-transformer-unified`
- **Target**: `purchase.cart-transform.run`
- **Type**: `function`

## Dependencies

- `@shopify/shopify_function`: `2.0.0`
- `vitest`: `2.1.9` (dev dependency)

## Files

- `src/run.ts`: Main orchestrator function
- `src/run.graphql`: Unified GraphQL query
- `src/run.test.ts`: Integration tests
- `src/operations/`: Individual operation modules
- `src/types/`: Type definitions
- `src/utils/`: Shared utilities
- `generated/api.ts`: Generated GraphQL types
- `schema.graphql`: Function schema
- `shopify.extension.toml`: Extension configuration
