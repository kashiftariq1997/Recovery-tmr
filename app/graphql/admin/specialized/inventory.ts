/**
 * GraphQL queries and mutations for inventory operations
 */

/**
 * Bulk query to get all inventory items with their locations
 * Used for getting inventory items that can be activated/deactivated
 */
export const BULK_GET_ALL_INVENTORY_ITEMS = `#graphql
  query BulkGetAllInventoryItems {
    products {
      edges {
        node {
          id
          title
          handle
          status
          variants {
            edges {
              node {
                id
                title
                inventoryItem {
                  id
                  tracked
                  inventoryLevels {
                    edges {
                      node {
                        id
                        canDeactivate
                        location {
                          id
                          name
                        }
                        quantities(names: ["available", "on_hand"]) {
                          name
                          quantity
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

/**
 * Query to get all locations in the shop
 * Used for the location selection interface
 */
export const GET_ALL_LOCATIONS = `#graphql
  query GetAllLocations {
    locations(first: 250) {
      edges {
        node {
          id
          name
          address {
            formatted
          }
          fulfillmentService {
            id
            serviceName
          }
        }
      }
    }
  }
`;

/**
 * Query to get inventory levels for specific inventory items
 */
export const GET_INVENTORY_LEVELS = `#graphql
  query GetInventoryLevels($inventoryItemIds: [ID!]!) {
    nodes(ids: $inventoryItemIds) {
      ... on InventoryItem {
        id
        tracked
        inventoryLevels(first: 250) {
          edges {
            node {
              id
              canDeactivate
              location {
                id
                name
              }
              quantities(names: ["available", "on_hand"]) {
                name
                quantity
              }
            }
          }
        }
      }
    }
  }
`;

/**
 * Query to get product variants with their inventory items
 * Used to get the inventory item IDs from product data
 */
export const GET_PRODUCT_VARIANTS_WITH_INVENTORY = `#graphql
  query GetProductVariantsWithInventory($productIds: [ID!]!) {
    nodes(ids: $productIds) {
      ... on Product {
        id
        title
        handle
        variants(first: 100) {
          edges {
            node {
              id
              title
              sku
              inventoryItem {
                id
                tracked
              }
            }
          }
        }
      }
    }
  }
`;

/**
 * Mutation to activate inventory at a location
 * Used for individual inventory item activation
 */
export const INVENTORY_ACTIVATE = `#graphql
  mutation InventoryActivate($inventoryItemId: ID!, $locationId: ID!, $available: Int, $onHand: Int) {
    inventoryActivate(inventoryItemId: $inventoryItemId, locationId: $locationId, available: $available, onHand: $onHand) {
      inventoryLevel {
        id
        location {
          id
          name
        }
        quantities(names: ["available", "on_hand"]) {
          name
          quantity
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
 * Mutation to deactivate inventory at a location
 * Used for individual inventory item deactivation
 */
export const INVENTORY_DEACTIVATE = `#graphql
  mutation InventoryDeactivate($inventoryLevelId: ID!) {
    inventoryDeactivate(inventoryLevelId: $inventoryLevelId) {
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Bulk mutation to activate/deactivate inventory items at multiple locations
 * This is the main mutation for bulk inventory operations
 */
export const INVENTORY_BULK_TOGGLE_ACTIVATION = `#graphql
  mutation InventoryBulkToggleActivation($inventoryItemId: ID!, $inventoryItemUpdates: [InventoryBulkToggleActivationInput!]!) {
    inventoryBulkToggleActivation(inventoryItemId: $inventoryItemId, inventoryItemUpdates: $inventoryItemUpdates) {
      inventoryItem {
        id
        tracked
      }
      inventoryLevels {
        id
        location {
          id
          name
        }
        quantities(names: ["available", "on_hand"]) {
          name
          quantity
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;