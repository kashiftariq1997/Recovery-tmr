/**
 * Query to get metaobject definitions
 * @remarks
 * This query retrieves metaobject definitions to check if a specific type exists
 */
export const GET_METAOBJECT_DEFINITIONS = `#graphql
  query GetMetaobjectDefinitions($first: Int!) {
    metaobjectDefinitions(first: $first) {
      edges {
        node {
          id
          type
          name
          description
          access {
            admin
            storefront
          }
          capabilities {
            publishable {
              enabled
            }
            translatable {
              enabled
            }
          }
          fieldDefinitions {
            key
            name
            description
            required
            type {
              name
              category
            }
            validations {
              name
              type
              value
            }
          }
        }
      }
    }
  }
`;

/**
 * Query to get metaobject definition by type
 * @remarks
 * This query retrieves a specific metaobject definition by its type
 */
export const GET_METAOBJECT_DEFINITION_BY_TYPE = `#graphql
  query GetMetaobjectDefinitionByType($type: String!) {
    metaobjectDefinitionByType(type: $type) {
      id
      type
      name
      description
      access {
        admin
        storefront
      }
      capabilities {
        publishable {
          enabled
        }
        translatable {
          enabled
        }
      }
      fieldDefinitions {
        key
        name
        description
        required
        type {
          name
          category
        }
        validations {
          name
          type
          value
        }
      }
    }
  }
`;

/**
 * Query to get metaobjects by type
 * @remarks
 * This query retrieves metaobjects of a specific type to check existing entries
 */
export const GET_METAOBJECTS_BY_TYPE = `#graphql
  query GetMetaobjectsByType($type: String!, $first: Int!) {
    metaobjects(type: $type, first: $first) {
      edges {
        node {
          id
          handle
          type
          displayName
          fields {
            key
            value
            type
          }
          definition {
            id
            type
            name
            description
          }
        }
      }
    }
  }
`;

/**
 * Mutation to create a metaobject definition
 * @remarks
 * This mutation creates a new metaobject definition with specified fields and validation
 */
export const CREATE_METAOBJECT_DEFINITION = `#graphql
  mutation CreateMetaobjectDefinition($definition: MetaobjectDefinitionCreateInput!) {
    metaobjectDefinitionCreate(definition: $definition) {
      metaobjectDefinition {
        id
        type
        name
        description
        access {
          admin
          storefront
        }
        capabilities {
          publishable {
            enabled
          }
          translatable {
            enabled
          }
        }
        fieldDefinitions {
          key
          name
          description
          required
          type {
            name
            category
          }
          validations {
            name
            type
            value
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

/**
 * Mutation to create metafield definition
 * @remarks
 * This mutation creates a new metafield definition for the shop
 */
export const CREATE_METAFIELD_DEFINITION = `#graphql
  mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
    metafieldDefinitionCreate(definition: $definition) {
      createdDefinition {
        id
        name
        key
        namespace
        description
        ownerType
        type {
          name
          category
        }
        validations {
          name
          type
          value
        }
        access {
          admin
          storefront
        }
      }
      userErrors {
        field
        message
        code
        elementIndex
      }
    }
  }
`;

/**
 * Mutation to create metaobjects
 * @remarks
 * This mutation creates metaobjects (Production and Development entries)
 */
export const CREATE_METAOBJECT = `#graphql
  mutation CreateMetaobject($metaobject: MetaobjectCreateInput!) {
    metaobjectCreate(metaobject: $metaobject) {
      metaobject {
        id
        handle
        type
        displayName
        fields {
          key
          value
          type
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
 * Mutation to set metafield values
 * @remarks
 * This mutation sets the shop metafield with metaobject references
 */
export const SET_SHOP_METAFIELD = `#graphql
  mutation SetShopMetafield($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        id
        namespace
        key
        type
        value
        jsonValue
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
 * Mutation to delete multiple metafields
 * @remarks
 * This mutation deletes metafields by their identifier (namespace, key, and ownerId)
 */
export const DELETE_METAFIELDS = `#graphql
  mutation DeleteMetafields($metafields: [MetafieldIdentifierInput!]!) {
    metafieldsDelete(metafields: $metafields) {
      deletedMetafields {
        namespace
        key
        ownerId
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Mutation to delete a metaobject definition
 * @remarks
 * This mutation deletes a metaobject definition by its ID
 */
export const DELETE_METAOBJECT_DEFINITION = `#graphql
  mutation DeleteMetaobjectDefinition($id: ID!) {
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

/**
 * Mutation to delete a metafield definition
 * @remarks
 * This mutation deletes a metafield definition by its ID
 */
export const DELETE_METAFIELD_DEFINITION = `#graphql
  mutation DeleteMetafieldDefinition($id: ID!, $deleteAllAssociatedMetafields: Boolean!) {
    metafieldDefinitionDelete(id: $id, deleteAllAssociatedMetafields: $deleteAllAssociatedMetafields) {
      deletedDefinitionId
      userErrors {
        field
        message
        code
      }
    }
  }
`;

/**
 * Query to get metafield definitions by owner type
 * @remarks
 * This query gets metafield definitions for a specific owner type to find definitions by namespace/key
 */
export const GET_METAFIELD_DEFINITIONS_BY_OWNER = `#graphql
  query GetMetafieldDefinitionsByOwner($ownerType: MetafieldOwnerType!, $first: Int!) {
    metafieldDefinitions(ownerType: $ownerType, first: $first) {
      edges {
        node {
          id
          namespace
          key
          name
          description
          type {
            name
          }
          ownerType
        }
      }
    }
  }
`;

/**
 * Mutation to update metaobjects
 * @remarks
 * This mutation updates an existing metaobject by its ID
 */
export const UPDATE_METAOBJECT = `#graphql
  mutation UpdateMetaobject($id: ID!, $metaobject: MetaobjectUpdateInput!) {
    metaobjectUpdate(id: $id, metaobject: $metaobject) {
      metaobject {
        id
        handle
        type
        displayName
        fields {
          key
          value
          type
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
 * Query to get a specific metafield definition by namespace and key
 * @remarks
 * This query gets a metafield definition for a specific namespace/key combination for efficiency
 */
export const GET_METAFIELD_DEFINITION_BY_KEY = `#graphql
  query GetMetafieldDefinitionByKey($namespace: String!, $key: String!, $ownerType: MetafieldOwnerType!) {
    metafieldDefinitions(first: 1, namespace: $namespace, key: $key, ownerType: $ownerType) {
      edges {
        node {
          id
          namespace
          key
          name
          description
          type {
            name
            category
          }
          ownerType
          validations {
            name
            type
            value
          }
        }
      }
    }
  }
`;

/**
 * Query to get metaobject type information by IDs for translation filtering
 * @remarks
 * This query retrieves metaobject type information for filtering translatable resources
 */
export const GET_METAOBJECT_TYPES_BY_IDS = `#graphql
  query GetMetaobjectTypesByIds($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Metaobject {
        id
        type
        handle
        displayName
      }
    }
  }
`;
