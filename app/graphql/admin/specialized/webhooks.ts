export const SP_WEBHOOKS_PRODUCT= `#graphql
  query ProductSpecializedWebhooks($id: ID!, $firstResourcePublications: Int!) {
    product(id: $id){
      id
      title
      resourcePublicationsV2(catalogType: MARKET, first: $firstResourcePublications){
        edges{
          node{
            isPublished
            publication{
              id
              catalog{
                id
                title
              }
            }
          }
        }
      }
    }
  }
`;