export const SP_PAYMENTS_PAYMENT_CUSTOMIZATIONS = `#graphql
  query SPPaymentsPaymentCustomizations($first: Int!, $query: String) {
    paymentCustomizations(first: $first, query: $query) {
      edges{
        node{
          id
          enabled
          title
          functionId
          configMetafield: metafield(namespace: "tmr_app", key: "function-configuration"){
            id
            namespace
            key
            type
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

export const SP_PAYMENTS_PAYMENT_CUSTOMIZATION_UPDATE = `#graphql
  mutation SPPaymentsPaymentCustomizationUpdate($paymentCustomization: PaymentCustomizationInput!, $id: ID!) {
    paymentCustomizationUpdate(paymentCustomization: $paymentCustomization, id: $id) {
      paymentCustomization {
        id
        enabled
        title
        functionId
        configMetafield: metafield(namespace: "tmr_app", key: "function-configuration"){
          id
          namespace
          key
          type
          value
          jsonValue
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;