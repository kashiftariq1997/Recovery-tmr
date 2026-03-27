/**
 * Retrieves comprehensive customer information by ID.
 * @remarks
 * This query fetches the customer's id, firstName, lastName, displayName, defaultAddress, defaultPhoneNumber, 
 * defaultEmailAddress, amountSpent, numberOfOrders, createdAt, updatedAt, and tags.
 */
export const GET_CUSTOMER = `#graphql
  query GetCustomer($customerId: ID!) {
    customer(id: $customerId) {
      id
      firstName
      lastName
      displayName
      defaultAddress {
        id
        address1
        address2
        city
        province
        country
        zip
      }
      defaultPhoneNumber {
        phoneNumber
        marketingState
      }
      defaultEmailAddress {
        emailAddress
        marketingState
      }
      amountSpent {
        amount
        currencyCode
      }
      numberOfOrders
      createdAt
      updatedAt
      tags
    }
  }
`;

export const GET_CUSTOMER_METAFIELDS = `#graphql
  query GetCustomerMetafields($customerId: ID!, $metafieldsCount: Int!) {
    customer(id: $customerId) {
      id
      firstName
      lastName
      displayName
      defaultAddress {
        id
        address1
        address2
        city
        province
        country
        zip
      }
      defaultPhoneNumber {
        phoneNumber
        marketingState
      }
      defaultEmailAddress {
        emailAddress
        marketingState
      }
      amountSpent {
        amount
        currencyCode
      }
      numberOfOrders
      createdAt
      updatedAt
      tags
      metafields(first: $metafieldsCount, namespace: "tmr_app") {
        edges {
          node {
            id
            key
            value
            definition {
              id
            }
          }
        }
      }
    }
  }
`;

export const UPDATE_CUSTOMER = `#graphql
  mutation UpdateCustomer($input: CustomerInput!, $metafieldsCount: Int!) {
    customerUpdate(input: $input) {
      customer {
        id
        firstName
        lastName
        displayName
        defaultAddress {
          id
          address1
          address2
          city
          province
          country
          zip
        }
        defaultPhoneNumber {
          phoneNumber
          marketingState
        }
        defaultEmailAddress {
          emailAddress
          marketingState
        }
        amountSpent {
          amount
          currencyCode
        }
        numberOfOrders
        createdAt
        updatedAt
        tags
        metafields(first: $metafieldsCount, namespace: "tmr_app") {
          edges {
            node {
              id
              key
              value
              definition {
                id
              }
            }
          }
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Searches for customers using a query string.
 * @remarks
 * This query allows searching customers by name, email, phone number, or other criteria.
 * Results are paginated and include basic customer information.
 */
export const GET_CUSTOMERS = `#graphql
  query GetCustomers($query: String!, $first: Int!, $after: String) {
    customers(first: $first, after: $after, query: $query) {
      edges {
        node {
          id
          firstName
          lastName
          defaultPhoneNumber {
            phoneNumber
            marketingState
          }
          defaultEmailAddress {
            emailAddress
            marketingState
          }
          displayName
          defaultAddress {
            id
            address1
            address2
            city
            province
            country
            zip
          }
          defaultPhoneNumber {
            phoneNumber
            marketingState
          }
          defaultEmailAddress {
            emailAddress
            marketingState
          }
          amountSpent{
            amount
            currencyCode
          }
          numberOfOrders
          createdAt
          updatedAt
          tags
        }
        cursor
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