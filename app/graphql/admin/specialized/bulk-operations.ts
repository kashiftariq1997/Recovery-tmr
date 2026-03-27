export const BULK_OPERATION_RUN_QUERY = `#graphql
  mutation bulkOperationRunQuery($query: String!) {
    bulkOperationRunQuery(
      query: $query
    ) {
      bulkOperation {
        id
        status
        type
        url
        partialDataUrl
        fileSize
        objectCount
        rootObjectCount
        errorCode
        createdAt
        completedAt
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const BULK_OPERATION_RUN_MUTATION = `#graphql
  mutation bulkOperationRunMutation($mutation: String!, $stagedUploadPath: String!, $clientIdentifier: String) {
    bulkOperationRunMutation(
      mutation: $mutation,
      stagedUploadPath: $stagedUploadPath,
      clientIdentifier: $clientIdentifier
    ) {
      bulkOperation {
        id
        status
        type
        url
        partialDataUrl
        fileSize
        objectCount
        rootObjectCount
        errorCode
        createdAt
        completedAt
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const BULK_OPERATION_STATUS = `#graphql
  query currentBulkOperation($type: BulkOperationType!) {
    currentBulkOperation(type: $type) {
      id
      status
      errorCode
      createdAt
      completedAt
      objectCount
      fileSize
      url
      partialDataUrl
      type
      rootObjectCount
    }
  }
`;

export const BULK_OPERATION_CANCEL = `#graphql
  mutation bulkOperationCancel($id: ID!) {
    bulkOperationCancel(id: $id) {
      bulkOperation {
        id
        status
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const STAGED_UPLOAD_CREATE = `#graphql
  mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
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