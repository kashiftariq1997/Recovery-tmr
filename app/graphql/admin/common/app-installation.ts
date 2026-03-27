export const GET_APP_SCOPES = `#graphql
  query GetAppScopes {
    currentAppInstallation {
      accessScopes {
        handle
        description
      }
    }
  }
`;
