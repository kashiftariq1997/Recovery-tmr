/**
 * GraphQL queries and mutations for shop-related operations
 */

export const GET_SHOP_PLAN = `#graphql
  query GetShopPlan {
    shop {
      plan {
        shopifyPlus
        publicDisplayName
      }
    }
  }
`;

export const GET_SHOP = `#graphql
  query GetShop {
    shop {
      id
      name
      url
      currencyCode
      currencyFormats{
        moneyFormat
        moneyInEmailsFormat
        moneyWithCurrencyFormat
        moneyWithCurrencyInEmailsFormat
      }
      myshopifyDomain
      primaryDomain {
        url
        host
      }
      plan {
        publicDisplayName
        partnerDevelopment
        shopifyPlus
      }
    }
  }
`;

export const GET_SHOP_METAFIELD = `#graphql
  query GetShopMetafield($namespace: String!, $key: String!) {
    shop {
      id
      metafield(namespace: $namespace, key: $key) {
        id
        namespace
        key
        type
        value
        jsonValue
        definition {
          id
          name
          description
        }
      }
    }
  }
`;

export const GET_MARKETS = `#graphql
  query GetMarkets {
    markets(first: 250) {
      edges {
        node {
          id
          handle
        }
      }
    }
  }
`;