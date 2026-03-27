/**
 * Retrieves a list of carrier services.
 * @remarks
 * This query fetches a paginated list of carrier services with their basic information.
 */
export const GET_CARRIER_SERVICES = `#graphql
  query GetCarrierServices($first: Int!) {
    carrierServices(first: $first) {
      edges {
        node {
          id
          name
          active
          callbackUrl
          formattedName
          supportsServiceDiscovery
        }
      }
    }
  }
`;

/**
 * Retrieves a specific carrier service by ID.
 * @remarks
 * This query fetches detailed information about a carrier service.
 */
export const GET_CARRIER_SERVICE = `#graphql
  query GetCarrierService($id: ID!) {
    carrierService(id: $id) {
      id
      name
      active
      callbackUrl
      formattedName
      supportsServiceDiscovery
    }
  }
`;

/**
 * Creates a new carrier service.
 * @remarks
 * This mutation creates a carrier service and returns the created service details.
 */
export const CREATE_CARRIER_SERVICE = `#graphql
  mutation CreateCarrierService($input: DeliveryCarrierServiceCreateInput!) {
    carrierServiceCreate(input: $input) {
      carrierService {
        id
        name
        active
        callbackUrl
        formattedName
        supportsServiceDiscovery
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Updates an existing carrier service.
 * @remarks
 * This mutation updates a carrier service and returns the updated service details.
 */
export const UPDATE_CARRIER_SERVICE = `#graphql
  mutation UpdateCarrierService($input: DeliveryCarrierServiceUpdateInput!) {
    carrierServiceUpdate(input: $input) {
      carrierService {
        id
        name
        active
        callbackUrl
        formattedName
        supportsServiceDiscovery
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Deletes a carrier service with the given ID.
 * @remarks
 * This mutation deletes a carrier service and returns the ID of the deleted service.
 */
export const DELETE_CARRIER_SERVICE = `#graphql
  mutation DeleteCarrierService($id: ID!) {
    carrierServiceDelete(id: $id) {
      deletedId
      userErrors {
        field
        message
      }
    }
  }
`;