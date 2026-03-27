/**
 * Retrieves basic product information by ID.
 * @remarks
 * This query fetches essential product details including id, title, handle, description, vendor, and status.
 */
export const GET_PRODUCT = `#graphql
  query GetProduct($id: ID!) {
    product(id: $id) {
      id
      title
      handle
      description
      descriptionHtml
      vendor
      productType
      status
      onlineStoreUrl
      featuredMedia {
        id
        preview {
          image {
            url
            width
            height
          }
        }
      }
      options {
        id
        name
        values
      }
    }
  }
`;

/**
 * Retrieves detailed product information including variants and metafields.
 * @remarks
 * This query fetches comprehensive product data with variants and metafields in the tmr_app namespace.
 */
export const GET_PRODUCT_DETAILED = `#graphql
  query GetProductDetailed($id: ID!, $variantsFirst: Int!, $metafieldsFirst: Int!) {
    product(id: $id) {
      id
      title
      handle
      description
      descriptionHtml
      vendor
      productType
      status
      onlineStoreUrl
      featuredMedia {
        id
        preview {
          image {
            url
            width
            height
          }
        }
      }
      options {
        id
        name
        values
      }
      variants(first: $variantsFirst) {
        edges {
          node {
            id
            title
            price
            compareAtPrice
            sku
            inventoryQuantity
            selectedOptions {
              name
              value
            }
            image {
              id
              url
              altText
            }
          }
        }
      }
      metafields(first: $metafieldsFirst, namespace: "tmr_app") {
        edges {
          node {
            id
            key
            value
            definition {
              id
            }
          }
        }
      }
    }
  }
`;

/**
 * Searches for products by query parameters.
 * @remarks
 * This query searches for products based on query string and returns basic product information.
 */
export const SEARCH_PRODUCTS = `#graphql
  query SearchProducts($query: String!, $first: Int!) {
    products(query: $query, first: $first) {
      edges {
        node {
          id
          title
          handle
          status
          tags
          productType
          vendor
          variants(first: 5) {
            edges {
              node {
                id
                title
                price
                sku
              }
            }
          }
        }
      }
    }
  }
`;

/**
 * Retrieves a product variant by ID.
 * @remarks
 * This query fetches detailed information about a specific product variant.
 */
export const GET_PRODUCT_VARIANT = `#graphql
  query GetProductVariant($id: ID!) {
    productVariant(id: $id) {
      id
      title
      price
      compareAtPrice
      sku
      inventoryQuantity
      selectedOptions {
        name
        value
      }
      image {
        id
        url
        altText
      }
      product {
        id
        title
        handle
      }
    }
  }
`;

/**
 * Creates or updates a product with variants in a single operation.
 * @remarks
 * This mutation creates a product with all its variants and options in one call.
 * This is the preferred method for creating products with multiple variants.
 */
export const PRODUCT_SET = `#graphql
  mutation ProductSet($input: ProductSetInput!) {
    productSet(input: $input) {
      product {
        id
        title
        handle
        description
        vendor
        productType
        status
        tags
        options {
          id
          name
          values
        }
        variants(first: 100) {
          edges {
            node {
              id
              title
              price
              compareAtPrice
              sku
              selectedOptions {
                name
                value
              }
            }
          }
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Publishes a product to specific publications/channels.
 * @remarks
 * This mutation allows publishing a product to specific sales channels (like Online Store)
 * using the modern publishablePublish API with publication IDs.
 */
export const PRODUCT_PUBLISH = `#graphql
  mutation ProductPublish($id: ID!, $input: [PublicationInput!]!) {
    publishablePublish(id: $id, input: $input) {
      publishable {
        publishedOnCurrentPublication
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Retrieves all available publications to find specific publications like Online Store.
 * @remarks
 * This query fetches all publications with their id and name for publication targeting.
 */
export const GET_PUBLICATIONS = `#graphql
  query GetPublications($first: Int!) {
    publications(first: $first) {
      edges {
        node {
          id
          name
        }
      }
    }
  }
`;

/**
 * Deletes a product with the given ID.
 * @remarks
 * This mutation deletes a product and returns whether the operation was successful.
 */
export const DELETE_PRODUCT = `#graphql
  mutation DeleteProduct($input: ProductDeleteInput!) {
    productDelete(input: $input) {
      deletedProductId
      userErrors {
        field
        message
      }
    }
  }
`;