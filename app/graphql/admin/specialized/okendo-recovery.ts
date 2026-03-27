/**
 * GraphQL queries for Okendo review recovery operations
 */

/**
 * GraphQL query to fetch all products with variants for matching
 * Used in Okendo CSV review recovery to match old product IDs/SKUs with current ones
 */
export const GET_ALL_PRODUCTS_FOR_MATCHING = `#graphql
  query GetAllProductsForMatching {
    products {
      edges {
        node {
          id
          handle
          title
          variants {
            edges {
              node {
                id
                sku
              }
            }
          }
        }
      }
    }
  }
`;
