/**
 * GraphQL queries and mutations for fulfillment operations
 * Following the .cursorrules structure for GraphQL organization
 */

export const GET_ORDER_FOR_FULFILLMENT_CHECK = `#graphql
  query GetOrderForFulfillmentCheck($orderId: ID!) {
    order(id: $orderId) {
      id
      name
      displayFulfillmentStatus
      fulfillmentOrders(first: 10) {
        edges {
          node {
            id
            status
            lineItems(first: 250) {
              edges {
                node {
                  id
                  totalQuantity
                  remainingQuantity
                  productTitle
                  variantTitle
                  variant {
                    id
                    product {
                      id
                      tags
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export const CREATE_FULFILLMENT = `#graphql
  mutation CreateFulfillment($fulfillment: FulfillmentInput!) {
    fulfillmentCreate(fulfillment: $fulfillment) {
      fulfillment {
        id
        status
        trackingInfo {
          company
          number
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const GET_ORDERS_FOR_PACKAGE_PROTECTION_FULFILLMENT = `#graphql
  query GetOrdersForPackageProtectionFulfillment {
    orders(first: 250, query: "fulfillment_status:partial OR fulfillment_status:unfulfilled") {
      edges {
        node {
          id
          name
          createdAt
          displayFulfillmentStatus
          lineItems(first: 50) {
            edges {
              node {
                id
                name
                quantity
                unfulfilledQuantity
                variant {
                  id
                  product {
                    id
                    title
                  }
                }
              }
            }
          }
          fulfillmentOrders(first: 50) {
            edges {
              node {
                id
                status
                requestStatus
                lineItems(first: 50) {
                  edges {
                    node {
                      id
                      totalQuantity
                      remainingQuantity
                      variant {
                        id
                        product {
                          id
                          title
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export const GET_ORDER_FULFILLMENT_INSIGHTS = `#graphql
  query GetOrderFulfillmentInsights($orderId: ID!) {
    order(id: $orderId) {
      id
      createdAt
      fulfillments(first: 10) {
        id
        name
        createdAt
        deliveredAt
        estimatedDeliveryAt
        inTransitAt
        updatedAt
        status
        displayStatus
        service {
          serviceName
        }
        events(first: 250) {
          edges {
            node {
              id
              createdAt
              estimatedDeliveryAt
              happenedAt
              status
              message
            }
          }
        }
        trackingInfo(first: 250) {
          company
          number
          url
        }
      }
    }
  }
`;