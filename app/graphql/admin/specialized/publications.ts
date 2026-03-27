/**
 * GraphQL queries and mutations for publication operations
 */

/**
 * Bulk query to get all products for bulk operations
 * Used for publishing all products to a publication
 */
export const BULK_GET_ALL_PRODUCTS = `#graphql
  query BulkGetAllProducts {
    products {
      edges {
        node {
          id
          handle
          title
          status
        }
      }
    }
  }
`;

/**
 * Bulk query to get products published in a specific publication
 * Used for unpublishing all products from a publication
 */
export const BULK_GET_PRODUCTS_IN_PUBLICATION = `#graphql
  query BulkGetProductsInPublication($publicationId: ID!) {
    publication(id: $publicationId) {
      products {
        edges {
          node {
            id
            handle
            title
            status
          }
        }
      }
    }
  }
`;

export const PUBLISHABLE_PUBLISH = `#graphql
  mutation PublishablePublish($id: ID!, $input: [PublicationInput!]!) {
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

export const PUBLISHABLE_UNPUBLISH = `#graphql
  mutation PublishableUnpublish($id: ID!, $input: [PublicationInput!]!) {
    publishableUnpublish(id: $id, input: $input) {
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

export const BULK_GET_ALL_COLLECTIONS = `#graphql
  query BulkGetAllCollections {
    collections {
      edges {
        node {
          id
          handle
          title
        }
      }
    }
  }
`;

export const BULK_GET_COLLECTIONS_IN_PUBLICATION = `#graphql
  query BulkGetCollectionsInPublication {
    publication(id: "PUBLICATION_ID_PLACEHOLDER") {
      collections {
        edges {
          node {
            id
            handle
            title
          }
        }
      }
    }
  }
`;
