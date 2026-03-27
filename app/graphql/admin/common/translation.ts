export const GET_SHOP_LOCALES = `#graphql
  query GetShopLocales($published: Boolean) {
    shopLocales(published: $published) {
      locale
      name
      primary
      published
    }
  }
`;

export const GET_TRANSLATABLE_RESOURCES = `#graphql
  query GetTranslatableResources(
    $resourceType: TranslatableResourceType!
    $first: Int!
    $after: String
  ) {
    translatableResources(
      resourceType: $resourceType
      first: $first
      after: $after
    ) {
      edges {
        cursor
        node {
          resourceId
          translatableContent {
            key
            value
            digest
            locale
            type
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

export const GET_TRANSLATABLE_RESOURCE_BY_ID = `#graphql
  query GetTranslatableResourceById($resourceId: ID!) {
    translatableResource(resourceId: $resourceId) {
      resourceId
      translatableContent {
        key
        value
        digest
        locale
        type
      }
      translations(locale: "en") {
        key
        locale
        value
        outdated
        updatedAt
      }
    }
  }
`;

export const REGISTER_TRANSLATIONS = `#graphql
  mutation RegisterTranslations(
    $resourceId: ID!
    $translations: [TranslationInput!]!
  ) {
    translationsRegister(
      resourceId: $resourceId
      translations: $translations
    ) {
      userErrors {
        field
        message
      }
      translations {
        locale
        key
        value
        outdated
        updatedAt
      }
    }
  }
`;

export const ENABLE_SHOP_LOCALE = `#graphql
  mutation EnableShopLocale($locale: String!) {
    shopLocaleEnable(locale: $locale) {
      userErrors {
        field
        message
      }
      shopLocale {
        locale
        name
        primary
        published
      }
    }
  }
`;

export const UPDATE_SHOP_LOCALE = `#graphql
  mutation UpdateShopLocale($locale: String!, $shopLocale: ShopLocaleInput!) {
    shopLocaleUpdate(locale: $locale, shopLocale: $shopLocale) {
      userErrors {
        field
        message
      }
      shopLocale {
        locale
        name
        primary
        published
      }
    }
  }
`;

export const BULK_GET_TRANSLATABLE_RESOURCES = (resourceType: string, targetLocales: string[] = []) => `
  query BulkGetTranslatableResources {
    translatableResources(resourceType: ${resourceType}) {
      edges {
        node {
          resourceId
          translatableContent {
            key
            value
            digest
            locale
            type
          }
          ${targetLocales.map(locale => `
          translations_${locale.replace('-', '_')}: translations(locale: "${locale}") {
            key
            locale
            value
            outdated
            updatedAt
          }`).join('')}
        }
      }
    }
  }
`;

export const BULK_GET_TRANSLATABLE_RESOURCES_BY_IDS = `#graphql
  query BulkGetTranslatableResourcesByIds($resourceIds: [ID!]!, $first: Int, $after: String) {
    translatableResourcesByIds(resourceIds: $resourceIds, first: $first, after: $after) {
      edges {
        cursor
        node {
          resourceId
          translatableContent {
            key
            value
            digest
            locale
            type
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
