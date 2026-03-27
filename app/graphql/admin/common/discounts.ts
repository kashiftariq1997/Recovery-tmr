/**
 * Creates a new discount code app discount.
 * @remarks
 * This mutation creates a discount code app discount and returns the created discount.
 */
export const CREATE_DISCOUNT_CODE_APP = `#graphql
  mutation CreateDiscountCodeApp($codeAppDiscount: DiscountCodeAppInput!) {
    discountCodeAppCreate(codeAppDiscount: $codeAppDiscount) {
      codeAppDiscount {
        discountId
        title
        appDiscountType {
          description
          functionId
        }
        combinesWith {
          orderDiscounts
          productDiscounts
          shippingDiscounts
        }
        codes(first: 250) {
          nodes {
            code
          }
        }
        status
        usageLimit
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Updates an existing discount code app discount.
 * @remarks
 * This mutation updates a discount code app discount and returns the updated discount.
 */
export const UPDATE_DISCOUNT_CODE_APP = `#graphql
  mutation UpdateDiscountCodeApp($id: ID!, $codeAppDiscount: DiscountCodeAppInput!) {
    discountCodeAppUpdate(codeAppDiscount: $codeAppDiscount, id: $id) {
      codeAppDiscount {
        discountId
        title
        endsAt
        status
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Creates a new basic discount code.
 * @remarks
 * This mutation creates a basic discount code and returns the created discount.
 */
export const CREATE_DISCOUNT_CODE_BASIC = `#graphql
  mutation CreateDiscountCodeBasic($basicCodeDiscount: DiscountCodeBasicInput!) {
    discountCodeBasicCreate(basicCodeDiscount: $basicCodeDiscount) {
      codeDiscountNode {
        id
        codeDiscount {
          ... on DiscountCodeBasic {
            title
            startsAt
            endsAt
            status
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

/**
 * Updates an existing basic discount code.
 * @remarks
 * This mutation updates a basic discount code and returns the updated discount.
 */
export const UPDATE_DISCOUNT_CODE_BASIC = `#graphql
  mutation UpdateDiscountCodeBasic($id: ID!, $basicCodeDiscount: DiscountCodeBasicInput!) {
    discountCodeBasicUpdate(id: $id, basicCodeDiscount: $basicCodeDiscount) {
      codeDiscountNode {
        id
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Activates a discount code.
 * @remarks
 * This mutation activates a discount code and returns the updated discount code with its status.
 */
export const ACTIVATE_DISCOUNT_CODE = `#graphql
  mutation ActivateDiscountCode($id: ID!) {
    discountCodeActivate(id: $id) {
      codeDiscountNode {
        codeDiscount {
          ... on DiscountCodeApp {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountCodeBasic {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountCodeBxgy {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountCodeFreeShipping {
            title
            status
            startsAt
            endsAt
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

/**
 * Deactivates a discount code.
 * @remarks
 * This mutation deactivates a discount code and returns the updated discount code with its status.
 */
export const DEACTIVATE_DISCOUNT_CODE = `#graphql
  mutation DeactivateDiscountCode($id: ID!) {
    discountCodeDeactivate(id: $id) {
      codeDiscountNode {
        codeDiscount {
          ... on DiscountCodeApp {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountCodeBasic {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountCodeBxgy {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountCodeFreeShipping {
            title
            status
            startsAt
            endsAt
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

/**
 * Deletes a discount code with the given ID.
 * @remarks
 * This mutation deletes a discount code and returns the ID of the deleted discount.
 */
export const DELETE_DISCOUNT_CODE = `#graphql
  mutation DeleteDiscountCode($id: ID!) {
    discountCodeDelete(id: $id) {
      deletedCodeDiscountId
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Creates a new automatic app discount.
 * @remarks
 * This mutation creates an automatic app discount and returns the created discount.
 */
export const CREATE_AUTOMATIC_APP_DISCOUNT = `#graphql
  mutation CreateAutomaticAppDiscount($discount: DiscountAutomaticAppInput!) {
    discountAutomaticAppCreate(automaticAppDiscount: $discount) {
      automaticAppDiscount {
        discountId
        title
        startsAt
        endsAt
        status
        appDiscountType {
          appKey
          functionId
        }
        combinesWith {
          orderDiscounts
          productDiscounts
          shippingDiscounts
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
 * Updates an existing automatic app discount.
 * @remarks
 * This mutation updates an automatic app discount and returns the updated discount.
 */
export const UPDATE_AUTOMATIC_APP_DISCOUNT = `#graphql
  mutation UpdateAutomaticAppDiscount($id: ID!, $discount: DiscountAutomaticAppInput!) {
    discountAutomaticAppUpdate(id: $id, automaticAppDiscount: $discount) {
      automaticAppDiscount {
        title
        status
        appDiscountType {
          appKey
          functionId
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
 * Creates a new automatic basic discount.
 * @remarks
 * This mutation creates an automatic basic discount and returns the created discount.
 */
export const CREATE_AUTOMATIC_BASIC_DISCOUNT = `#graphql
  mutation CreateAutomaticBasicDiscount($automaticBasicDiscount: DiscountAutomaticBasicInput!) {
    discountAutomaticBasicCreate(automaticBasicDiscount: $automaticBasicDiscount) {
      automaticDiscountNode {
        id
        automaticDiscount {
          ... on DiscountAutomaticBasic {
            title
            startsAt
            combinesWith {
              productDiscounts
              shippingDiscounts
              orderDiscounts
            }
            minimumRequirement {
              ... on DiscountMinimumSubtotal {
                greaterThanOrEqualToSubtotal {
                  amount
                  currencyCode
                }
              }
            }
            customerGets {
              value {
                ... on DiscountAmount {
                  amount {
                    amount
                    currencyCode
                  }
                }
              }
              items {
                ... on AllDiscountItems {
                  allItems
                }
              }
            }
          }
        }
      }
      userErrors {
        field
        code
        message
      }
    }
  }
`;

/**
 * Updates an existing automatic basic discount.
 * @remarks
 * This mutation updates an automatic basic discount and returns the updated discount.
 */
export const UPDATE_AUTOMATIC_BASIC_DISCOUNT = `#graphql
  mutation UpdateAutomaticBasicDiscount($automaticBasicDiscount: DiscountAutomaticBasicInput!, $id: ID!) {
    discountAutomaticBasicUpdate(automaticBasicDiscount: $automaticBasicDiscount, id: $id) {
      automaticDiscountNode {
        id
        automaticDiscount {
          ... on DiscountAutomaticBasic {
            title
            startsAt
            endsAt
            status
            combinesWith {
              productDiscounts
              shippingDiscounts
              orderDiscounts
            }
            minimumRequirement {
              ... on DiscountMinimumSubtotal {
                greaterThanOrEqualToSubtotal {
                  amount
                  currencyCode
                }
              }
            }
            customerGets {
              value {
                ... on DiscountAmount {
                  amount {
                    amount
                    currencyCode
                  }
                }
              }
              items {
                ... on AllDiscountItems {
                  allItems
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

/**
 * Creates a new automatic BXGY (Buy X Get Y) discount.
 * @remarks
 * This mutation creates an automatic BXGY discount and returns the created discount.
 */
export const CREATE_AUTOMATIC_BXGY_DISCOUNT = `#graphql
  mutation CreateAutomaticBxgyDiscount($automaticBxgyDiscount: DiscountAutomaticBxgyInput!) {
    discountAutomaticBxgyCreate(automaticBxgyDiscount: $automaticBxgyDiscount) {
      automaticDiscountNode {
        id
        automaticDiscount {
          ... on DiscountAutomaticApp {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticBasic {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticBxgy {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticFreeShipping {
            title
            status
            startsAt
            endsAt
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

/**
 * Updates an existing automatic BXGY (Buy X Get Y) discount.
 * @remarks
 * This mutation updates an automatic BXGY discount and returns the updated discount.
 */
export const UPDATE_AUTOMATIC_BXGY_DISCOUNT = `#graphql
  mutation UpdateAutomaticBxgyDiscount($id: ID!, $automaticBxgyDiscount: DiscountAutomaticBxgyInput!) {
    discountAutomaticBxgyUpdate(id: $id, automaticBxgyDiscount: $automaticBxgyDiscount) {
      automaticDiscountNode {
        id
        automaticDiscount {
          ... on DiscountAutomaticApp {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticBasic {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticBxgy {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticFreeShipping {
            title
            status
            startsAt
            endsAt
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

/**
 * Deletes an automatic discount with the given ID.
 * @remarks
 * This mutation deletes an automatic discount and returns the ID of the deleted discount.
 */
export const DELETE_AUTOMATIC_DISCOUNT = `#graphql
  mutation DeleteAutomaticDiscount($id: ID!) {
    discountAutomaticDelete(id: $id) {
      deletedAutomaticDiscountId
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Activates an automatic discount.
 * @remarks
 * This mutation activates an automatic discount and returns the updated discount with its status.
 */
export const ACTIVATE_AUTOMATIC_DISCOUNT = `#graphql
  mutation ActivateAutomaticDiscount($id: ID!) {
    discountAutomaticActivate(id: $id) {
      automaticDiscountNode {
        automaticDiscount {
          ... on DiscountAutomaticApp {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticBasic {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticBxgy {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticFreeShipping {
            title
            status
            startsAt
            endsAt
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

/**
 * Deactivates an automatic discount.
 * @remarks
 * This mutation deactivates an automatic discount and returns the updated discount with its status.
 */
export const DEACTIVATE_AUTOMATIC_DISCOUNT = `#graphql
  mutation DeactivateAutomaticDiscount($id: ID!) {
    discountAutomaticDeactivate(id: $id) {
      automaticDiscountNode {
        automaticDiscount {
          ... on DiscountAutomaticApp {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticBasic {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticBxgy {
            title
            status
            startsAt
            endsAt
          }
          ... on DiscountAutomaticFreeShipping {
            title
            status
            startsAt
            endsAt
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