/**
 * Retrieves a list of delivery profiles with their location groups and zones.
 * @remarks
 * This query fetches a paginated list of delivery profiles with detailed information.
 */
export const GET_DELIVERY_PROFILES = `#graphql
  query GetDeliveryProfiles($first: Int!, $firstLocationGroupZones: Int!, $after: String) {
    deliveryProfiles(first: $first, after: $after) {
      edges{
        node{
          id
          name
          default
          activeMethodDefinitionsCount
          legacyMode
          locationsWithoutRatesCount
          originLocationCount
          zoneCountryCount
          productVariantsCount {
            count
            __typename
          }
          profileLocationGroups{
            locationGroup{
              id
            }
            locationGroupZones(first: $firstLocationGroupZones) {
              edges{
                node{
                  zone{
                    id
                    name
                  }
                }
              }
            }
          }
        }
      }
      pageInfo{
        hasNextPage
        hasPreviousPage
        hasNextPage
        endCursor
      }
    }
  }
`;

/**
 * Retrieves details of a specific delivery profile by ID.
 * @remarks
 * This query fetches detailed information about a delivery profile including its location groups and zones.
 */
export const GET_DELIVERY_PROFILE = `#graphql
  query GetDeliveryProfile($id: ID!) {
    deliveryProfile(id: $id) {
      id
      name
      default
      activeMethodDefinitionsCount
      legacyMode
      locationsWithoutRatesCount
      originLocationCount
      zoneCountryCount
      productVariantsCount {
        count
        __typename
      }
      profileLocationGroups{
        locationGroup{
          id
        }
        locationGroupZones(first: 10) {
          edges{
            node{
              zone{
                id
                name
              }
            }
          }
        }
      }
    }
  }
`;

/**
 * Updates an existing delivery profile.
 * @remarks
 * This mutation updates a delivery profile and returns the updated profile with its location groups and zones.
 */
export const UPDATE_DELIVERY_PROFILE = `#graphql
  mutation UpdateDeliveryProfile($id: ID!, $profile: DeliveryProfileInput!, $firstLocationGroupZones: Int!) {
    deliveryProfileUpdate(id: $id, profile: $profile) {
      profile {
        id
        name
        default
        locationsWithoutRatesCount
        profileLocationGroups{
          locationGroup{
            id
          }
          locationGroupZones(first: $firstLocationGroupZones) {
            edges{
              node{
                zone{
                  id
                  name
                }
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