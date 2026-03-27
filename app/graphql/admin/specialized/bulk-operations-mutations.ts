export const BULK_MUTATION_PUBLISH = `#graphql
  mutation bulkMutationPublish($id: ID!, $input: [PublicationInput!]!) {
    publishablePublish(id: $id, input: $input) {
      publishable {
        ... on Product {
          id
          title
        }
        ... on Collection {
          id
          title
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const BULK_MUTATION_UNPUBLISH = `#graphql
  mutation bulkMutationUnpublish($id: ID!, $input: [PublicationInput!]!) {
    publishableUnpublish(id: $id, input: $input) {
      publishable {
        ... on Product {
          id
          title
        }
        ... on Collection {
          id
          title
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;