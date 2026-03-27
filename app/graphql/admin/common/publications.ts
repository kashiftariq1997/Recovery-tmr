/**
 * Updates a publication with the given input.
 * @remarks
 * This mutation updates a publication and returns the updated publication ID.
 */
export const UPDATE_PUBLICATION = `#graphql
  mutation UpdatePublication($id: ID!, $input: PublicationUpdateInput!) {
    publicationUpdate(id: $id, input: $input) {
      publication {
        id
      }
      userErrors {
        field
        message
      }
    }
  }
`;