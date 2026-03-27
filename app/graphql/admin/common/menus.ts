/**
 * GraphQL queries for menu operations
 */

/**
 * Query to fetch paginated menus moving forward through the collection
 */
export const GET_MENUS = `#graphql
  query GetMenus($first: Int!, $endCursor: String, $query: String) {
    menus(first: $first, after: $endCursor, query: $query) {
      edges{
        node{
          id
          title
          handle
          isDefault
        }
      }
      pageInfo {
        endCursor
        hasNextPage
        hasPreviousPage
        startCursor
      }
    }
  }
`;

/**
 * Query to fetch paginated menus moving backward through the collection
 */
export const GET_MENUS_PAGINATION = `#graphql
  query GetMenusPagination($first: Int!, $startCursor: String) {
    menus(last: $first, before: $startCursor) {
      edges{
        node{
          id
          title
          handle
          isDefault
        }
      }
      pageInfo {
        endCursor
        hasNextPage
        hasPreviousPage
        startCursor
      }
    }
  }
`;

/**
 * Query to fetch detailed menu data for duplication
 */
export const GET_DUPLICATE_MENUS = `#graphql
  query GetDuplicateMenus($first: Int!, $query: String) {
    menus(first: $first, query: $query) {
      edges{
        node{
          id
          title
          handle
          items{
            id
            resourceId
            tags
            title
            type
            url
            items{
              id
              resourceId
              tags
              title
              type
              url
              items{
                id
                resourceId
                tags
                title
                type
                url
                items{
                  id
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
 * Mutation to create a new menu
 */
/**
 * Creates a new menu with the given items.
 * @remarks
 * This mutation creates a menu and returns the created menu ID.
 */
export const CREATE_MENU = `#graphql
  mutation CreateMenu($title: String!, $handle: String!, $items: [MenuItemCreateInput!]!) {
    menuCreate(title: $title, handle: $handle, items: $items) {
      menu{
        id
      }
      userErrors {
        code
        message
        field
      }
    }
  }
`;