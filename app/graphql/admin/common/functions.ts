/**
 * Retrieves a list of Shopify functions.
 * @remarks
 * This query fetches a paginated list of Shopify functions with their configuration.
 */
export const GET_SHOPIFY_FUNCTIONS = `#graphql
  query GetShopifyFunctions($first: Int!, $apiType: String) {
    shopifyFunctions(first: $first, apiType: $apiType) {
      edges{
        node{
          id
          apiType
          apiVersion
          app{
            id
            title
            handle
          }
          appBridge{
            createPath
            detailsPath
          }
          appKey
          description
          inputQuery
          title
          useCreationUi
        }
      }
    }
  }
`;

/**
 * Retrieves details of a specific Shopify function by ID.
 * @remarks
 * This query fetches detailed information about a specific Shopify function.
 */
export const GET_SHOPIFY_FUNCTION = `#graphql
  query GetShopifyFunction($id: String!) {
    shopifyFunction(id: $id) {
      id
      apiType
      apiVersion
      app{
        id
        title
        handle
      }
      appBridge{
        createPath
        detailsPath
      }
      appKey
      description
      inputQuery
      title
      useCreationUi
    }
  }
`;

/**
 * Retrieves a list of cart transforms.
 * @remarks
 * This query fetches a paginated list of cart transforms with their configuration.
 */
export const GET_CART_TRANSFORMS = `#graphql
  query GetCartTransforms($first: Int!) {
    cartTransforms(first: $first) {
      edges {
        node {
          id
          functionId
          blockOnFailure
          metafield(namespace: "tmr_app", key: "function-configuration") {
            id
            value
          }
          metafields(first: 10) {
            edges {
              node {
                id
                namespace
                key
                value
              }
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
    }
  }
`;

/**
 * Creates a new cart transform.
 * @remarks
 * This mutation creates a cart transform for a given function.
 */
export const CREATE_CART_TRANSFORM = `#graphql
  mutation CreateCartTransform($functionId: String!, $blockOnFailure: Boolean, $metafields: [MetafieldInput!]) {
    cartTransformCreate(functionId: $functionId, blockOnFailure: $blockOnFailure, metafields: $metafields) {
      cartTransform {
        id
        functionId
        blockOnFailure
        metafield(namespace: "tmr_app", key: "function-configuration") {
          id
          value
        }
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

/**
 * Deletes a cart transform.
 * @remarks
 * This mutation deletes a cart transform by ID.
 */
export const DELETE_CART_TRANSFORM = `#graphql
  mutation DeleteCartTransform($id: ID!) {
    cartTransformDelete(id: $id) {
      deletedId
      userErrors {
        field
        message
        code
      }
    }
  }
`;

/**
 * Updates metafields for any resource.
 * @remarks
 * This mutation sets metafield values for any resource that implements HasMetafields.
 */
export const SET_METAFIELDS = `#graphql
  mutation SetMetafields($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        id
        namespace
        key
        type
        value
        jsonValue
        owner {
          ... on CartTransform {
            id
            functionId
          }
        }
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;