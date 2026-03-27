/**
 * Generate a dynamic GraphQL query for translatable resources with specific target locales
 * This creates a query with only the needed translation fields for the target locales
 * Note: Bulk operations don't support variables, so resourceType is embedded directly
 */
export function generateBulkTranslatableResourcesQuery(resourceType: string, targetLocales: string[]): string {
  const translations = targetLocales.map(locale =>
    `translations_${locale.replace('-', '_')}: translations(locale: "${locale}") {
      key
      locale
      value
      outdated
      updatedAt
    }`
  ).join('\n          ');

  return `
    query BulkGetTranslatableResources {
      translatableResources(resourceType: ${resourceType}) {
        edges {
          node {
            resourceId
            translatableContent {
              key
              value
              digest
              locale
              type
            }
            ${translations}
          }
        }
      }
    }
  `;
}

/**
 * Generate a GraphQL query for multiple resource types in a single bulk operation
 * Uses aliases to query each resource type separately within one query
 */
export function generateMultiResourceTypeBulkQuery(resourceTypes: string[], targetLocales: string[]): string {
  const translations = targetLocales.map(locale =>
    `translations_${locale.replace('-', '_')}: translations(locale: "${locale}") {
      key
      locale
      value
      outdated
      updatedAt
    }`
  ).join('\n          ');

  // Create aliased queries for each resource type
  const resourceTypeQueries = resourceTypes.map((resourceType, index) => `
    ${resourceType.toLowerCase()}_resources: translatableResources(resourceType: ${resourceType}) {
      edges {
        node {
          resourceId
          translatableContent {
            key
            value
            digest
            locale
            type
          }
          ${translations}
        }
      }
    }
  `).join('\n');

  return `
    query BulkGetAllTranslatableResources {
      ${resourceTypeQueries}
    }
  `;
}