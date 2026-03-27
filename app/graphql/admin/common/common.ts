/**
 * Retrieves metafield definitions for a specific owner type.
 * @remarks
 * This query fetches metafield definitions based on the provided query, owner type, and pagination parameters.
 */
export const GET_METAFIELD_DEFINITIONS = `#graphql
  query GetMetafieldDefinitions($query: String!, $ownerType: MetafieldOwnerType!, $first: Int!) {
    metafieldDefinitions(query: $query, ownerType: $ownerType, first: $first) {
      edges {
        node {
          id
          name
          key
          namespace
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
        }
      }
    }
  }
`;

/**
 * Creates staged uploads for files.
 * @remarks
 * This mutation creates staged uploads for files and returns the URLs for uploading.
 */
export const CREATE_STAGED_UPLOADS = `#graphql
  mutation CreateStagedUploads($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets {
        url
        resourceUrl
        parameters {
          name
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

/**
 * Creates files in Shopify.
 * @remarks
 * This mutation creates files and returns the created file details.
 */
export const CREATE_FILES = `#graphql
  mutation CreateFiles($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files {
        id
        fileStatus
        alt
        createdAt
        preview {
          image {
            url
            width
            height
            altText
          }
        }
        ... on GenericFile {
          __typename
        }
        ... on MediaImage {
          __typename
        }
        ... on Video {
          __typename
          sources {
            url
            format
            mimeType
            fileSize
            width
            height
          }
        }
        ... on Model3d {
          __typename
          sources {
            url
            format
            mimeType
            filesize
          }
        }
        fileErrors {
          code
          message
          details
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
 * Retrieves the status of a file by ID.
 * @remarks
 * This query fetches detailed information about a file including its status and preview.
 */
export const GET_FILE_STATUS = `#graphql
  query GetFileStatus($id: ID!) {
    node(id: $id) {
      ... on GenericFile {
        id
        fileStatus
        url
        preview {
          image {
            url
            width
            height
          }
        }
        alt
        createdAt
        fileErrors {
          code
          message
          details
        }
      }
      ... on MediaImage {
        id
        fileStatus
        image {
          url
          width
          height
        }
        alt
        createdAt
        fileErrors {
          code
          message
          details
        }
      }
      ... on Video {
        id
        fileStatus
        alt
        createdAt
        preview {
          image {
            url
          }
        }
        sources {
          url
          format
          mimeType
        }
        fileErrors {
          code
          message
          details
        }
      }
      ... on Model3d {
        id
        fileStatus
        alt
        createdAt
        preview {
          image {
            url
          }
        }
        sources {
          url
          format
          mimeType
        }
        fileErrors {
          code
          message
          details
        }
      }
    }
  }
`;