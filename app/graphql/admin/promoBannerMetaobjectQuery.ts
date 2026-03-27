export const PROMO_BANNER_METAOBJECTS_QUERY = `#graphql
  query PromoBannerMetaobjects($type: String!, $first: Int!, $after: String) {
    metaobjects(type: $type, first: $first, after: $after) {
      edges {
        node {
          id
          handle
          displayName
          updatedAt
          fields {
            key
            value
            type
          }
        }
        cursor
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

export const PROMO_BANNER_METAOBJECT_QUERY = `#graphql
  query PromoBannerMetaobject($id: ID!) {
    metaobject(id: $id) {
      id
      handle
      displayName
      updatedAt
      fields {
        key
        value
        type
      }
    }
  }
`;

export const PROMO_BANNER_METAOBJECT_UPDATE = `#graphql
  mutation PromoBannerMetaobjectUpdate($id: ID!, $metaobject: MetaobjectUpdateInput!) {
    metaobjectUpdate(id: $id, metaobject: $metaobject) {
      metaobject {
        id
        handle
        displayName
        fields {
          key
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

export const PROMO_BANNER_METAOBJECT_DELETE = `#graphql
  mutation PromoBannerMetaobjectDelete($id: ID!) {
    metaobjectDelete(id: $id) {
      deletedId
      userErrors {
        field
        message
        code
      }
    }
  }
`;
