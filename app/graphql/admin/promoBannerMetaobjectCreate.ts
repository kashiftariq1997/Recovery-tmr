export const PROMO_BANNER_METAOBJECT_CREATE = `#graphql
  mutation PromoBannerMetaobjectCreate($metaobject: MetaobjectCreateInput!) {
    metaobjectCreate(metaobject: $metaobject) {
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

export const PROMO_BANNER_DEFINITION_CREATE = `#graphql
  mutation PromoBannerDefinitionCreate($definition: MetaobjectDefinitionCreateInput!) {
    metaobjectDefinitionCreate(definition: $definition) {
      metaobjectDefinition {
        id
        name
        type
        fieldDefinitions {
          key
          name
          type {
            name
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

export const PROMO_BANNER_DEFINITION_QUERY = `#graphql
  query PromoBannerDefinition($type: String!) {
    metaobjectDefinitionByType(type: $type) {
      id
      name
      type
      fieldDefinitions {
        key
        name
        description
        required
        type {
          name
        }
        validations {
          name
          value
        }
      }
    }
  }
`;

export const PROMO_BANNER_DEFINITION_DELETE = `#graphql
  mutation PromoBannerDefinitionDelete($id: ID!) {
    metaobjectDefinitionDelete(id: $id) {
      deletedId
      userErrors {
        field
        message
        code
      }
    }
  }
`;
