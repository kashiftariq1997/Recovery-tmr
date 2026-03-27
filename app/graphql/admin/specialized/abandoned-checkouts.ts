export const GET_ABANDONED_CHECKOUTS = `#graphql
  query GetAbandonedCheckouts($first: Int!, $after: String) {
    abandonedCheckouts(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      edges {
        node {
          id
          abandonedCheckoutUrl
          customer {
            id
            defaultEmailAddress {
              emailAddress
            }
            defaultPhoneNumber {
              phoneNumber
            }
          }
          totalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          subtotalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          lineItems(first: 50) {
            edges {
              node {
                id
                title
                quantity
                variant {
                  id
                  title
                  product {
                    id
                    title
                    handle
                  }
                }
              }
            }
          }
          shippingAddress {
            firstName
            lastName
            address1
            address2
            city
            province
            country
            zip
            phone
          }
          billingAddress {
            firstName
            lastName
            address1
            address2
            city
            province
            country
            zip
            phone
          }
          createdAt
          updatedAt
        }
      }
    }
  }
`;

/**
 * Bulk query to get all abandoned checkouts for bulk operations
 * Used for syncing all abandoned checkouts without pagination
 */
export const BULK_GET_ABANDONED_CHECKOUTS = `#graphql
  query BulkGetAbandonedCheckouts {
    abandonedCheckouts {
      edges {
        node {
          id
          abandonedCheckoutUrl
          customer {
            id
            defaultEmailAddress {
              emailAddress
            }
            defaultPhoneNumber {
              phoneNumber
            }
          }
          totalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          subtotalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          lineItems {
            edges {
              node {
                id
                title
                quantity
                variant {
                  id
                  title
                  product {
                    id
                    title
                    handle
                  }
                }
              }
            }
          }
          shippingAddress {
            firstName
            lastName
            address1
            address2
            city
            province
            country
            zip
            phone
          }
          billingAddress {
            firstName
            lastName
            address1
            address2
            city
            province
            country
            zip
            phone
          }
          createdAt
          updatedAt
        }
      }
    }
  }
`;

export const GET_ABANDONED_CHECKOUT_BY_ID = `#graphql
  query GetAbandonedCheckoutById($id: ID!) {
    abandonedCheckout: node(id: $id) {
      ... on AbandonedCheckout {
        id
        abandonedCheckoutUrl
        customer {
          id
          defaultEmailAddress {
            emailAddress
          }
          defaultPhoneNumber {
            phoneNumber
          }
        }
        totalPriceSet {
          shopMoney {
            amount
            currencyCode
          }
        }
        subtotalPriceSet {
          shopMoney {
            amount
            currencyCode
          }
        }
        lineItems(first: 50) {
          edges {
            node {
              id
              title
              quantity
              variant {
                id
                title
                product {
                  id
                  title
                  handle
                }
              }
            }
          }
        }
        shippingAddress {
          firstName
          lastName
          address1
          address2
          city
          province
          country
          zip
          phone
        }
        billingAddress {
          firstName
          lastName
          address1
          address2
          city
          province
          country
          zip
          phone
        }
        createdAt
        updatedAt
      }
    }
  }
`;

export const GET_ABANDONMENT_BY_ID = `#graphql
  query GetAbandonmentById($id: ID!) {
    abandonment(id: $id) {
      id
      abandonedCheckoutPayload {
        id
        abandonedCheckoutUrl
        customer {
          id
          defaultEmailAddress {
            emailAddress
          }
          defaultPhoneNumber {
            phoneNumber
          }
        }
        totalPriceSet {
          shopMoney {
            amount
            currencyCode
          }
        }
        subtotalPriceSet {
          shopMoney {
            amount
            currencyCode
          }
        }
        lineItems(first: 50) {
          edges {
            node {
              id
              title
              quantity
              variant {
                id
                title
                product {
                  id
                  title
                  handle
                }
              }
            }
          }
        }
        shippingAddress {
          firstName
          lastName
          address1
          address2
          city
          province
          country
          zip
          phone
        }
        billingAddress {
          firstName
          lastName
          address1
          address2
          city
          province
          country
          zip
          phone
        }
        createdAt
        updatedAt
      }
      customer {
        id
        defaultEmailAddress {
          emailAddress
        }
        defaultPhoneNumber {
          phoneNumber
        }
      }
      createdAt
    }
  }
`;
