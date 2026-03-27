/**
 * Retrieves a list of payment customizations.
 * @remarks
 * This query fetches a paginated list of payment customizations with their basic information.
 */
export const GET_PAYMENT_CUSTOMIZATIONS = `#graphql
  query GetPaymentCustomizations($first: Int!, $query: String) {
    paymentCustomizations(first: $first, query: $query) {
      edges{
        node{
          id
          enabled
          title
          functionId
          metafield(namespace: "tmr_app", key: "function-configuration") {
            value
            jsonValue
          }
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
 * Creates a new payment customization.
 * @remarks
 * This mutation creates a payment customization and returns the created customization.
 */
export const CREATE_PAYMENT_CUSTOMIZATION = `#graphql
  mutation CreatePaymentCustomization($paymentCustomization: PaymentCustomizationInput!) {
    paymentCustomizationCreate(paymentCustomization: $paymentCustomization) {
      paymentCustomization {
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
 * Updates an existing payment customization.
 * @remarks
 * This mutation updates a payment customization and returns the updated customization.
 */
export const UPDATE_PAYMENT_CUSTOMIZATION = `#graphql
  mutation UpdatePaymentCustomization($paymentCustomization: PaymentCustomizationInput!, $id: ID!) {
    paymentCustomizationUpdate(paymentCustomization: $paymentCustomization, id: $id) {
      paymentCustomization {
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
 * Deletes a payment customization with the given ID.
 * @remarks
 * This mutation deletes a payment customization and returns the ID of the deleted customization.
 */
export const DELETE_PAYMENT_CUSTOMIZATION = `#graphql
  mutation DeletePaymentCustomization($id: ID!) {
    paymentCustomizationDelete(id: $id) {
      deletedId
      userErrors {
        field
        message
      }
    }
  }
`;
