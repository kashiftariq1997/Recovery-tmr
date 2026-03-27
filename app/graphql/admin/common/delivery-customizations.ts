/**
 * Retrieves a list of delivery customizations.
 * @remarks
 * This query fetches a paginated list of delivery customizations with their basic information.
 */
export const GET_DELIVERY_CUSTOMIZATIONS = `#graphql
  query GetDeliveryCustomizations($first: Int!, $query: String) {
    deliveryCustomizations(first: $first, query: $query) {
      edges{
        node{
          id
          enabled
          title
          functionId
          errorHistory{
            errorsFirstOccurredAt
            firstOccurredAt
            hasBeenSharedSinceLastError
            hasSharedRecentErrors
          }
        }
      }
    }
  }
`;

/**
 * Creates a new delivery customization.
 * @remarks
 * This mutation creates a delivery customization and returns the created customization.
 */
export const CREATE_DELIVERY_CUSTOMIZATION = `#graphql
  mutation CreateDeliveryCustomization($deliveryCustomization: DeliveryCustomizationInput!) {
    deliveryCustomizationCreate(deliveryCustomization: $deliveryCustomization) {
      deliveryCustomization {
        id
        title
        enabled
        functionId
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Updates an existing delivery customization.
 * @remarks
 * This mutation updates a delivery customization and returns the updated customization.
 */
export const UPDATE_DELIVERY_CUSTOMIZATION = `#graphql
  mutation UpdateDeliveryCustomization($deliveryCustomization: DeliveryCustomizationInput!, $id: ID!) {
    deliveryCustomizationUpdate(deliveryCustomization: $deliveryCustomization, id: $id) {
      deliveryCustomization {
        id
        enabled
        title
        functionId
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Deletes a delivery customization with the given ID.
 * @remarks
 * This mutation deletes a delivery customization and returns the ID of the deleted customization.
 */
export const DELETE_DELIVERY_CUSTOMIZATION = `#graphql
  mutation DeleteDeliveryCustomization($id: ID!) {
    deliveryCustomizationDelete(id: $id) {
      deletedId
      userErrors {
        field
        message
      }
    }
  }
`;