/**
 * GraphQL queries for product variant operations
 */

export const GET_PRODUCT_DEFAULT_VARIANT = `#graphql
  query GetProductDefaultVariant($id: ID!) {
    product(id: $id) {
      id
      title
      defaultVariant: variants(first: 1) {
        edges {
          node {
            id
          }
        }
      }
    }
  }
`;

export const GET_VARIANT_INFO = `#graphql
  query GetVariantInfo($id: ID!) {
    productVariant(id: $id) {
      id
      title
      sku
      price
      compareAtPrice
      product {
        id
        title
        featuredMedia {
          preview {
            image {
              url
              altText
            }
          }
        }
      }
    }
  }
`;

// Update variant prices for a product (used in price updates and rollbacks)
export const UPDATE_VARIANT_PRICE = `#graphql
  mutation UpdateVariantPrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(productId: $productId, variants: $variants) {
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
