/**
 * GraphQL queries and mutations for price management operations
 */

// Get products with pricing information for bulk sync
export const BULK_GET_PRODUCTS_WITH_PRICES = `#graphql
  query BulkGetProductsWithPrices {
    products {
      edges {
        node {
          id
          title
          handle
          vendor
          productType
          tags
          status
          collections(first: 10) {
            edges {
              node {
                id
                title
                handle
              }
            }
          }
          variants {
            edges {
              node {
                id
                title
                sku
                price
                compareAtPrice
                inventoryQuantity
                inventoryItem {
                  id
                  unitCost {
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

// Get single product with pricing details
export const GET_PRODUCT_WITH_PRICES = `#graphql
  query GetProductWithPrices($id: ID!) {
    product(id: $id) {
      id
      title
      handle
      vendor
      productType
      tags
      status
      collections(first: 10) {
        edges {
          node {
            id
            title
            handle
          }
        }
      }
      variants(first: 100) {
        edges {
          node {
            id
            title
            sku
            price
            compareAtPrice
            inventoryQuantity
            inventoryItem {
              id
              unitCost {
                amount
                currencyCode
              }
            }
          }
        }
      }
    }
  }
`;

// Get products by collection
export const GET_PRODUCTS_BY_COLLECTION = `#graphql
  query GetProductsByCollection($collectionId: ID!, $first: Int!) {
    collection(id: $collectionId) {
      id
      title
      products(first: $first) {
        edges {
          node {
            id
            title
            handle
            variants(first: 100) {
              edges {
                node {
                  id
                  title
                  sku
                  price
                  compareAtPrice
                }
              }
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`;

// Bulk update variant prices
export const BULK_UPDATE_VARIANT_PRICES = `#graphql
  mutation BulkUpdateVariantPrices($productId: ID!, $mutations: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(
      productId: $productId
      variants: $mutations
    ) {
      productVariants {
        id
        price
        compareAtPrice
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// Rollback variant prices to previous values
export const ROLLBACK_VARIANT_PRICE = `#graphql
  mutation RollbackVariantPrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(productId: $productId, variants: $variants) {
      productVariants {
        id
        price
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// Get shop's currency settings
export const GET_SHOP_CURRENCY = `#graphql
  query GetShopCurrency {
    shop {
      id
      name
      currencyCode
      currencyFormats {
        moneyFormat
        moneyWithCurrencyFormat
      }
    }
  }
`;

// Search products by query for price management
export const SEARCH_PRODUCTS_FOR_PRICING = `#graphql
  query SearchProductsForPricing($query: String!, $first: Int!) {
    products(first: $first, query: $query) {
      edges {
        node {
          id
          title
          handle
          vendor
          productType
          tags
          variants(first: 100) {
            edges {
              node {
                id
                title
                sku
                price
                compareAtPrice
              }
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

// Get cost of goods for variants
export const GET_VARIANT_COSTS = `#graphql
  query GetVariantCosts($variantIds: [ID!]!) {
    nodes(ids: $variantIds) {
      ... on ProductVariant {
        id
        inventoryItem {
          id
          unitCost {
            amount
            currencyCode
          }
        }
      }
    }
  }
`;

// Update inventory item cost
export const UPDATE_INVENTORY_ITEM_COST = `#graphql
  mutation UpdateInventoryItemCost($id: ID!, $input: InventoryItemInput!) {
    inventoryItemUpdate(id: $id, input: $input) {
      inventoryItem {
        id
        unitCost {
          amount
          currencyCode
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// Get product metafields for price history
export const GET_PRODUCT_PRICE_HISTORY = `#graphql
  query GetProductPriceHistory($productId: ID!) {
    product(id: $productId) {
      id
      metafields(namespace: "price_management", first: 10) {
        edges {
          node {
            id
            key
            value
            type
          }
        }
      }
    }
  }
`;

// Create or update price history metafield
export const UPSERT_PRICE_HISTORY_METAFIELD = `#graphql
  mutation UpsertPriceHistoryMetafield($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        id
        key
        value
        type
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// Get product tags for filtering
export const GET_PRODUCT_TAGS = `#graphql
  query GetProductTags {
    productTags(first: 250) {
      edges {
        node
      }
    }
  }
`;

// Bulk query for products with all variant data
export const BULK_PRODUCTS_QUERY = `#graphql
  query BulkProductsQuery {
    products {
      edges {
        node {
          id
          title
          handle
          vendor
          productType
          tags
          status
          collections(first: 10) {
            edges {
              node {
                id
                title
                handle
              }
            }
          }
          variants {
            edges {
              node {
                id
                title
                sku
                barcode
                price
                compareAtPrice
                inventoryQuantity
                inventoryItem {
                  id
                  unitCost {
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

// Get collections for filtering
export const GET_COLLECTIONS = `#graphql
  query GetCollections($first: Int!) {
    collections(first: $first) {
      edges {
        node {
          id
          title
          handle
        }
      }
    }
  }
`;

// Get product types for filtering
export const GET_PRODUCT_TYPES = `#graphql
  query GetProductTypes($first: Int!) {
    productTypes(first: $first) {
      edges {
        node
      }
    }
  }
`;

// Get vendors for filtering
export const GET_VENDORS = `#graphql
  query GetVendors($first: Int!) {
    productVendors(first: $first) {
      edges {
        node
      }
    }
  }
`;

// Bulk mutation for updating variant prices (template)
export const BULK_VARIANT_UPDATE_MUTATION = `#graphql
  mutation BulkUpdateVariants($stagedUploadPath: String!) {
    bulkOperationRunMutation(
      mutation: "mutation productVariantUpdate($input: ProductVariantInput!) { productVariantUpdate(input: $input) { productVariant { id price compareAtPrice } userErrors { field message } } }",
      stagedUploadPath: $stagedUploadPath
    ) {
      bulkOperation {
        id
        status
      }
      userErrors {
        field
        message
      }
    }
  }
`;
