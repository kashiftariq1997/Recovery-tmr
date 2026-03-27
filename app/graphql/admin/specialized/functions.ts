export const SP_FUNCTIONS_DELIVERY_CUSTOMIZATIONS = `#graphql
  query DeliveryCustomizationsSpecializedFunctions($first: Int!, $query: String) {
    deliveryCustomizations(first: $first, query: $query) {
      edges{
        node{
          id
          enabled
          title
          functionId
          metafield(namespace: "tmr_app", key: "additional_information"){
            id
            namespace
            key
            type
            value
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

export const SP_FUNCTIONS_DELIVERY_CUSTOMIZATION_UPDATE = `#graphql
  mutation DeliveryCustomizationUpdateSpecializedFunctions($deliveryCustomization: DeliveryCustomizationInput!, $id: ID!) {
    deliveryCustomizationUpdate(deliveryCustomization: $deliveryCustomization, id: $id) {
      deliveryCustomization {
        id
        enabled
        title
        functionId
        metafield(namespace: "tmr_app", key: "additional_information"){
          id
          namespace
          key
          type
          value
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;