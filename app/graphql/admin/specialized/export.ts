/**
 * GraphQL queries for product export functionality
 */

/**
 * Query to fetch all products for standard export format
 */
export const EXPORT_PRODUCTS_QUERY = `#graphql
  query ExportProducts {
    products(query: "publishable_status:online_store_channel") {
      edges {
        node {
          id
          title
          onlineStoreUrl
          hasOnlyDefaultVariant
          handle
          options{
            id
            name
            position
            values
          }
          vendor
          status
          onlineStoreUrl
          __typename
          variants{
            edges{
              node{
                id
                title
                sku
                barcode
                image{
                  id
                  altText
                  url
                }
                price
                compareAtPrice
                inventoryQuantity
                sellableOnlineQuantity
                availableForSale
                inventoryPolicy
                inventoryItem{
                  tracked
                  requiresShipping
                  unitCost{
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
          seo{
            title
            description
          }
          vendor
          productCategory{
            productTaxonomyNode{
              id
              name
              fullName
              isLeaf
              isRoot
            }
          }
          description
          descriptionHtml
          productType
          tags
          metafields(namespace: "custom") {
            edges{
              node{
                id
                namespace
                key
                value
              }
            }
          }
          createdAt
          updatedAt
        }
      }
    }
  }
`;