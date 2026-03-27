/* eslint-disable eslint-comments/disable-enable-pair */
/* eslint-disable eslint-comments/no-unlimited-disable */
/* eslint-disable */
import type * as AdminTypes from './admin.types';

export type GetAppScopesQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type GetAppScopesQuery = { currentAppInstallation: { accessScopes: Array<Pick<AdminTypes.AccessScope, 'handle' | 'description'>> } };

export type GetCarrierServicesQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetCarrierServicesQuery = { carrierServices: { edges: Array<{ node: Pick<AdminTypes.DeliveryCarrierService, 'id' | 'name' | 'active' | 'callbackUrl' | 'formattedName' | 'supportsServiceDiscovery'> }> } };

export type GetCarrierServiceQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetCarrierServiceQuery = { carrierService?: AdminTypes.Maybe<Pick<AdminTypes.DeliveryCarrierService, 'id' | 'name' | 'active' | 'callbackUrl' | 'formattedName' | 'supportsServiceDiscovery'>> };

export type CreateCarrierServiceMutationVariables = AdminTypes.Exact<{
  input: AdminTypes.DeliveryCarrierServiceCreateInput;
}>;


export type CreateCarrierServiceMutation = { carrierServiceCreate?: AdminTypes.Maybe<{ carrierService?: AdminTypes.Maybe<Pick<AdminTypes.DeliveryCarrierService, 'id' | 'name' | 'active' | 'callbackUrl' | 'formattedName' | 'supportsServiceDiscovery'>>, userErrors: Array<Pick<AdminTypes.CarrierServiceCreateUserError, 'field' | 'message'>> }> };

export type UpdateCarrierServiceMutationVariables = AdminTypes.Exact<{
  input: AdminTypes.DeliveryCarrierServiceUpdateInput;
}>;


export type UpdateCarrierServiceMutation = { carrierServiceUpdate?: AdminTypes.Maybe<{ carrierService?: AdminTypes.Maybe<Pick<AdminTypes.DeliveryCarrierService, 'id' | 'name' | 'active' | 'callbackUrl' | 'formattedName' | 'supportsServiceDiscovery'>>, userErrors: Array<Pick<AdminTypes.CarrierServiceUpdateUserError, 'field' | 'message'>> }> };

export type DeleteCarrierServiceMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeleteCarrierServiceMutation = { carrierServiceDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.CarrierServiceDeletePayload, 'deletedId'>
    & { userErrors: Array<Pick<AdminTypes.CarrierServiceDeleteUserError, 'field' | 'message'>> }
  )> };

export type GetMetafieldDefinitionsQueryVariables = AdminTypes.Exact<{
  query: AdminTypes.Scalars['String']['input'];
  ownerType: AdminTypes.MetafieldOwnerType;
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetMetafieldDefinitionsQuery = { metafieldDefinitions: { edges: Array<{ node: (
        Pick<AdminTypes.MetafieldDefinition, 'id' | 'name' | 'key' | 'namespace' | 'ownerType'>
        & { type: Pick<AdminTypes.MetafieldDefinitionType, 'name' | 'category'>, validations: Array<Pick<AdminTypes.MetafieldDefinitionValidation, 'name' | 'type' | 'value'>> }
      ) }> } };

export type CreateStagedUploadsMutationVariables = AdminTypes.Exact<{
  input: Array<AdminTypes.StagedUploadInput> | AdminTypes.StagedUploadInput;
}>;


export type CreateStagedUploadsMutation = { stagedUploadsCreate?: AdminTypes.Maybe<{ stagedTargets?: AdminTypes.Maybe<Array<(
      Pick<AdminTypes.StagedMediaUploadTarget, 'url' | 'resourceUrl'>
      & { parameters: Array<Pick<AdminTypes.StagedUploadParameter, 'name' | 'value'>> }
    )>>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type CreateFilesMutationVariables = AdminTypes.Exact<{
  files: Array<AdminTypes.FileCreateInput> | AdminTypes.FileCreateInput;
}>;


export type CreateFilesMutation = { fileCreate?: AdminTypes.Maybe<{ files?: AdminTypes.Maybe<Array<(
      Pick<AdminTypes.ExternalVideo, 'id' | 'fileStatus' | 'alt' | 'createdAt'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height' | 'altText'>> }>, fileErrors: Array<Pick<AdminTypes.FileError, 'code' | 'message' | 'details'>> }
    ) | (
      { __typename: 'GenericFile' }
      & Pick<AdminTypes.GenericFile, 'id' | 'fileStatus' | 'alt' | 'createdAt'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height' | 'altText'>> }>, fileErrors: Array<Pick<AdminTypes.FileError, 'code' | 'message' | 'details'>> }
    ) | (
      { __typename: 'MediaImage' }
      & Pick<AdminTypes.MediaImage, 'id' | 'fileStatus' | 'alt' | 'createdAt'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height' | 'altText'>> }>, fileErrors: Array<Pick<AdminTypes.FileError, 'code' | 'message' | 'details'>> }
    ) | (
      { __typename: 'Model3d' }
      & Pick<AdminTypes.Model3d, 'id' | 'fileStatus' | 'alt' | 'createdAt'>
      & { sources: Array<Pick<AdminTypes.Model3dSource, 'url' | 'format' | 'mimeType' | 'filesize'>>, preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height' | 'altText'>> }>, fileErrors: Array<Pick<AdminTypes.FileError, 'code' | 'message' | 'details'>> }
    ) | (
      { __typename: 'Video' }
      & Pick<AdminTypes.Video, 'id' | 'fileStatus' | 'alt' | 'createdAt'>
      & { sources: Array<Pick<AdminTypes.VideoSource, 'url' | 'format' | 'mimeType' | 'fileSize' | 'width' | 'height'>>, preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height' | 'altText'>> }>, fileErrors: Array<Pick<AdminTypes.FileError, 'code' | 'message' | 'details'>> }
    )>>, userErrors: Array<Pick<AdminTypes.FilesUserError, 'field' | 'message'>> }> };

export type GetFileStatusQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetFileStatusQuery = { node?: AdminTypes.Maybe<(
    Pick<AdminTypes.GenericFile, 'id' | 'fileStatus' | 'url' | 'alt' | 'createdAt'>
    & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>> }>, fileErrors: Array<Pick<AdminTypes.FileError, 'code' | 'message' | 'details'>> }
  ) | (
    Pick<AdminTypes.MediaImage, 'id' | 'fileStatus' | 'alt' | 'createdAt'>
    & { image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>>, fileErrors: Array<Pick<AdminTypes.FileError, 'code' | 'message' | 'details'>> }
  ) | (
    Pick<AdminTypes.Model3d, 'id' | 'fileStatus' | 'alt' | 'createdAt'>
    & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url'>> }>, sources: Array<Pick<AdminTypes.Model3dSource, 'url' | 'format' | 'mimeType'>>, fileErrors: Array<Pick<AdminTypes.FileError, 'code' | 'message' | 'details'>> }
  ) | (
    Pick<AdminTypes.Video, 'id' | 'fileStatus' | 'alt' | 'createdAt'>
    & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url'>> }>, sources: Array<Pick<AdminTypes.VideoSource, 'url' | 'format' | 'mimeType'>>, fileErrors: Array<Pick<AdminTypes.FileError, 'code' | 'message' | 'details'>> }
  )> };

export type GetCustomerQueryVariables = AdminTypes.Exact<{
  customerId: AdminTypes.Scalars['ID']['input'];
}>;


export type GetCustomerQuery = { customer?: AdminTypes.Maybe<(
    Pick<AdminTypes.Customer, 'id' | 'firstName' | 'lastName' | 'displayName' | 'numberOfOrders' | 'createdAt' | 'updatedAt' | 'tags'>
    & { defaultAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'id' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip'>>, defaultPhoneNumber?: AdminTypes.Maybe<Pick<AdminTypes.CustomerPhoneNumber, 'phoneNumber' | 'marketingState'>>, defaultEmailAddress?: AdminTypes.Maybe<Pick<AdminTypes.CustomerEmailAddress, 'emailAddress' | 'marketingState'>>, amountSpent: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }
  )> };

export type GetCustomerMetafieldsQueryVariables = AdminTypes.Exact<{
  customerId: AdminTypes.Scalars['ID']['input'];
  metafieldsCount: AdminTypes.Scalars['Int']['input'];
}>;


export type GetCustomerMetafieldsQuery = { customer?: AdminTypes.Maybe<(
    Pick<AdminTypes.Customer, 'id' | 'firstName' | 'lastName' | 'displayName' | 'numberOfOrders' | 'createdAt' | 'updatedAt' | 'tags'>
    & { defaultAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'id' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip'>>, defaultPhoneNumber?: AdminTypes.Maybe<Pick<AdminTypes.CustomerPhoneNumber, 'phoneNumber' | 'marketingState'>>, defaultEmailAddress?: AdminTypes.Maybe<Pick<AdminTypes.CustomerEmailAddress, 'emailAddress' | 'marketingState'>>, amountSpent: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'>, metafields: { edges: Array<{ node: (
          Pick<AdminTypes.Metafield, 'id' | 'key' | 'value'>
          & { definition?: AdminTypes.Maybe<Pick<AdminTypes.MetafieldDefinition, 'id'>> }
        ) }> } }
  )> };

export type UpdateCustomerMutationVariables = AdminTypes.Exact<{
  input: AdminTypes.CustomerInput;
  metafieldsCount: AdminTypes.Scalars['Int']['input'];
}>;


export type UpdateCustomerMutation = { customerUpdate?: AdminTypes.Maybe<{ customer?: AdminTypes.Maybe<(
      Pick<AdminTypes.Customer, 'id' | 'firstName' | 'lastName' | 'displayName' | 'numberOfOrders' | 'createdAt' | 'updatedAt' | 'tags'>
      & { defaultAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'id' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip'>>, defaultPhoneNumber?: AdminTypes.Maybe<Pick<AdminTypes.CustomerPhoneNumber, 'phoneNumber' | 'marketingState'>>, defaultEmailAddress?: AdminTypes.Maybe<Pick<AdminTypes.CustomerEmailAddress, 'emailAddress' | 'marketingState'>>, amountSpent: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'>, metafields: { edges: Array<{ node: (
            Pick<AdminTypes.Metafield, 'id' | 'key' | 'value'>
            & { definition?: AdminTypes.Maybe<Pick<AdminTypes.MetafieldDefinition, 'id'>> }
          ) }> } }
    )>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type GetCustomersQueryVariables = AdminTypes.Exact<{
  query: AdminTypes.Scalars['String']['input'];
  first: AdminTypes.Scalars['Int']['input'];
  after?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetCustomersQuery = { customers: { edges: Array<(
      Pick<AdminTypes.CustomerEdge, 'cursor'>
      & { node: (
        Pick<AdminTypes.Customer, 'id' | 'firstName' | 'lastName' | 'displayName' | 'numberOfOrders' | 'createdAt' | 'updatedAt' | 'tags'>
        & { defaultPhoneNumber?: AdminTypes.Maybe<Pick<AdminTypes.CustomerPhoneNumber, 'phoneNumber' | 'marketingState'>>, defaultEmailAddress?: AdminTypes.Maybe<Pick<AdminTypes.CustomerEmailAddress, 'emailAddress' | 'marketingState'>>, defaultAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'id' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip'>>, amountSpent: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }
      ) }
    )>, pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'startCursor' | 'endCursor'> } };

export type GetDeliveryCustomizationsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  query?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetDeliveryCustomizationsQuery = { deliveryCustomizations: { edges: Array<{ node: (
        Pick<AdminTypes.DeliveryCustomization, 'id' | 'enabled' | 'title' | 'functionId'>
        & { errorHistory?: AdminTypes.Maybe<Pick<AdminTypes.FunctionsErrorHistory, 'errorsFirstOccurredAt' | 'firstOccurredAt' | 'hasBeenSharedSinceLastError' | 'hasSharedRecentErrors'>> }
      ) }> } };

export type CreateDeliveryCustomizationMutationVariables = AdminTypes.Exact<{
  deliveryCustomization: AdminTypes.DeliveryCustomizationInput;
}>;


export type CreateDeliveryCustomizationMutation = { deliveryCustomizationCreate?: AdminTypes.Maybe<{ deliveryCustomization?: AdminTypes.Maybe<Pick<AdminTypes.DeliveryCustomization, 'id' | 'title' | 'enabled' | 'functionId'>>, userErrors: Array<Pick<AdminTypes.DeliveryCustomizationError, 'field' | 'message'>> }> };

export type UpdateDeliveryCustomizationMutationVariables = AdminTypes.Exact<{
  deliveryCustomization: AdminTypes.DeliveryCustomizationInput;
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type UpdateDeliveryCustomizationMutation = { deliveryCustomizationUpdate?: AdminTypes.Maybe<{ deliveryCustomization?: AdminTypes.Maybe<Pick<AdminTypes.DeliveryCustomization, 'id' | 'enabled' | 'title' | 'functionId'>>, userErrors: Array<Pick<AdminTypes.DeliveryCustomizationError, 'field' | 'message'>> }> };

export type DeleteDeliveryCustomizationMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeleteDeliveryCustomizationMutation = { deliveryCustomizationDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.DeliveryCustomizationDeletePayload, 'deletedId'>
    & { userErrors: Array<Pick<AdminTypes.DeliveryCustomizationError, 'field' | 'message'>> }
  )> };

export type GetDeliveryProfilesQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  firstLocationGroupZones: AdminTypes.Scalars['Int']['input'];
  after?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetDeliveryProfilesQuery = { deliveryProfiles: { edges: Array<{ node: (
        Pick<AdminTypes.DeliveryProfile, 'id' | 'name' | 'default' | 'activeMethodDefinitionsCount' | 'legacyMode' | 'locationsWithoutRatesCount' | 'originLocationCount' | 'zoneCountryCount'>
        & { productVariantsCount?: AdminTypes.Maybe<(
          { __typename: 'Count' }
          & Pick<AdminTypes.Count, 'count'>
        )>, profileLocationGroups: Array<{ locationGroup: Pick<AdminTypes.DeliveryLocationGroup, 'id'>, locationGroupZones: { edges: Array<{ node: { zone: Pick<AdminTypes.DeliveryZone, 'id' | 'name'> } }> } }> }
      ) }>, pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'endCursor'> } };

export type GetDeliveryProfileQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetDeliveryProfileQuery = { deliveryProfile?: AdminTypes.Maybe<(
    Pick<AdminTypes.DeliveryProfile, 'id' | 'name' | 'default' | 'activeMethodDefinitionsCount' | 'legacyMode' | 'locationsWithoutRatesCount' | 'originLocationCount' | 'zoneCountryCount'>
    & { productVariantsCount?: AdminTypes.Maybe<(
      { __typename: 'Count' }
      & Pick<AdminTypes.Count, 'count'>
    )>, profileLocationGroups: Array<{ locationGroup: Pick<AdminTypes.DeliveryLocationGroup, 'id'>, locationGroupZones: { edges: Array<{ node: { zone: Pick<AdminTypes.DeliveryZone, 'id' | 'name'> } }> } }> }
  )> };

export type UpdateDeliveryProfileMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  profile: AdminTypes.DeliveryProfileInput;
  firstLocationGroupZones: AdminTypes.Scalars['Int']['input'];
}>;


export type UpdateDeliveryProfileMutation = { deliveryProfileUpdate?: AdminTypes.Maybe<{ profile?: AdminTypes.Maybe<(
      Pick<AdminTypes.DeliveryProfile, 'id' | 'name' | 'default' | 'locationsWithoutRatesCount'>
      & { profileLocationGroups: Array<{ locationGroup: Pick<AdminTypes.DeliveryLocationGroup, 'id'>, locationGroupZones: { edges: Array<{ node: { zone: Pick<AdminTypes.DeliveryZone, 'id' | 'name'> } }> } }> }
    )>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type CreateDiscountCodeAppMutationVariables = AdminTypes.Exact<{
  codeAppDiscount: AdminTypes.DiscountCodeAppInput;
}>;


export type CreateDiscountCodeAppMutation = { discountCodeAppCreate?: AdminTypes.Maybe<{ codeAppDiscount?: AdminTypes.Maybe<(
      Pick<AdminTypes.DiscountCodeApp, 'discountId' | 'title' | 'status' | 'usageLimit'>
      & { appDiscountType: Pick<AdminTypes.AppDiscountType, 'description' | 'functionId'>, combinesWith: Pick<AdminTypes.DiscountCombinesWith, 'orderDiscounts' | 'productDiscounts' | 'shippingDiscounts'>, codes: { nodes: Array<Pick<AdminTypes.DiscountRedeemCode, 'code'>> } }
    )>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type UpdateDiscountCodeAppMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  codeAppDiscount: AdminTypes.DiscountCodeAppInput;
}>;


export type UpdateDiscountCodeAppMutation = { discountCodeAppUpdate?: AdminTypes.Maybe<{ codeAppDiscount?: AdminTypes.Maybe<Pick<AdminTypes.DiscountCodeApp, 'discountId' | 'title' | 'endsAt' | 'status'>>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type CreateDiscountCodeBasicMutationVariables = AdminTypes.Exact<{
  basicCodeDiscount: AdminTypes.DiscountCodeBasicInput;
}>;


export type CreateDiscountCodeBasicMutation = { discountCodeBasicCreate?: AdminTypes.Maybe<{ codeDiscountNode?: AdminTypes.Maybe<(
      Pick<AdminTypes.DiscountCodeNode, 'id'>
      & { codeDiscount: Pick<AdminTypes.DiscountCodeBasic, 'title' | 'startsAt' | 'endsAt' | 'status'> }
    )>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type UpdateDiscountCodeBasicMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  basicCodeDiscount: AdminTypes.DiscountCodeBasicInput;
}>;


export type UpdateDiscountCodeBasicMutation = { discountCodeBasicUpdate?: AdminTypes.Maybe<{ codeDiscountNode?: AdminTypes.Maybe<Pick<AdminTypes.DiscountCodeNode, 'id'>>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type ActivateDiscountCodeMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type ActivateDiscountCodeMutation = { discountCodeActivate?: AdminTypes.Maybe<{ codeDiscountNode?: AdminTypes.Maybe<{ codeDiscount: Pick<AdminTypes.DiscountCodeApp, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountCodeBasic, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountCodeBxgy, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountCodeFreeShipping, 'title' | 'status' | 'startsAt' | 'endsAt'> }>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type DeactivateDiscountCodeMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeactivateDiscountCodeMutation = { discountCodeDeactivate?: AdminTypes.Maybe<{ codeDiscountNode?: AdminTypes.Maybe<{ codeDiscount: Pick<AdminTypes.DiscountCodeApp, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountCodeBasic, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountCodeBxgy, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountCodeFreeShipping, 'title' | 'status' | 'startsAt' | 'endsAt'> }>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type DeleteDiscountCodeMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeleteDiscountCodeMutation = { discountCodeDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.DiscountCodeDeletePayload, 'deletedCodeDiscountId'>
    & { userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }
  )> };

export type CreateAutomaticAppDiscountMutationVariables = AdminTypes.Exact<{
  discount: AdminTypes.DiscountAutomaticAppInput;
}>;


export type CreateAutomaticAppDiscountMutation = { discountAutomaticAppCreate?: AdminTypes.Maybe<{ automaticAppDiscount?: AdminTypes.Maybe<(
      Pick<AdminTypes.DiscountAutomaticApp, 'discountId' | 'title' | 'startsAt' | 'endsAt' | 'status'>
      & { appDiscountType: Pick<AdminTypes.AppDiscountType, 'appKey' | 'functionId'>, combinesWith: Pick<AdminTypes.DiscountCombinesWith, 'orderDiscounts' | 'productDiscounts' | 'shippingDiscounts'> }
    )>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type UpdateAutomaticAppDiscountMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  discount: AdminTypes.DiscountAutomaticAppInput;
}>;


export type UpdateAutomaticAppDiscountMutation = { discountAutomaticAppUpdate?: AdminTypes.Maybe<{ automaticAppDiscount?: AdminTypes.Maybe<(
      Pick<AdminTypes.DiscountAutomaticApp, 'title' | 'status'>
      & { appDiscountType: Pick<AdminTypes.AppDiscountType, 'appKey' | 'functionId'> }
    )>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type CreateAutomaticBasicDiscountMutationVariables = AdminTypes.Exact<{
  automaticBasicDiscount: AdminTypes.DiscountAutomaticBasicInput;
}>;


export type CreateAutomaticBasicDiscountMutation = { discountAutomaticBasicCreate?: AdminTypes.Maybe<{ automaticDiscountNode?: AdminTypes.Maybe<(
      Pick<AdminTypes.DiscountAutomaticNode, 'id'>
      & { automaticDiscount: (
        Pick<AdminTypes.DiscountAutomaticBasic, 'title' | 'startsAt'>
        & { combinesWith: Pick<AdminTypes.DiscountCombinesWith, 'productDiscounts' | 'shippingDiscounts' | 'orderDiscounts'>, minimumRequirement?: AdminTypes.Maybe<{ greaterThanOrEqualToSubtotal: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }>, customerGets: { value: { amount: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, items: Pick<AdminTypes.AllDiscountItems, 'allItems'> } }
      ) }
    )>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'code' | 'message'>> }> };

export type UpdateAutomaticBasicDiscountMutationVariables = AdminTypes.Exact<{
  automaticBasicDiscount: AdminTypes.DiscountAutomaticBasicInput;
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type UpdateAutomaticBasicDiscountMutation = { discountAutomaticBasicUpdate?: AdminTypes.Maybe<{ automaticDiscountNode?: AdminTypes.Maybe<(
      Pick<AdminTypes.DiscountAutomaticNode, 'id'>
      & { automaticDiscount: (
        Pick<AdminTypes.DiscountAutomaticBasic, 'title' | 'startsAt' | 'endsAt' | 'status'>
        & { combinesWith: Pick<AdminTypes.DiscountCombinesWith, 'productDiscounts' | 'shippingDiscounts' | 'orderDiscounts'>, minimumRequirement?: AdminTypes.Maybe<{ greaterThanOrEqualToSubtotal: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }>, customerGets: { value: { amount: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, items: Pick<AdminTypes.AllDiscountItems, 'allItems'> } }
      ) }
    )>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type CreateAutomaticBxgyDiscountMutationVariables = AdminTypes.Exact<{
  automaticBxgyDiscount: AdminTypes.DiscountAutomaticBxgyInput;
}>;


export type CreateAutomaticBxgyDiscountMutation = { discountAutomaticBxgyCreate?: AdminTypes.Maybe<{ automaticDiscountNode?: AdminTypes.Maybe<(
      Pick<AdminTypes.DiscountAutomaticNode, 'id'>
      & { automaticDiscount: Pick<AdminTypes.DiscountAutomaticApp, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticBasic, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticBxgy, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticFreeShipping, 'title' | 'status' | 'startsAt' | 'endsAt'> }
    )>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type UpdateAutomaticBxgyDiscountMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  automaticBxgyDiscount: AdminTypes.DiscountAutomaticBxgyInput;
}>;


export type UpdateAutomaticBxgyDiscountMutation = { discountAutomaticBxgyUpdate?: AdminTypes.Maybe<{ automaticDiscountNode?: AdminTypes.Maybe<(
      Pick<AdminTypes.DiscountAutomaticNode, 'id'>
      & { automaticDiscount: Pick<AdminTypes.DiscountAutomaticApp, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticBasic, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticBxgy, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticFreeShipping, 'title' | 'status' | 'startsAt' | 'endsAt'> }
    )>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type DeleteAutomaticDiscountMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeleteAutomaticDiscountMutation = { discountAutomaticDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.DiscountAutomaticDeletePayload, 'deletedAutomaticDiscountId'>
    & { userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }
  )> };

export type ActivateAutomaticDiscountMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type ActivateAutomaticDiscountMutation = { discountAutomaticActivate?: AdminTypes.Maybe<{ automaticDiscountNode?: AdminTypes.Maybe<{ automaticDiscount: Pick<AdminTypes.DiscountAutomaticApp, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticBasic, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticBxgy, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticFreeShipping, 'title' | 'status' | 'startsAt' | 'endsAt'> }>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type DeactivateAutomaticDiscountMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeactivateAutomaticDiscountMutation = { discountAutomaticDeactivate?: AdminTypes.Maybe<{ automaticDiscountNode?: AdminTypes.Maybe<{ automaticDiscount: Pick<AdminTypes.DiscountAutomaticApp, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticBasic, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticBxgy, 'title' | 'status' | 'startsAt' | 'endsAt'> | Pick<AdminTypes.DiscountAutomaticFreeShipping, 'title' | 'status' | 'startsAt' | 'endsAt'> }>, userErrors: Array<Pick<AdminTypes.DiscountUserError, 'field' | 'message'>> }> };

export type FlowTriggerReceiveMutationVariables = AdminTypes.Exact<{
  handle: AdminTypes.Scalars['String']['input'];
  payload: AdminTypes.Scalars['JSON']['input'];
}>;


export type FlowTriggerReceiveMutation = { flowTriggerReceive?: AdminTypes.Maybe<{ userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type GetShopifyFunctionsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  apiType?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetShopifyFunctionsQuery = { shopifyFunctions: { edges: Array<{ node: (
        Pick<AdminTypes.ShopifyFunction, 'id' | 'apiType' | 'apiVersion' | 'appKey' | 'description' | 'inputQuery' | 'title' | 'useCreationUi'>
        & { app: Pick<AdminTypes.App, 'id' | 'title' | 'handle'>, appBridge: Pick<AdminTypes.FunctionsAppBridge, 'createPath' | 'detailsPath'> }
      ) }> } };

export type GetShopifyFunctionQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['String']['input'];
}>;


export type GetShopifyFunctionQuery = { shopifyFunction?: AdminTypes.Maybe<(
    Pick<AdminTypes.ShopifyFunction, 'id' | 'apiType' | 'apiVersion' | 'appKey' | 'description' | 'inputQuery' | 'title' | 'useCreationUi'>
    & { app: Pick<AdminTypes.App, 'id' | 'title' | 'handle'>, appBridge: Pick<AdminTypes.FunctionsAppBridge, 'createPath' | 'detailsPath'> }
  )> };

export type GetCartTransformsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetCartTransformsQuery = { cartTransforms: { edges: Array<{ node: (
        Pick<AdminTypes.CartTransform, 'id' | 'functionId' | 'blockOnFailure'>
        & { metafield?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'id' | 'value'>>, metafields: { edges: Array<{ node: Pick<AdminTypes.Metafield, 'id' | 'namespace' | 'key' | 'value'> }> } }
      ) }>, pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'startCursor' | 'endCursor'> } };

export type CreateCartTransformMutationVariables = AdminTypes.Exact<{
  functionId: AdminTypes.Scalars['String']['input'];
  blockOnFailure?: AdminTypes.InputMaybe<AdminTypes.Scalars['Boolean']['input']>;
  metafields?: AdminTypes.InputMaybe<Array<AdminTypes.MetafieldInput> | AdminTypes.MetafieldInput>;
}>;


export type CreateCartTransformMutation = { cartTransformCreate?: AdminTypes.Maybe<{ cartTransform?: AdminTypes.Maybe<(
      Pick<AdminTypes.CartTransform, 'id' | 'functionId' | 'blockOnFailure'>
      & { metafield?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'id' | 'value'>> }
    )>, userErrors: Array<Pick<AdminTypes.CartTransformCreateUserError, 'field' | 'message' | 'code'>> }> };

export type DeleteCartTransformMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeleteCartTransformMutation = { cartTransformDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.CartTransformDeletePayload, 'deletedId'>
    & { userErrors: Array<Pick<AdminTypes.CartTransformDeleteUserError, 'field' | 'message' | 'code'>> }
  )> };

export type SetMetafieldsMutationVariables = AdminTypes.Exact<{
  metafields: Array<AdminTypes.MetafieldsSetInput> | AdminTypes.MetafieldsSetInput;
}>;


export type SetMetafieldsMutation = { metafieldsSet?: AdminTypes.Maybe<{ metafields?: AdminTypes.Maybe<Array<(
      Pick<AdminTypes.Metafield, 'id' | 'namespace' | 'key' | 'type' | 'value' | 'jsonValue'>
      & { owner: Pick<AdminTypes.CartTransform, 'id' | 'functionId'> }
    )>>, userErrors: Array<Pick<AdminTypes.MetafieldsSetUserError, 'field' | 'message' | 'code'>> }> };

export type GetMenusQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  endCursor?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
  query?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetMenusQuery = { menus: { edges: Array<{ node: Pick<AdminTypes.Menu, 'id' | 'title' | 'handle' | 'isDefault'> }>, pageInfo: Pick<AdminTypes.PageInfo, 'endCursor' | 'hasNextPage' | 'hasPreviousPage' | 'startCursor'> } };

export type GetMenusPaginationQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  startCursor?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetMenusPaginationQuery = { menus: { edges: Array<{ node: Pick<AdminTypes.Menu, 'id' | 'title' | 'handle' | 'isDefault'> }>, pageInfo: Pick<AdminTypes.PageInfo, 'endCursor' | 'hasNextPage' | 'hasPreviousPage' | 'startCursor'> } };

export type GetDuplicateMenusQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  query?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetDuplicateMenusQuery = { menus: { edges: Array<{ node: (
        Pick<AdminTypes.Menu, 'id' | 'title' | 'handle'>
        & { items: Array<(
          Pick<AdminTypes.MenuItem, 'id' | 'resourceId' | 'tags' | 'title' | 'type' | 'url'>
          & { items: Array<(
            Pick<AdminTypes.MenuItem, 'id' | 'resourceId' | 'tags' | 'title' | 'type' | 'url'>
            & { items: Array<(
              Pick<AdminTypes.MenuItem, 'id' | 'resourceId' | 'tags' | 'title' | 'type' | 'url'>
              & { items: Array<Pick<AdminTypes.MenuItem, 'id'>> }
            )> }
          )> }
        )> }
      ) }> } };

export type CreateMenuMutationVariables = AdminTypes.Exact<{
  title: AdminTypes.Scalars['String']['input'];
  handle: AdminTypes.Scalars['String']['input'];
  items: Array<AdminTypes.MenuItemCreateInput> | AdminTypes.MenuItemCreateInput;
}>;


export type CreateMenuMutation = { menuCreate?: AdminTypes.Maybe<{ menu?: AdminTypes.Maybe<Pick<AdminTypes.Menu, 'id'>>, userErrors: Array<Pick<AdminTypes.MenuCreateUserError, 'code' | 'message' | 'field'>> }> };

export type GetPaymentCustomizationsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  query?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetPaymentCustomizationsQuery = { paymentCustomizations: { edges: Array<{ node: (
        Pick<AdminTypes.PaymentCustomization, 'id' | 'enabled' | 'title' | 'functionId'>
        & { metafield?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'value' | 'jsonValue'>>, errorHistory?: AdminTypes.Maybe<Pick<AdminTypes.FunctionsErrorHistory, 'errorsFirstOccurredAt' | 'firstOccurredAt' | 'hasBeenSharedSinceLastError' | 'hasSharedRecentErrors'>> }
      ) }> } };

export type CreatePaymentCustomizationMutationVariables = AdminTypes.Exact<{
  paymentCustomization: AdminTypes.PaymentCustomizationInput;
}>;


export type CreatePaymentCustomizationMutation = { paymentCustomizationCreate?: AdminTypes.Maybe<{ paymentCustomization?: AdminTypes.Maybe<Pick<AdminTypes.PaymentCustomization, 'id' | 'title' | 'enabled' | 'functionId'>>, userErrors: Array<Pick<AdminTypes.PaymentCustomizationError, 'field' | 'message'>> }> };

export type UpdatePaymentCustomizationMutationVariables = AdminTypes.Exact<{
  paymentCustomization: AdminTypes.PaymentCustomizationInput;
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type UpdatePaymentCustomizationMutation = { paymentCustomizationUpdate?: AdminTypes.Maybe<{ paymentCustomization?: AdminTypes.Maybe<Pick<AdminTypes.PaymentCustomization, 'id' | 'enabled' | 'title' | 'functionId'>>, userErrors: Array<Pick<AdminTypes.PaymentCustomizationError, 'field' | 'message'>> }> };

export type DeletePaymentCustomizationMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeletePaymentCustomizationMutation = { paymentCustomizationDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.PaymentCustomizationDeletePayload, 'deletedId'>
    & { userErrors: Array<Pick<AdminTypes.PaymentCustomizationError, 'field' | 'message'>> }
  )> };

export type BulkGetProductsWithPricesQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type BulkGetProductsWithPricesQuery = { products: { edges: Array<{ node: (
        Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'vendor' | 'productType' | 'tags' | 'status'>
        & { collections: { edges: Array<{ node: Pick<AdminTypes.Collection, 'id' | 'title' | 'handle'> }> }, variants: { edges: Array<{ node: (
              Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'sku' | 'price' | 'compareAtPrice' | 'inventoryQuantity'>
              & { inventoryItem: (
                Pick<AdminTypes.InventoryItem, 'id'>
                & { unitCost?: AdminTypes.Maybe<Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'>> }
              ) }
            ) }> } }
      ) }> } };

export type GetProductWithPricesQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetProductWithPricesQuery = { product?: AdminTypes.Maybe<(
    Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'vendor' | 'productType' | 'tags' | 'status'>
    & { collections: { edges: Array<{ node: Pick<AdminTypes.Collection, 'id' | 'title' | 'handle'> }> }, variants: { edges: Array<{ node: (
          Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'sku' | 'price' | 'compareAtPrice' | 'inventoryQuantity'>
          & { inventoryItem: (
            Pick<AdminTypes.InventoryItem, 'id'>
            & { unitCost?: AdminTypes.Maybe<Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'>> }
          ) }
        ) }> } }
  )> };

export type GetProductsByCollectionQueryVariables = AdminTypes.Exact<{
  collectionId: AdminTypes.Scalars['ID']['input'];
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetProductsByCollectionQuery = { collection?: AdminTypes.Maybe<(
    Pick<AdminTypes.Collection, 'id' | 'title'>
    & { products: { edges: Array<{ node: (
          Pick<AdminTypes.Product, 'id' | 'title' | 'handle'>
          & { variants: { edges: Array<{ node: Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'sku' | 'price' | 'compareAtPrice'> }> } }
        ) }>, pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'endCursor'> } }
  )> };

export type BulkUpdateVariantPricesMutationVariables = AdminTypes.Exact<{
  productId: AdminTypes.Scalars['ID']['input'];
  mutations: Array<AdminTypes.ProductVariantsBulkInput> | AdminTypes.ProductVariantsBulkInput;
}>;


export type BulkUpdateVariantPricesMutation = { productVariantsBulkUpdate?: AdminTypes.Maybe<{ productVariants?: AdminTypes.Maybe<Array<Pick<AdminTypes.ProductVariant, 'id' | 'price' | 'compareAtPrice'>>>, userErrors: Array<Pick<AdminTypes.ProductVariantsBulkUpdateUserError, 'field' | 'message'>> }> };

export type RollbackVariantPriceMutationVariables = AdminTypes.Exact<{
  productId: AdminTypes.Scalars['ID']['input'];
  variants: Array<AdminTypes.ProductVariantsBulkInput> | AdminTypes.ProductVariantsBulkInput;
}>;


export type RollbackVariantPriceMutation = { productVariantsBulkUpdate?: AdminTypes.Maybe<{ productVariants?: AdminTypes.Maybe<Array<Pick<AdminTypes.ProductVariant, 'id' | 'price'>>>, userErrors: Array<Pick<AdminTypes.ProductVariantsBulkUpdateUserError, 'field' | 'message'>> }> };

export type GetShopCurrencyQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type GetShopCurrencyQuery = { shop: (
    Pick<AdminTypes.Shop, 'id' | 'name' | 'currencyCode'>
    & { currencyFormats: Pick<AdminTypes.CurrencyFormats, 'moneyFormat' | 'moneyWithCurrencyFormat'> }
  ) };

export type SearchProductsForPricingQueryVariables = AdminTypes.Exact<{
  query: AdminTypes.Scalars['String']['input'];
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type SearchProductsForPricingQuery = { products: { edges: Array<{ node: (
        Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'vendor' | 'productType' | 'tags'>
        & { variants: { edges: Array<{ node: Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'sku' | 'price' | 'compareAtPrice'> }> } }
      ) }>, pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'endCursor'> } };

export type GetVariantCostsQueryVariables = AdminTypes.Exact<{
  variantIds: Array<AdminTypes.Scalars['ID']['input']> | AdminTypes.Scalars['ID']['input'];
}>;


export type GetVariantCostsQuery = { nodes: Array<AdminTypes.Maybe<(
    Pick<AdminTypes.ProductVariant, 'id'>
    & { inventoryItem: (
      Pick<AdminTypes.InventoryItem, 'id'>
      & { unitCost?: AdminTypes.Maybe<Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'>> }
    ) }
  )>> };

export type UpdateInventoryItemCostMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  input: AdminTypes.InventoryItemInput;
}>;


export type UpdateInventoryItemCostMutation = { inventoryItemUpdate?: AdminTypes.Maybe<{ inventoryItem?: AdminTypes.Maybe<(
      Pick<AdminTypes.InventoryItem, 'id'>
      & { unitCost?: AdminTypes.Maybe<Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'>> }
    )>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type GetProductPriceHistoryQueryVariables = AdminTypes.Exact<{
  productId: AdminTypes.Scalars['ID']['input'];
}>;


export type GetProductPriceHistoryQuery = { product?: AdminTypes.Maybe<(
    Pick<AdminTypes.Product, 'id'>
    & { metafields: { edges: Array<{ node: Pick<AdminTypes.Metafield, 'id' | 'key' | 'value' | 'type'> }> } }
  )> };

export type UpsertPriceHistoryMetafieldMutationVariables = AdminTypes.Exact<{
  metafields: Array<AdminTypes.MetafieldsSetInput> | AdminTypes.MetafieldsSetInput;
}>;


export type UpsertPriceHistoryMetafieldMutation = { metafieldsSet?: AdminTypes.Maybe<{ metafields?: AdminTypes.Maybe<Array<Pick<AdminTypes.Metafield, 'id' | 'key' | 'value' | 'type'>>>, userErrors: Array<Pick<AdminTypes.MetafieldsSetUserError, 'field' | 'message'>> }> };

export type GetProductTagsQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type GetProductTagsQuery = { productTags?: AdminTypes.Maybe<{ edges: Array<Pick<AdminTypes.StringEdge, 'node'>> }> };

export type BulkProductsQueryQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type BulkProductsQueryQuery = { products: { edges: Array<{ node: (
        Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'vendor' | 'productType' | 'tags' | 'status'>
        & { collections: { edges: Array<{ node: Pick<AdminTypes.Collection, 'id' | 'title' | 'handle'> }> }, variants: { edges: Array<{ node: (
              Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'sku' | 'barcode' | 'price' | 'compareAtPrice' | 'inventoryQuantity'>
              & { inventoryItem: (
                Pick<AdminTypes.InventoryItem, 'id'>
                & { unitCost?: AdminTypes.Maybe<Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'>> }
              ) }
            ) }> } }
      ) }> } };

export type GetCollectionsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetCollectionsQuery = { collections: { edges: Array<{ node: Pick<AdminTypes.Collection, 'id' | 'title' | 'handle'> }> } };

export type GetProductTypesQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetProductTypesQuery = { productTypes?: AdminTypes.Maybe<{ edges: Array<Pick<AdminTypes.StringEdge, 'node'>> }> };

export type GetVendorsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetVendorsQuery = { productVendors?: AdminTypes.Maybe<{ edges: Array<Pick<AdminTypes.StringEdge, 'node'>> }> };

export type BulkUpdateVariantsMutationVariables = AdminTypes.Exact<{
  stagedUploadPath: AdminTypes.Scalars['String']['input'];
}>;


export type BulkUpdateVariantsMutation = { bulkOperationRunMutation?: AdminTypes.Maybe<{ bulkOperation?: AdminTypes.Maybe<Pick<AdminTypes.BulkOperation, 'id' | 'status'>>, userErrors: Array<Pick<AdminTypes.BulkMutationUserError, 'field' | 'message'>> }> };

export type GetProductQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetProductQuery = { product?: AdminTypes.Maybe<(
    Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'description' | 'descriptionHtml' | 'vendor' | 'productType' | 'status' | 'onlineStoreUrl'>
    & { featuredMedia?: AdminTypes.Maybe<(
      Pick<AdminTypes.ExternalVideo, 'id'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>> }> }
    ) | (
      Pick<AdminTypes.MediaImage, 'id'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>> }> }
    ) | (
      Pick<AdminTypes.Model3d, 'id'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>> }> }
    ) | (
      Pick<AdminTypes.Video, 'id'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>> }> }
    )>, options: Array<Pick<AdminTypes.ProductOption, 'id' | 'name' | 'values'>> }
  )> };

export type GetProductDetailedQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  variantsFirst: AdminTypes.Scalars['Int']['input'];
  metafieldsFirst: AdminTypes.Scalars['Int']['input'];
}>;


export type GetProductDetailedQuery = { product?: AdminTypes.Maybe<(
    Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'description' | 'descriptionHtml' | 'vendor' | 'productType' | 'status' | 'onlineStoreUrl'>
    & { featuredMedia?: AdminTypes.Maybe<(
      Pick<AdminTypes.ExternalVideo, 'id'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>> }> }
    ) | (
      Pick<AdminTypes.MediaImage, 'id'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>> }> }
    ) | (
      Pick<AdminTypes.Model3d, 'id'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>> }> }
    ) | (
      Pick<AdminTypes.Video, 'id'>
      & { preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'width' | 'height'>> }> }
    )>, options: Array<Pick<AdminTypes.ProductOption, 'id' | 'name' | 'values'>>, variants: { edges: Array<{ node: (
          Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'price' | 'compareAtPrice' | 'sku' | 'inventoryQuantity'>
          & { selectedOptions: Array<Pick<AdminTypes.SelectedOption, 'name' | 'value'>>, image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'id' | 'url' | 'altText'>> }
        ) }> }, metafields: { edges: Array<{ node: (
          Pick<AdminTypes.Metafield, 'id' | 'key' | 'value'>
          & { definition?: AdminTypes.Maybe<Pick<AdminTypes.MetafieldDefinition, 'id'>> }
        ) }> } }
  )> };

export type SearchProductsQueryVariables = AdminTypes.Exact<{
  query: AdminTypes.Scalars['String']['input'];
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type SearchProductsQuery = { products: { edges: Array<{ node: (
        Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'status' | 'tags' | 'productType' | 'vendor'>
        & { variants: { edges: Array<{ node: Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'price' | 'sku'> }> } }
      ) }> } };

export type GetProductVariantQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetProductVariantQuery = { productVariant?: AdminTypes.Maybe<(
    Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'price' | 'compareAtPrice' | 'sku' | 'inventoryQuantity'>
    & { selectedOptions: Array<Pick<AdminTypes.SelectedOption, 'name' | 'value'>>, image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'id' | 'url' | 'altText'>>, product: Pick<AdminTypes.Product, 'id' | 'title' | 'handle'> }
  )> };

export type ProductSetMutationVariables = AdminTypes.Exact<{
  input: AdminTypes.ProductSetInput;
}>;


export type ProductSetMutation = { productSet?: AdminTypes.Maybe<{ product?: AdminTypes.Maybe<(
      Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'description' | 'vendor' | 'productType' | 'status' | 'tags'>
      & { options: Array<Pick<AdminTypes.ProductOption, 'id' | 'name' | 'values'>>, variants: { edges: Array<{ node: (
            Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'price' | 'compareAtPrice' | 'sku'>
            & { selectedOptions: Array<Pick<AdminTypes.SelectedOption, 'name' | 'value'>> }
          ) }> } }
    )>, userErrors: Array<Pick<AdminTypes.ProductSetUserError, 'field' | 'message'>> }> };

export type ProductPublishMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  input: Array<AdminTypes.PublicationInput> | AdminTypes.PublicationInput;
}>;


export type ProductPublishMutation = { publishablePublish?: AdminTypes.Maybe<{ publishable?: AdminTypes.Maybe<Pick<AdminTypes.Collection, 'publishedOnCurrentPublication'> | Pick<AdminTypes.Product, 'publishedOnCurrentPublication'>>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type GetPublicationsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetPublicationsQuery = { publications: { edges: Array<{ node: Pick<AdminTypes.Publication, 'id' | 'name'> }> } };

export type DeleteProductMutationVariables = AdminTypes.Exact<{
  input: AdminTypes.ProductDeleteInput;
}>;


export type DeleteProductMutation = { productDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.ProductDeletePayload, 'deletedProductId'>
    & { userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }
  )> };

export type UpdatePublicationMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  input: AdminTypes.PublicationUpdateInput;
}>;


export type UpdatePublicationMutation = { publicationUpdate?: AdminTypes.Maybe<{ publication?: AdminTypes.Maybe<Pick<AdminTypes.Publication, 'id'>>, userErrors: Array<Pick<AdminTypes.PublicationUserError, 'field' | 'message'>> }> };

export type GetShopPlanQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type GetShopPlanQuery = { shop: { plan: Pick<AdminTypes.ShopPlan, 'shopifyPlus' | 'publicDisplayName'> } };

export type GetShopQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type GetShopQuery = { shop: (
    Pick<AdminTypes.Shop, 'id' | 'name' | 'url' | 'currencyCode' | 'myshopifyDomain'>
    & { currencyFormats: Pick<AdminTypes.CurrencyFormats, 'moneyFormat' | 'moneyInEmailsFormat' | 'moneyWithCurrencyFormat' | 'moneyWithCurrencyInEmailsFormat'>, primaryDomain: Pick<AdminTypes.Domain, 'url' | 'host'>, plan: Pick<AdminTypes.ShopPlan, 'publicDisplayName' | 'partnerDevelopment' | 'shopifyPlus'> }
  ) };

export type GetShopMetafieldQueryVariables = AdminTypes.Exact<{
  namespace: AdminTypes.Scalars['String']['input'];
  key: AdminTypes.Scalars['String']['input'];
}>;


export type GetShopMetafieldQuery = { shop: (
    Pick<AdminTypes.Shop, 'id'>
    & { metafield?: AdminTypes.Maybe<(
      Pick<AdminTypes.Metafield, 'id' | 'namespace' | 'key' | 'type' | 'value' | 'jsonValue'>
      & { definition?: AdminTypes.Maybe<Pick<AdminTypes.MetafieldDefinition, 'id' | 'name' | 'description'>> }
    )> }
  ) };

export type GetMarketsQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type GetMarketsQuery = { markets: { edges: Array<{ node: Pick<AdminTypes.Market, 'id' | 'handle'> }> } };

export type GetShopLocalesQueryVariables = AdminTypes.Exact<{
  published?: AdminTypes.InputMaybe<AdminTypes.Scalars['Boolean']['input']>;
}>;


export type GetShopLocalesQuery = { shopLocales: Array<Pick<AdminTypes.ShopLocale, 'locale' | 'name' | 'primary' | 'published'>> };

export type GetTranslatableResourcesQueryVariables = AdminTypes.Exact<{
  resourceType: AdminTypes.TranslatableResourceType;
  first: AdminTypes.Scalars['Int']['input'];
  after?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetTranslatableResourcesQuery = { translatableResources: { edges: Array<(
      Pick<AdminTypes.TranslatableResourceEdge, 'cursor'>
      & { node: (
        Pick<AdminTypes.TranslatableResource, 'resourceId'>
        & { translatableContent: Array<Pick<AdminTypes.TranslatableContent, 'key' | 'value' | 'digest' | 'locale' | 'type'>> }
      ) }
    )>, pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'startCursor' | 'endCursor'> } };

export type GetTranslatableResourceByIdQueryVariables = AdminTypes.Exact<{
  resourceId: AdminTypes.Scalars['ID']['input'];
}>;


export type GetTranslatableResourceByIdQuery = { translatableResource?: AdminTypes.Maybe<(
    Pick<AdminTypes.TranslatableResource, 'resourceId'>
    & { translatableContent: Array<Pick<AdminTypes.TranslatableContent, 'key' | 'value' | 'digest' | 'locale' | 'type'>>, translations: Array<Pick<AdminTypes.Translation, 'key' | 'locale' | 'value' | 'outdated' | 'updatedAt'>> }
  )> };

export type RegisterTranslationsMutationVariables = AdminTypes.Exact<{
  resourceId: AdminTypes.Scalars['ID']['input'];
  translations: Array<AdminTypes.TranslationInput> | AdminTypes.TranslationInput;
}>;


export type RegisterTranslationsMutation = { translationsRegister?: AdminTypes.Maybe<{ userErrors: Array<Pick<AdminTypes.TranslationUserError, 'field' | 'message'>>, translations?: AdminTypes.Maybe<Array<Pick<AdminTypes.Translation, 'locale' | 'key' | 'value' | 'outdated' | 'updatedAt'>>> }> };

export type EnableShopLocaleMutationVariables = AdminTypes.Exact<{
  locale: AdminTypes.Scalars['String']['input'];
}>;


export type EnableShopLocaleMutation = { shopLocaleEnable?: AdminTypes.Maybe<{ userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>>, shopLocale?: AdminTypes.Maybe<Pick<AdminTypes.ShopLocale, 'locale' | 'name' | 'primary' | 'published'>> }> };

export type UpdateShopLocaleMutationVariables = AdminTypes.Exact<{
  locale: AdminTypes.Scalars['String']['input'];
  shopLocale: AdminTypes.ShopLocaleInput;
}>;


export type UpdateShopLocaleMutation = { shopLocaleUpdate?: AdminTypes.Maybe<{ userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>>, shopLocale?: AdminTypes.Maybe<Pick<AdminTypes.ShopLocale, 'locale' | 'name' | 'primary' | 'published'>> }> };

export type BulkGetTranslatableResourcesByIdsQueryVariables = AdminTypes.Exact<{
  resourceIds: Array<AdminTypes.Scalars['ID']['input']> | AdminTypes.Scalars['ID']['input'];
  first?: AdminTypes.InputMaybe<AdminTypes.Scalars['Int']['input']>;
  after?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type BulkGetTranslatableResourcesByIdsQuery = { translatableResourcesByIds: { edges: Array<(
      Pick<AdminTypes.TranslatableResourceEdge, 'cursor'>
      & { node: (
        Pick<AdminTypes.TranslatableResource, 'resourceId'>
        & { translatableContent: Array<Pick<AdminTypes.TranslatableContent, 'key' | 'value' | 'digest' | 'locale' | 'type'>> }
      ) }
    )>, pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'startCursor' | 'endCursor'> } };

export type GetProductDefaultVariantQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetProductDefaultVariantQuery = { product?: AdminTypes.Maybe<(
    Pick<AdminTypes.Product, 'id' | 'title'>
    & { defaultVariant: { edges: Array<{ node: Pick<AdminTypes.ProductVariant, 'id'> }> } }
  )> };

export type GetVariantInfoQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetVariantInfoQuery = { productVariant?: AdminTypes.Maybe<(
    Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'sku' | 'price' | 'compareAtPrice'>
    & { product: (
      Pick<AdminTypes.Product, 'id' | 'title'>
      & { featuredMedia?: AdminTypes.Maybe<{ preview?: AdminTypes.Maybe<{ image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'url' | 'altText'>> }> }> }
    ) }
  )> };

export type UpdateVariantPriceMutationVariables = AdminTypes.Exact<{
  productId: AdminTypes.Scalars['ID']['input'];
  variants: Array<AdminTypes.ProductVariantsBulkInput> | AdminTypes.ProductVariantsBulkInput;
}>;


export type UpdateVariantPriceMutation = { productVariantsBulkUpdate?: AdminTypes.Maybe<{ productVariants?: AdminTypes.Maybe<Array<Pick<AdminTypes.ProductVariant, 'id' | 'price' | 'compareAtPrice'>>>, userErrors: Array<Pick<AdminTypes.ProductVariantsBulkUpdateUserError, 'field' | 'message'>> }> };

export type PromoBannerMetaobjectCreateMutationVariables = AdminTypes.Exact<{
  metaobject: AdminTypes.MetaobjectCreateInput;
}>;


export type PromoBannerMetaobjectCreateMutation = { metaobjectCreate?: AdminTypes.Maybe<{ metaobject?: AdminTypes.Maybe<(
      Pick<AdminTypes.Metaobject, 'id' | 'handle' | 'displayName'>
      & { fields: Array<Pick<AdminTypes.MetaobjectField, 'key' | 'value'>> }
    )>, userErrors: Array<Pick<AdminTypes.MetaobjectUserError, 'field' | 'message' | 'code'>> }> };

export type PromoBannerDefinitionCreateMutationVariables = AdminTypes.Exact<{
  definition: AdminTypes.MetaobjectDefinitionCreateInput;
}>;


export type PromoBannerDefinitionCreateMutation = { metaobjectDefinitionCreate?: AdminTypes.Maybe<{ metaobjectDefinition?: AdminTypes.Maybe<(
      Pick<AdminTypes.MetaobjectDefinition, 'id' | 'name' | 'type'>
      & { fieldDefinitions: Array<(
        Pick<AdminTypes.MetaobjectFieldDefinition, 'key' | 'name'>
        & { type: Pick<AdminTypes.MetafieldDefinitionType, 'name'> }
      )> }
    )>, userErrors: Array<Pick<AdminTypes.MetaobjectUserError, 'field' | 'message' | 'code'>> }> };

export type PromoBannerDefinitionQueryVariables = AdminTypes.Exact<{
  type: AdminTypes.Scalars['String']['input'];
}>;


export type PromoBannerDefinitionQuery = { metaobjectDefinitionByType?: AdminTypes.Maybe<(
    Pick<AdminTypes.MetaobjectDefinition, 'id' | 'name' | 'type'>
    & { fieldDefinitions: Array<(
      Pick<AdminTypes.MetaobjectFieldDefinition, 'key' | 'name' | 'description' | 'required'>
      & { type: Pick<AdminTypes.MetafieldDefinitionType, 'name'>, validations: Array<Pick<AdminTypes.MetafieldDefinitionValidation, 'name' | 'value'>> }
    )> }
  )> };

export type PromoBannerDefinitionDeleteMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type PromoBannerDefinitionDeleteMutation = { metaobjectDefinitionDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.MetaobjectDefinitionDeletePayload, 'deletedId'>
    & { userErrors: Array<Pick<AdminTypes.MetaobjectUserError, 'field' | 'message' | 'code'>> }
  )> };

export type PromoBannerMetaobjectsQueryVariables = AdminTypes.Exact<{
  type: AdminTypes.Scalars['String']['input'];
  first: AdminTypes.Scalars['Int']['input'];
  after?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type PromoBannerMetaobjectsQuery = { metaobjects: { edges: Array<(
      Pick<AdminTypes.MetaobjectEdge, 'cursor'>
      & { node: (
        Pick<AdminTypes.Metaobject, 'id' | 'handle' | 'displayName' | 'updatedAt'>
        & { fields: Array<Pick<AdminTypes.MetaobjectField, 'key' | 'value' | 'type'>> }
      ) }
    )>, pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'endCursor'> } };

export type PromoBannerMetaobjectQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type PromoBannerMetaobjectQuery = { metaobject?: AdminTypes.Maybe<(
    Pick<AdminTypes.Metaobject, 'id' | 'handle' | 'displayName' | 'updatedAt'>
    & { fields: Array<Pick<AdminTypes.MetaobjectField, 'key' | 'value' | 'type'>> }
  )> };

export type PromoBannerMetaobjectUpdateMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  metaobject: AdminTypes.MetaobjectUpdateInput;
}>;


export type PromoBannerMetaobjectUpdateMutation = { metaobjectUpdate?: AdminTypes.Maybe<{ metaobject?: AdminTypes.Maybe<(
      Pick<AdminTypes.Metaobject, 'id' | 'handle' | 'displayName'>
      & { fields: Array<Pick<AdminTypes.MetaobjectField, 'key' | 'value'>> }
    )>, userErrors: Array<Pick<AdminTypes.MetaobjectUserError, 'field' | 'message' | 'code'>> }> };

export type PromoBannerMetaobjectDeleteMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type PromoBannerMetaobjectDeleteMutation = { metaobjectDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.MetaobjectDeletePayload, 'deletedId'>
    & { userErrors: Array<Pick<AdminTypes.MetaobjectUserError, 'field' | 'message' | 'code'>> }
  )> };

export type GetAbandonedCheckoutsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  after?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetAbandonedCheckoutsQuery = { abandonedCheckouts: { pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'startCursor' | 'endCursor'>, edges: Array<{ node: (
        Pick<AdminTypes.AbandonedCheckout, 'id' | 'abandonedCheckoutUrl' | 'createdAt' | 'updatedAt'>
        & { customer?: AdminTypes.Maybe<(
          Pick<AdminTypes.Customer, 'id'>
          & { defaultEmailAddress?: AdminTypes.Maybe<Pick<AdminTypes.CustomerEmailAddress, 'emailAddress'>>, defaultPhoneNumber?: AdminTypes.Maybe<Pick<AdminTypes.CustomerPhoneNumber, 'phoneNumber'>> }
        )>, totalPriceSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, subtotalPriceSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, lineItems: { edges: Array<{ node: (
              Pick<AdminTypes.AbandonedCheckoutLineItem, 'id' | 'title' | 'quantity'>
              & { variant?: AdminTypes.Maybe<(
                Pick<AdminTypes.ProductVariant, 'id' | 'title'>
                & { product: Pick<AdminTypes.Product, 'id' | 'title' | 'handle'> }
              )> }
            ) }> }, shippingAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'firstName' | 'lastName' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip' | 'phone'>>, billingAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'firstName' | 'lastName' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip' | 'phone'>> }
      ) }> } };

export type BulkGetAbandonedCheckoutsQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type BulkGetAbandonedCheckoutsQuery = { abandonedCheckouts: { edges: Array<{ node: (
        Pick<AdminTypes.AbandonedCheckout, 'id' | 'abandonedCheckoutUrl' | 'createdAt' | 'updatedAt'>
        & { customer?: AdminTypes.Maybe<(
          Pick<AdminTypes.Customer, 'id'>
          & { defaultEmailAddress?: AdminTypes.Maybe<Pick<AdminTypes.CustomerEmailAddress, 'emailAddress'>>, defaultPhoneNumber?: AdminTypes.Maybe<Pick<AdminTypes.CustomerPhoneNumber, 'phoneNumber'>> }
        )>, totalPriceSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, subtotalPriceSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, lineItems: { edges: Array<{ node: (
              Pick<AdminTypes.AbandonedCheckoutLineItem, 'id' | 'title' | 'quantity'>
              & { variant?: AdminTypes.Maybe<(
                Pick<AdminTypes.ProductVariant, 'id' | 'title'>
                & { product: Pick<AdminTypes.Product, 'id' | 'title' | 'handle'> }
              )> }
            ) }> }, shippingAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'firstName' | 'lastName' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip' | 'phone'>>, billingAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'firstName' | 'lastName' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip' | 'phone'>> }
      ) }> } };

export type GetAbandonedCheckoutByIdQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetAbandonedCheckoutByIdQuery = { abandonedCheckout?: AdminTypes.Maybe<(
    Pick<AdminTypes.AbandonedCheckout, 'id' | 'abandonedCheckoutUrl' | 'createdAt' | 'updatedAt'>
    & { customer?: AdminTypes.Maybe<(
      Pick<AdminTypes.Customer, 'id'>
      & { defaultEmailAddress?: AdminTypes.Maybe<Pick<AdminTypes.CustomerEmailAddress, 'emailAddress'>>, defaultPhoneNumber?: AdminTypes.Maybe<Pick<AdminTypes.CustomerPhoneNumber, 'phoneNumber'>> }
    )>, totalPriceSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, subtotalPriceSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, lineItems: { edges: Array<{ node: (
          Pick<AdminTypes.AbandonedCheckoutLineItem, 'id' | 'title' | 'quantity'>
          & { variant?: AdminTypes.Maybe<(
            Pick<AdminTypes.ProductVariant, 'id' | 'title'>
            & { product: Pick<AdminTypes.Product, 'id' | 'title' | 'handle'> }
          )> }
        ) }> }, shippingAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'firstName' | 'lastName' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip' | 'phone'>>, billingAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'firstName' | 'lastName' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip' | 'phone'>> }
  )> };

export type GetAbandonmentByIdQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type GetAbandonmentByIdQuery = { abandonment?: AdminTypes.Maybe<(
    Pick<AdminTypes.Abandonment, 'id' | 'createdAt'>
    & { abandonedCheckoutPayload?: AdminTypes.Maybe<(
      Pick<AdminTypes.AbandonedCheckout, 'id' | 'abandonedCheckoutUrl' | 'createdAt' | 'updatedAt'>
      & { customer?: AdminTypes.Maybe<(
        Pick<AdminTypes.Customer, 'id'>
        & { defaultEmailAddress?: AdminTypes.Maybe<Pick<AdminTypes.CustomerEmailAddress, 'emailAddress'>>, defaultPhoneNumber?: AdminTypes.Maybe<Pick<AdminTypes.CustomerPhoneNumber, 'phoneNumber'>> }
      )>, totalPriceSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, subtotalPriceSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, lineItems: { edges: Array<{ node: (
            Pick<AdminTypes.AbandonedCheckoutLineItem, 'id' | 'title' | 'quantity'>
            & { variant?: AdminTypes.Maybe<(
              Pick<AdminTypes.ProductVariant, 'id' | 'title'>
              & { product: Pick<AdminTypes.Product, 'id' | 'title' | 'handle'> }
            )> }
          ) }> }, shippingAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'firstName' | 'lastName' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip' | 'phone'>>, billingAddress?: AdminTypes.Maybe<Pick<AdminTypes.MailingAddress, 'firstName' | 'lastName' | 'address1' | 'address2' | 'city' | 'province' | 'country' | 'zip' | 'phone'>> }
    )>, customer: (
      Pick<AdminTypes.Customer, 'id'>
      & { defaultEmailAddress?: AdminTypes.Maybe<Pick<AdminTypes.CustomerEmailAddress, 'emailAddress'>>, defaultPhoneNumber?: AdminTypes.Maybe<Pick<AdminTypes.CustomerPhoneNumber, 'phoneNumber'>> }
    ) }
  )> };

export type BulkMutationPublishMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  input: Array<AdminTypes.PublicationInput> | AdminTypes.PublicationInput;
}>;


export type BulkMutationPublishMutation = { publishablePublish?: AdminTypes.Maybe<{ publishable?: AdminTypes.Maybe<Pick<AdminTypes.Collection, 'id' | 'title'> | Pick<AdminTypes.Product, 'id' | 'title'>>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type BulkMutationUnpublishMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  input: Array<AdminTypes.PublicationInput> | AdminTypes.PublicationInput;
}>;


export type BulkMutationUnpublishMutation = { publishableUnpublish?: AdminTypes.Maybe<{ publishable?: AdminTypes.Maybe<Pick<AdminTypes.Collection, 'id' | 'title'> | Pick<AdminTypes.Product, 'id' | 'title'>>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type BulkOperationRunQueryMutationVariables = AdminTypes.Exact<{
  query: AdminTypes.Scalars['String']['input'];
}>;


export type BulkOperationRunQueryMutation = { bulkOperationRunQuery?: AdminTypes.Maybe<{ bulkOperation?: AdminTypes.Maybe<Pick<AdminTypes.BulkOperation, 'id' | 'status' | 'type' | 'url' | 'partialDataUrl' | 'fileSize' | 'objectCount' | 'rootObjectCount' | 'errorCode' | 'createdAt' | 'completedAt'>>, userErrors: Array<Pick<AdminTypes.BulkOperationUserError, 'field' | 'message'>> }> };

export type BulkOperationRunMutationMutationVariables = AdminTypes.Exact<{
  mutation: AdminTypes.Scalars['String']['input'];
  stagedUploadPath: AdminTypes.Scalars['String']['input'];
  clientIdentifier?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type BulkOperationRunMutationMutation = { bulkOperationRunMutation?: AdminTypes.Maybe<{ bulkOperation?: AdminTypes.Maybe<Pick<AdminTypes.BulkOperation, 'id' | 'status' | 'type' | 'url' | 'partialDataUrl' | 'fileSize' | 'objectCount' | 'rootObjectCount' | 'errorCode' | 'createdAt' | 'completedAt'>>, userErrors: Array<Pick<AdminTypes.BulkMutationUserError, 'field' | 'message'>> }> };

export type CurrentBulkOperationQueryVariables = AdminTypes.Exact<{
  type: AdminTypes.BulkOperationType;
}>;


export type CurrentBulkOperationQuery = { currentBulkOperation?: AdminTypes.Maybe<Pick<AdminTypes.BulkOperation, 'id' | 'status' | 'errorCode' | 'createdAt' | 'completedAt' | 'objectCount' | 'fileSize' | 'url' | 'partialDataUrl' | 'type' | 'rootObjectCount'>> };

export type BulkOperationCancelMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type BulkOperationCancelMutation = { bulkOperationCancel?: AdminTypes.Maybe<{ bulkOperation?: AdminTypes.Maybe<Pick<AdminTypes.BulkOperation, 'id' | 'status'>>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type StagedUploadsCreateMutationVariables = AdminTypes.Exact<{
  input: Array<AdminTypes.StagedUploadInput> | AdminTypes.StagedUploadInput;
}>;


export type StagedUploadsCreateMutation = { stagedUploadsCreate?: AdminTypes.Maybe<{ stagedTargets?: AdminTypes.Maybe<Array<(
      Pick<AdminTypes.StagedMediaUploadTarget, 'url' | 'resourceUrl'>
      & { parameters: Array<Pick<AdminTypes.StagedUploadParameter, 'name' | 'value'>> }
    )>>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type ExportProductsQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type ExportProductsQuery = { products: { edges: Array<{ node: (
        { __typename: 'Product' }
        & Pick<AdminTypes.Product, 'id' | 'title' | 'onlineStoreUrl' | 'hasOnlyDefaultVariant' | 'handle' | 'vendor' | 'status' | 'description' | 'descriptionHtml' | 'productType' | 'tags' | 'createdAt' | 'updatedAt'>
        & { options: Array<Pick<AdminTypes.ProductOption, 'id' | 'name' | 'position' | 'values'>>, variants: { edges: Array<{ node: (
              Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'sku' | 'barcode' | 'price' | 'compareAtPrice' | 'inventoryQuantity' | 'sellableOnlineQuantity' | 'availableForSale' | 'inventoryPolicy'>
              & { image?: AdminTypes.Maybe<Pick<AdminTypes.Image, 'id' | 'altText' | 'url'>>, inventoryItem: (
                Pick<AdminTypes.InventoryItem, 'tracked' | 'requiresShipping'>
                & { unitCost?: AdminTypes.Maybe<Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'>> }
              ) }
            ) }> }, seo: Pick<AdminTypes.Seo, 'title' | 'description'>, productCategory?: AdminTypes.Maybe<{ productTaxonomyNode?: AdminTypes.Maybe<Pick<AdminTypes.ProductTaxonomyNode, 'id' | 'name' | 'fullName' | 'isLeaf' | 'isRoot'>> }>, metafields: { edges: Array<{ node: Pick<AdminTypes.Metafield, 'id' | 'namespace' | 'key' | 'value'> }> } }
      ) }> } };

export type GetOrderForFulfillmentCheckQueryVariables = AdminTypes.Exact<{
  orderId: AdminTypes.Scalars['ID']['input'];
}>;


export type GetOrderForFulfillmentCheckQuery = { order?: AdminTypes.Maybe<(
    Pick<AdminTypes.Order, 'id' | 'name' | 'displayFulfillmentStatus'>
    & { fulfillmentOrders: { edges: Array<{ node: (
          Pick<AdminTypes.FulfillmentOrder, 'id' | 'status'>
          & { lineItems: { edges: Array<{ node: (
                Pick<AdminTypes.FulfillmentOrderLineItem, 'id' | 'totalQuantity' | 'remainingQuantity' | 'productTitle' | 'variantTitle'>
                & { variant?: AdminTypes.Maybe<(
                  Pick<AdminTypes.ProductVariant, 'id'>
                  & { product: Pick<AdminTypes.Product, 'id' | 'tags'> }
                )> }
              ) }> } }
        ) }> } }
  )> };

export type CreateFulfillmentMutationVariables = AdminTypes.Exact<{
  fulfillment: AdminTypes.FulfillmentInput;
}>;


export type CreateFulfillmentMutation = { fulfillmentCreate?: AdminTypes.Maybe<{ fulfillment?: AdminTypes.Maybe<(
      Pick<AdminTypes.Fulfillment, 'id' | 'status'>
      & { trackingInfo: Array<Pick<AdminTypes.FulfillmentTrackingInfo, 'company' | 'number'>> }
    )>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type GetOrdersForPackageProtectionFulfillmentQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type GetOrdersForPackageProtectionFulfillmentQuery = { orders: { edges: Array<{ node: (
        Pick<AdminTypes.Order, 'id' | 'name' | 'createdAt' | 'displayFulfillmentStatus'>
        & { lineItems: { edges: Array<{ node: (
              Pick<AdminTypes.LineItem, 'id' | 'name' | 'quantity' | 'unfulfilledQuantity'>
              & { variant?: AdminTypes.Maybe<(
                Pick<AdminTypes.ProductVariant, 'id'>
                & { product: Pick<AdminTypes.Product, 'id' | 'title'> }
              )> }
            ) }> }, fulfillmentOrders: { edges: Array<{ node: (
              Pick<AdminTypes.FulfillmentOrder, 'id' | 'status' | 'requestStatus'>
              & { lineItems: { edges: Array<{ node: (
                    Pick<AdminTypes.FulfillmentOrderLineItem, 'id' | 'totalQuantity' | 'remainingQuantity'>
                    & { variant?: AdminTypes.Maybe<(
                      Pick<AdminTypes.ProductVariant, 'id'>
                      & { product: Pick<AdminTypes.Product, 'id' | 'title'> }
                    )> }
                  ) }> } }
            ) }> } }
      ) }> } };

export type GetOrderFulfillmentInsightsQueryVariables = AdminTypes.Exact<{
  orderId: AdminTypes.Scalars['ID']['input'];
}>;


export type GetOrderFulfillmentInsightsQuery = { order?: AdminTypes.Maybe<(
    Pick<AdminTypes.Order, 'id' | 'createdAt'>
    & { fulfillments: Array<(
      Pick<AdminTypes.Fulfillment, 'id' | 'name' | 'createdAt' | 'deliveredAt' | 'estimatedDeliveryAt' | 'inTransitAt' | 'updatedAt' | 'status' | 'displayStatus'>
      & { service?: AdminTypes.Maybe<Pick<AdminTypes.FulfillmentService, 'serviceName'>>, events: { edges: Array<{ node: Pick<AdminTypes.FulfillmentEvent, 'id' | 'createdAt' | 'estimatedDeliveryAt' | 'happenedAt' | 'status' | 'message'> }> }, trackingInfo: Array<Pick<AdminTypes.FulfillmentTrackingInfo, 'company' | 'number' | 'url'>> }
    )> }
  )> };

export type DeliveryCustomizationsSpecializedFunctionsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  query?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type DeliveryCustomizationsSpecializedFunctionsQuery = { deliveryCustomizations: { edges: Array<{ node: (
        Pick<AdminTypes.DeliveryCustomization, 'id' | 'enabled' | 'title' | 'functionId'>
        & { metafield?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'id' | 'namespace' | 'key' | 'type' | 'value'>>, errorHistory?: AdminTypes.Maybe<Pick<AdminTypes.FunctionsErrorHistory, 'errorsFirstOccurredAt' | 'firstOccurredAt' | 'hasBeenSharedSinceLastError' | 'hasSharedRecentErrors'>> }
      ) }> } };

export type DeliveryCustomizationUpdateSpecializedFunctionsMutationVariables = AdminTypes.Exact<{
  deliveryCustomization: AdminTypes.DeliveryCustomizationInput;
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeliveryCustomizationUpdateSpecializedFunctionsMutation = { deliveryCustomizationUpdate?: AdminTypes.Maybe<{ deliveryCustomization?: AdminTypes.Maybe<(
      Pick<AdminTypes.DeliveryCustomization, 'id' | 'enabled' | 'title' | 'functionId'>
      & { metafield?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'id' | 'namespace' | 'key' | 'type' | 'value'>> }
    )>, userErrors: Array<Pick<AdminTypes.DeliveryCustomizationError, 'field' | 'message'>> }> };

export type BulkGetAllInventoryItemsQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type BulkGetAllInventoryItemsQuery = { products: { edges: Array<{ node: (
        Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'status'>
        & { variants: { edges: Array<{ node: (
              Pick<AdminTypes.ProductVariant, 'id' | 'title'>
              & { inventoryItem: (
                Pick<AdminTypes.InventoryItem, 'id' | 'tracked'>
                & { inventoryLevels: { edges: Array<{ node: (
                      Pick<AdminTypes.InventoryLevel, 'id' | 'canDeactivate'>
                      & { location: Pick<AdminTypes.Location, 'id' | 'name'>, quantities: Array<Pick<AdminTypes.InventoryQuantity, 'name' | 'quantity'>> }
                    ) }> } }
              ) }
            ) }> } }
      ) }> } };

export type GetAllLocationsQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type GetAllLocationsQuery = { locations: { edges: Array<{ node: (
        Pick<AdminTypes.Location, 'id' | 'name'>
        & { address: Pick<AdminTypes.LocationAddress, 'formatted'>, fulfillmentService?: AdminTypes.Maybe<Pick<AdminTypes.FulfillmentService, 'id' | 'serviceName'>> }
      ) }> } };

export type GetInventoryLevelsQueryVariables = AdminTypes.Exact<{
  inventoryItemIds: Array<AdminTypes.Scalars['ID']['input']> | AdminTypes.Scalars['ID']['input'];
}>;


export type GetInventoryLevelsQuery = { nodes: Array<AdminTypes.Maybe<(
    Pick<AdminTypes.InventoryItem, 'id' | 'tracked'>
    & { inventoryLevels: { edges: Array<{ node: (
          Pick<AdminTypes.InventoryLevel, 'id' | 'canDeactivate'>
          & { location: Pick<AdminTypes.Location, 'id' | 'name'>, quantities: Array<Pick<AdminTypes.InventoryQuantity, 'name' | 'quantity'>> }
        ) }> } }
  )>> };

export type GetProductVariantsWithInventoryQueryVariables = AdminTypes.Exact<{
  productIds: Array<AdminTypes.Scalars['ID']['input']> | AdminTypes.Scalars['ID']['input'];
}>;


export type GetProductVariantsWithInventoryQuery = { nodes: Array<AdminTypes.Maybe<(
    Pick<AdminTypes.Product, 'id' | 'title' | 'handle'>
    & { variants: { edges: Array<{ node: (
          Pick<AdminTypes.ProductVariant, 'id' | 'title' | 'sku'>
          & { inventoryItem: Pick<AdminTypes.InventoryItem, 'id' | 'tracked'> }
        ) }> } }
  )>> };

export type InventoryActivateMutationVariables = AdminTypes.Exact<{
  inventoryItemId: AdminTypes.Scalars['ID']['input'];
  locationId: AdminTypes.Scalars['ID']['input'];
  available?: AdminTypes.InputMaybe<AdminTypes.Scalars['Int']['input']>;
  onHand?: AdminTypes.InputMaybe<AdminTypes.Scalars['Int']['input']>;
}>;


export type InventoryActivateMutation = { inventoryActivate?: AdminTypes.Maybe<{ inventoryLevel?: AdminTypes.Maybe<(
      Pick<AdminTypes.InventoryLevel, 'id'>
      & { location: Pick<AdminTypes.Location, 'id' | 'name'>, quantities: Array<Pick<AdminTypes.InventoryQuantity, 'name' | 'quantity'>> }
    )>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type InventoryDeactivateMutationVariables = AdminTypes.Exact<{
  inventoryLevelId: AdminTypes.Scalars['ID']['input'];
}>;


export type InventoryDeactivateMutation = { inventoryDeactivate?: AdminTypes.Maybe<{ userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type InventoryBulkToggleActivationMutationVariables = AdminTypes.Exact<{
  inventoryItemId: AdminTypes.Scalars['ID']['input'];
  inventoryItemUpdates: Array<AdminTypes.InventoryBulkToggleActivationInput> | AdminTypes.InventoryBulkToggleActivationInput;
}>;


export type InventoryBulkToggleActivationMutation = { inventoryBulkToggleActivation?: AdminTypes.Maybe<{ inventoryItem?: AdminTypes.Maybe<Pick<AdminTypes.InventoryItem, 'id' | 'tracked'>>, inventoryLevels?: AdminTypes.Maybe<Array<(
      Pick<AdminTypes.InventoryLevel, 'id'>
      & { location: Pick<AdminTypes.Location, 'id' | 'name'>, quantities: Array<Pick<AdminTypes.InventoryQuantity, 'name' | 'quantity'>> }
    )>>, userErrors: Array<Pick<AdminTypes.InventoryBulkToggleActivationUserError, 'field' | 'message'>> }> };

export type GetMetaobjectDefinitionsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetMetaobjectDefinitionsQuery = { metaobjectDefinitions: { edges: Array<{ node: (
        Pick<AdminTypes.MetaobjectDefinition, 'id' | 'type' | 'name' | 'description'>
        & { access: Pick<AdminTypes.MetaobjectAccess, 'admin' | 'storefront'>, capabilities: { publishable: Pick<AdminTypes.MetaobjectCapabilitiesPublishable, 'enabled'>, translatable: Pick<AdminTypes.MetaobjectCapabilitiesTranslatable, 'enabled'> }, fieldDefinitions: Array<(
          Pick<AdminTypes.MetaobjectFieldDefinition, 'key' | 'name' | 'description' | 'required'>
          & { type: Pick<AdminTypes.MetafieldDefinitionType, 'name' | 'category'>, validations: Array<Pick<AdminTypes.MetafieldDefinitionValidation, 'name' | 'type' | 'value'>> }
        )> }
      ) }> } };

export type GetMetaobjectDefinitionByTypeQueryVariables = AdminTypes.Exact<{
  type: AdminTypes.Scalars['String']['input'];
}>;


export type GetMetaobjectDefinitionByTypeQuery = { metaobjectDefinitionByType?: AdminTypes.Maybe<(
    Pick<AdminTypes.MetaobjectDefinition, 'id' | 'type' | 'name' | 'description'>
    & { access: Pick<AdminTypes.MetaobjectAccess, 'admin' | 'storefront'>, capabilities: { publishable: Pick<AdminTypes.MetaobjectCapabilitiesPublishable, 'enabled'>, translatable: Pick<AdminTypes.MetaobjectCapabilitiesTranslatable, 'enabled'> }, fieldDefinitions: Array<(
      Pick<AdminTypes.MetaobjectFieldDefinition, 'key' | 'name' | 'description' | 'required'>
      & { type: Pick<AdminTypes.MetafieldDefinitionType, 'name' | 'category'>, validations: Array<Pick<AdminTypes.MetafieldDefinitionValidation, 'name' | 'type' | 'value'>> }
    )> }
  )> };

export type GetMetaobjectsByTypeQueryVariables = AdminTypes.Exact<{
  type: AdminTypes.Scalars['String']['input'];
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetMetaobjectsByTypeQuery = { metaobjects: { edges: Array<{ node: (
        Pick<AdminTypes.Metaobject, 'id' | 'handle' | 'type' | 'displayName'>
        & { fields: Array<Pick<AdminTypes.MetaobjectField, 'key' | 'value' | 'type'>>, definition: Pick<AdminTypes.MetaobjectDefinition, 'id' | 'type' | 'name' | 'description'> }
      ) }> } };

export type CreateMetaobjectDefinitionMutationVariables = AdminTypes.Exact<{
  definition: AdminTypes.MetaobjectDefinitionCreateInput;
}>;


export type CreateMetaobjectDefinitionMutation = { metaobjectDefinitionCreate?: AdminTypes.Maybe<{ metaobjectDefinition?: AdminTypes.Maybe<(
      Pick<AdminTypes.MetaobjectDefinition, 'id' | 'type' | 'name' | 'description'>
      & { access: Pick<AdminTypes.MetaobjectAccess, 'admin' | 'storefront'>, capabilities: { publishable: Pick<AdminTypes.MetaobjectCapabilitiesPublishable, 'enabled'>, translatable: Pick<AdminTypes.MetaobjectCapabilitiesTranslatable, 'enabled'> }, fieldDefinitions: Array<(
        Pick<AdminTypes.MetaobjectFieldDefinition, 'key' | 'name' | 'description' | 'required'>
        & { type: Pick<AdminTypes.MetafieldDefinitionType, 'name' | 'category'>, validations: Array<Pick<AdminTypes.MetafieldDefinitionValidation, 'name' | 'type' | 'value'>> }
      )> }
    )>, userErrors: Array<Pick<AdminTypes.MetaobjectUserError, 'field' | 'message' | 'code'>> }> };

export type CreateMetafieldDefinitionMutationVariables = AdminTypes.Exact<{
  definition: AdminTypes.MetafieldDefinitionInput;
}>;


export type CreateMetafieldDefinitionMutation = { metafieldDefinitionCreate?: AdminTypes.Maybe<{ createdDefinition?: AdminTypes.Maybe<(
      Pick<AdminTypes.MetafieldDefinition, 'id' | 'name' | 'key' | 'namespace' | 'description' | 'ownerType'>
      & { type: Pick<AdminTypes.MetafieldDefinitionType, 'name' | 'category'>, validations: Array<Pick<AdminTypes.MetafieldDefinitionValidation, 'name' | 'type' | 'value'>>, access: Pick<AdminTypes.MetafieldAccess, 'admin' | 'storefront'> }
    )>, userErrors: Array<Pick<AdminTypes.MetafieldDefinitionCreateUserError, 'field' | 'message' | 'code' | 'elementIndex'>> }> };

export type CreateMetaobjectMutationVariables = AdminTypes.Exact<{
  metaobject: AdminTypes.MetaobjectCreateInput;
}>;


export type CreateMetaobjectMutation = { metaobjectCreate?: AdminTypes.Maybe<{ metaobject?: AdminTypes.Maybe<(
      Pick<AdminTypes.Metaobject, 'id' | 'handle' | 'type' | 'displayName'>
      & { fields: Array<Pick<AdminTypes.MetaobjectField, 'key' | 'value' | 'type'>> }
    )>, userErrors: Array<Pick<AdminTypes.MetaobjectUserError, 'field' | 'message' | 'code'>> }> };

export type SetShopMetafieldMutationVariables = AdminTypes.Exact<{
  metafields: Array<AdminTypes.MetafieldsSetInput> | AdminTypes.MetafieldsSetInput;
}>;


export type SetShopMetafieldMutation = { metafieldsSet?: AdminTypes.Maybe<{ metafields?: AdminTypes.Maybe<Array<Pick<AdminTypes.Metafield, 'id' | 'namespace' | 'key' | 'type' | 'value' | 'jsonValue'>>>, userErrors: Array<Pick<AdminTypes.MetafieldsSetUserError, 'field' | 'message' | 'code'>> }> };

export type DeleteMetafieldsMutationVariables = AdminTypes.Exact<{
  metafields: Array<AdminTypes.MetafieldIdentifierInput> | AdminTypes.MetafieldIdentifierInput;
}>;


export type DeleteMetafieldsMutation = { metafieldsDelete?: AdminTypes.Maybe<{ deletedMetafields?: AdminTypes.Maybe<Array<AdminTypes.Maybe<Pick<AdminTypes.MetafieldIdentifier, 'namespace' | 'key' | 'ownerId'>>>>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type DeleteMetaobjectDefinitionMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type DeleteMetaobjectDefinitionMutation = { metaobjectDefinitionDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.MetaobjectDefinitionDeletePayload, 'deletedId'>
    & { userErrors: Array<Pick<AdminTypes.MetaobjectUserError, 'field' | 'message' | 'code'>> }
  )> };

export type DeleteMetafieldDefinitionMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  deleteAllAssociatedMetafields: AdminTypes.Scalars['Boolean']['input'];
}>;


export type DeleteMetafieldDefinitionMutation = { metafieldDefinitionDelete?: AdminTypes.Maybe<(
    Pick<AdminTypes.MetafieldDefinitionDeletePayload, 'deletedDefinitionId'>
    & { userErrors: Array<Pick<AdminTypes.MetafieldDefinitionDeleteUserError, 'field' | 'message' | 'code'>> }
  )> };

export type GetMetafieldDefinitionsByOwnerQueryVariables = AdminTypes.Exact<{
  ownerType: AdminTypes.MetafieldOwnerType;
  first: AdminTypes.Scalars['Int']['input'];
}>;


export type GetMetafieldDefinitionsByOwnerQuery = { metafieldDefinitions: { edges: Array<{ node: (
        Pick<AdminTypes.MetafieldDefinition, 'id' | 'namespace' | 'key' | 'name' | 'description' | 'ownerType'>
        & { type: Pick<AdminTypes.MetafieldDefinitionType, 'name'> }
      ) }> } };

export type UpdateMetaobjectMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  metaobject: AdminTypes.MetaobjectUpdateInput;
}>;


export type UpdateMetaobjectMutation = { metaobjectUpdate?: AdminTypes.Maybe<{ metaobject?: AdminTypes.Maybe<(
      Pick<AdminTypes.Metaobject, 'id' | 'handle' | 'type' | 'displayName'>
      & { fields: Array<Pick<AdminTypes.MetaobjectField, 'key' | 'value' | 'type'>> }
    )>, userErrors: Array<Pick<AdminTypes.MetaobjectUserError, 'field' | 'message' | 'code'>> }> };

export type GetMetafieldDefinitionByKeyQueryVariables = AdminTypes.Exact<{
  namespace: AdminTypes.Scalars['String']['input'];
  key: AdminTypes.Scalars['String']['input'];
  ownerType: AdminTypes.MetafieldOwnerType;
}>;


export type GetMetafieldDefinitionByKeyQuery = { metafieldDefinitions: { edges: Array<{ node: (
        Pick<AdminTypes.MetafieldDefinition, 'id' | 'namespace' | 'key' | 'name' | 'description' | 'ownerType'>
        & { type: Pick<AdminTypes.MetafieldDefinitionType, 'name' | 'category'>, validations: Array<Pick<AdminTypes.MetafieldDefinitionValidation, 'name' | 'type' | 'value'>> }
      ) }> } };

export type GetMetaobjectTypesByIdsQueryVariables = AdminTypes.Exact<{
  ids: Array<AdminTypes.Scalars['ID']['input']> | AdminTypes.Scalars['ID']['input'];
}>;


export type GetMetaobjectTypesByIdsQuery = { nodes: Array<AdminTypes.Maybe<Pick<AdminTypes.Metaobject, 'id' | 'type' | 'handle' | 'displayName'>>> };

export type GetAllProductsForMatchingQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type GetAllProductsForMatchingQuery = { products: { edges: Array<{ node: (
        Pick<AdminTypes.Product, 'id' | 'handle' | 'title'>
        & { variants: { edges: Array<{ node: Pick<AdminTypes.ProductVariant, 'id' | 'sku'> }> } }
      ) }> } };

export type GetPackageProtectionOrdersQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  after?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type GetPackageProtectionOrdersQuery = { orders: { pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'startCursor' | 'endCursor'>, edges: Array<{ node: (
        Pick<AdminTypes.Order, 'id' | 'name' | 'createdAt' | 'processedAt' | 'displayFinancialStatus'>
        & { totalPriceSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, lineItems: { edges: Array<{ node: (
              Pick<AdminTypes.LineItem, 'id' | 'name' | 'quantity' | 'currentQuantity'>
              & { originalTotalSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, discountedTotalSet: { shopMoney: Pick<AdminTypes.MoneyV2, 'amount' | 'currencyCode'> }, product?: AdminTypes.Maybe<Pick<AdminTypes.Product, 'id'>>, variant?: AdminTypes.Maybe<Pick<AdminTypes.ProductVariant, 'id' | 'title'>> }
            ) }> } }
      ) }> } };

export type SpPaymentsPaymentCustomizationsQueryVariables = AdminTypes.Exact<{
  first: AdminTypes.Scalars['Int']['input'];
  query?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type SpPaymentsPaymentCustomizationsQuery = { paymentCustomizations: { edges: Array<{ node: (
        Pick<AdminTypes.PaymentCustomization, 'id' | 'enabled' | 'title' | 'functionId'>
        & { configMetafield?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'id' | 'namespace' | 'key' | 'type' | 'value' | 'jsonValue'>>, errorHistory?: AdminTypes.Maybe<Pick<AdminTypes.FunctionsErrorHistory, 'errorsFirstOccurredAt' | 'firstOccurredAt' | 'hasBeenSharedSinceLastError' | 'hasSharedRecentErrors'>> }
      ) }> } };

export type SpPaymentsPaymentCustomizationUpdateMutationVariables = AdminTypes.Exact<{
  paymentCustomization: AdminTypes.PaymentCustomizationInput;
  id: AdminTypes.Scalars['ID']['input'];
}>;


export type SpPaymentsPaymentCustomizationUpdateMutation = { paymentCustomizationUpdate?: AdminTypes.Maybe<{ paymentCustomization?: AdminTypes.Maybe<(
      Pick<AdminTypes.PaymentCustomization, 'id' | 'enabled' | 'title' | 'functionId'>
      & { configMetafield?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'id' | 'namespace' | 'key' | 'type' | 'value' | 'jsonValue'>> }
    )>, userErrors: Array<Pick<AdminTypes.PaymentCustomizationError, 'field' | 'message'>> }> };

export type BulkGetAllProductsQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type BulkGetAllProductsQuery = { products: { edges: Array<{ node: Pick<AdminTypes.Product, 'id' | 'handle' | 'title' | 'status'> }> } };

export type BulkGetProductsInPublicationQueryVariables = AdminTypes.Exact<{
  publicationId: AdminTypes.Scalars['ID']['input'];
}>;


export type BulkGetProductsInPublicationQuery = { publication?: AdminTypes.Maybe<{ products: { edges: Array<{ node: Pick<AdminTypes.Product, 'id' | 'handle' | 'title' | 'status'> }> } }> };

export type PublishablePublishMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  input: Array<AdminTypes.PublicationInput> | AdminTypes.PublicationInput;
}>;


export type PublishablePublishMutation = { publishablePublish?: AdminTypes.Maybe<{ publishable?: AdminTypes.Maybe<Pick<AdminTypes.Collection, 'publishedOnCurrentPublication'> | Pick<AdminTypes.Product, 'publishedOnCurrentPublication'>>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type PublishableUnpublishMutationVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  input: Array<AdminTypes.PublicationInput> | AdminTypes.PublicationInput;
}>;


export type PublishableUnpublishMutation = { publishableUnpublish?: AdminTypes.Maybe<{ publishable?: AdminTypes.Maybe<Pick<AdminTypes.Collection, 'publishedOnCurrentPublication'> | Pick<AdminTypes.Product, 'publishedOnCurrentPublication'>>, userErrors: Array<Pick<AdminTypes.UserError, 'field' | 'message'>> }> };

export type BulkGetAllCollectionsQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type BulkGetAllCollectionsQuery = { collections: { edges: Array<{ node: Pick<AdminTypes.Collection, 'id' | 'handle' | 'title'> }> } };

export type BulkGetCollectionsInPublicationQueryVariables = AdminTypes.Exact<{ [key: string]: never; }>;


export type BulkGetCollectionsInPublicationQuery = { publication?: AdminTypes.Maybe<{ collections: { edges: Array<{ node: Pick<AdminTypes.Collection, 'id' | 'handle' | 'title'> }> } }> };

export type ProductSpecializedWebhooksQueryVariables = AdminTypes.Exact<{
  id: AdminTypes.Scalars['ID']['input'];
  firstResourcePublications: AdminTypes.Scalars['Int']['input'];
}>;


export type ProductSpecializedWebhooksQuery = { product?: AdminTypes.Maybe<(
    Pick<AdminTypes.Product, 'id' | 'title'>
    & { resourcePublicationsV2: { edges: Array<{ node: (
          Pick<AdminTypes.ResourcePublicationV2, 'isPublished'>
          & { publication: (
            Pick<AdminTypes.Publication, 'id'>
            & { catalog?: AdminTypes.Maybe<Pick<AdminTypes.AppCatalog, 'id' | 'title'> | Pick<AdminTypes.CompanyLocationCatalog, 'id' | 'title'> | Pick<AdminTypes.MarketCatalog, 'id' | 'title'>> }
          ) }
        ) }> } }
  )> };

interface GeneratedQueryTypes {
  "#graphql\n  query GetAppScopes {\n    currentAppInstallation {\n      accessScopes {\n        handle\n        description\n      }\n    }\n  }\n": {return: GetAppScopesQuery, variables: GetAppScopesQueryVariables},
  "#graphql\n  query GetCarrierServices($first: Int!) {\n    carrierServices(first: $first) {\n      edges {\n        node {\n          id\n          name\n          active\n          callbackUrl\n          formattedName\n          supportsServiceDiscovery\n        }\n      }\n    }\n  }\n": {return: GetCarrierServicesQuery, variables: GetCarrierServicesQueryVariables},
  "#graphql\n  query GetCarrierService($id: ID!) {\n    carrierService(id: $id) {\n      id\n      name\n      active\n      callbackUrl\n      formattedName\n      supportsServiceDiscovery\n    }\n  }\n": {return: GetCarrierServiceQuery, variables: GetCarrierServiceQueryVariables},
  "#graphql\n  query GetMetafieldDefinitions($query: String!, $ownerType: MetafieldOwnerType!, $first: Int!) {\n    metafieldDefinitions(query: $query, ownerType: $ownerType, first: $first) {\n      edges {\n        node {\n          id\n          name\n          key\n          namespace\n          ownerType\n          type {\n            name\n            category\n          }\n          validations {\n            name\n            type\n            value\n          }\n        }\n      }\n    }\n  }\n": {return: GetMetafieldDefinitionsQuery, variables: GetMetafieldDefinitionsQueryVariables},
  "#graphql\n  query GetFileStatus($id: ID!) {\n    node(id: $id) {\n      ... on GenericFile {\n        id\n        fileStatus\n        url\n        preview {\n          image {\n            url\n            width\n            height\n          }\n        }\n        alt\n        createdAt\n        fileErrors {\n          code\n          message\n          details\n        }\n      }\n      ... on MediaImage {\n        id\n        fileStatus\n        image {\n          url\n          width\n          height\n        }\n        alt\n        createdAt\n        fileErrors {\n          code\n          message\n          details\n        }\n      }\n      ... on Video {\n        id\n        fileStatus\n        alt\n        createdAt\n        preview {\n          image {\n            url\n          }\n        }\n        sources {\n          url\n          format\n          mimeType\n        }\n        fileErrors {\n          code\n          message\n          details\n        }\n      }\n      ... on Model3d {\n        id\n        fileStatus\n        alt\n        createdAt\n        preview {\n          image {\n            url\n          }\n        }\n        sources {\n          url\n          format\n          mimeType\n        }\n        fileErrors {\n          code\n          message\n          details\n        }\n      }\n    }\n  }\n": {return: GetFileStatusQuery, variables: GetFileStatusQueryVariables},
  "#graphql\n  query GetCustomer($customerId: ID!) {\n    customer(id: $customerId) {\n      id\n      firstName\n      lastName\n      displayName\n      defaultAddress {\n        id\n        address1\n        address2\n        city\n        province\n        country\n        zip\n      }\n      defaultPhoneNumber {\n        phoneNumber\n        marketingState\n      }\n      defaultEmailAddress {\n        emailAddress\n        marketingState\n      }\n      amountSpent {\n        amount\n        currencyCode\n      }\n      numberOfOrders\n      createdAt\n      updatedAt\n      tags\n    }\n  }\n": {return: GetCustomerQuery, variables: GetCustomerQueryVariables},
  "#graphql\n  query GetCustomerMetafields($customerId: ID!, $metafieldsCount: Int!) {\n    customer(id: $customerId) {\n      id\n      firstName\n      lastName\n      displayName\n      defaultAddress {\n        id\n        address1\n        address2\n        city\n        province\n        country\n        zip\n      }\n      defaultPhoneNumber {\n        phoneNumber\n        marketingState\n      }\n      defaultEmailAddress {\n        emailAddress\n        marketingState\n      }\n      amountSpent {\n        amount\n        currencyCode\n      }\n      numberOfOrders\n      createdAt\n      updatedAt\n      tags\n      metafields(first: $metafieldsCount, namespace: \"tmr_app\") {\n        edges {\n          node {\n            id\n            key\n            value\n            definition {\n              id\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetCustomerMetafieldsQuery, variables: GetCustomerMetafieldsQueryVariables},
  "#graphql\n  query GetCustomers($query: String!, $first: Int!, $after: String) {\n    customers(first: $first, after: $after, query: $query) {\n      edges {\n        node {\n          id\n          firstName\n          lastName\n          defaultPhoneNumber {\n            phoneNumber\n            marketingState\n          }\n          defaultEmailAddress {\n            emailAddress\n            marketingState\n          }\n          displayName\n          defaultAddress {\n            id\n            address1\n            address2\n            city\n            province\n            country\n            zip\n          }\n          defaultPhoneNumber {\n            phoneNumber\n            marketingState\n          }\n          defaultEmailAddress {\n            emailAddress\n            marketingState\n          }\n          amountSpent{\n            amount\n            currencyCode\n          }\n          numberOfOrders\n          createdAt\n          updatedAt\n          tags\n        }\n        cursor\n      }\n      pageInfo {\n        hasNextPage\n        hasPreviousPage\n        startCursor\n        endCursor\n      }\n    }\n  }\n": {return: GetCustomersQuery, variables: GetCustomersQueryVariables},
  "#graphql\n  query GetDeliveryCustomizations($first: Int!, $query: String) {\n    deliveryCustomizations(first: $first, query: $query) {\n      edges{\n        node{\n          id\n          enabled\n          title\n          functionId\n          errorHistory{\n            errorsFirstOccurredAt\n            firstOccurredAt\n            hasBeenSharedSinceLastError\n            hasSharedRecentErrors\n          }\n        }\n      }\n    }\n  }\n": {return: GetDeliveryCustomizationsQuery, variables: GetDeliveryCustomizationsQueryVariables},
  "#graphql\n  query GetDeliveryProfiles($first: Int!, $firstLocationGroupZones: Int!, $after: String) {\n    deliveryProfiles(first: $first, after: $after) {\n      edges{\n        node{\n          id\n          name\n          default\n          activeMethodDefinitionsCount\n          legacyMode\n          locationsWithoutRatesCount\n          originLocationCount\n          zoneCountryCount\n          productVariantsCount {\n            count\n            __typename\n          }\n          profileLocationGroups{\n            locationGroup{\n              id\n            }\n            locationGroupZones(first: $firstLocationGroupZones) {\n              edges{\n                node{\n                  zone{\n                    id\n                    name\n                  }\n                }\n              }\n            }\n          }\n        }\n      }\n      pageInfo{\n        hasNextPage\n        hasPreviousPage\n        hasNextPage\n        endCursor\n      }\n    }\n  }\n": {return: GetDeliveryProfilesQuery, variables: GetDeliveryProfilesQueryVariables},
  "#graphql\n  query GetDeliveryProfile($id: ID!) {\n    deliveryProfile(id: $id) {\n      id\n      name\n      default\n      activeMethodDefinitionsCount\n      legacyMode\n      locationsWithoutRatesCount\n      originLocationCount\n      zoneCountryCount\n      productVariantsCount {\n        count\n        __typename\n      }\n      profileLocationGroups{\n        locationGroup{\n          id\n        }\n        locationGroupZones(first: 10) {\n          edges{\n            node{\n              zone{\n                id\n                name\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetDeliveryProfileQuery, variables: GetDeliveryProfileQueryVariables},
  "#graphql\n  query GetShopifyFunctions($first: Int!, $apiType: String) {\n    shopifyFunctions(first: $first, apiType: $apiType) {\n      edges{\n        node{\n          id\n          apiType\n          apiVersion\n          app{\n            id\n            title\n            handle\n          }\n          appBridge{\n            createPath\n            detailsPath\n          }\n          appKey\n          description\n          inputQuery\n          title\n          useCreationUi\n        }\n      }\n    }\n  }\n": {return: GetShopifyFunctionsQuery, variables: GetShopifyFunctionsQueryVariables},
  "#graphql\n  query GetShopifyFunction($id: String!) {\n    shopifyFunction(id: $id) {\n      id\n      apiType\n      apiVersion\n      app{\n        id\n        title\n        handle\n      }\n      appBridge{\n        createPath\n        detailsPath\n      }\n      appKey\n      description\n      inputQuery\n      title\n      useCreationUi\n    }\n  }\n": {return: GetShopifyFunctionQuery, variables: GetShopifyFunctionQueryVariables},
  "#graphql\n  query GetCartTransforms($first: Int!) {\n    cartTransforms(first: $first) {\n      edges {\n        node {\n          id\n          functionId\n          blockOnFailure\n          metafield(namespace: \"tmr_app\", key: \"function-configuration\") {\n            id\n            value\n          }\n          metafields(first: 10) {\n            edges {\n              node {\n                id\n                namespace\n                key\n                value\n              }\n            }\n          }\n        }\n      }\n      pageInfo {\n        hasNextPage\n        hasPreviousPage\n        startCursor\n        endCursor\n      }\n    }\n  }\n": {return: GetCartTransformsQuery, variables: GetCartTransformsQueryVariables},
  "#graphql\n  query GetMenus($first: Int!, $endCursor: String, $query: String) {\n    menus(first: $first, after: $endCursor, query: $query) {\n      edges{\n        node{\n          id\n          title\n          handle\n          isDefault\n        }\n      }\n      pageInfo {\n        endCursor\n        hasNextPage\n        hasPreviousPage\n        startCursor\n      }\n    }\n  }\n": {return: GetMenusQuery, variables: GetMenusQueryVariables},
  "#graphql\n  query GetMenusPagination($first: Int!, $startCursor: String) {\n    menus(last: $first, before: $startCursor) {\n      edges{\n        node{\n          id\n          title\n          handle\n          isDefault\n        }\n      }\n      pageInfo {\n        endCursor\n        hasNextPage\n        hasPreviousPage\n        startCursor\n      }\n    }\n  }\n": {return: GetMenusPaginationQuery, variables: GetMenusPaginationQueryVariables},
  "#graphql\n  query GetDuplicateMenus($first: Int!, $query: String) {\n    menus(first: $first, query: $query) {\n      edges{\n        node{\n          id\n          title\n          handle\n          items{\n            id\n            resourceId\n            tags\n            title\n            type\n            url\n            items{\n              id\n              resourceId\n              tags\n              title\n              type\n              url\n              items{\n                id\n                resourceId\n                tags\n                title\n                type\n                url\n                items{\n                  id\n                }\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetDuplicateMenusQuery, variables: GetDuplicateMenusQueryVariables},
  "#graphql\n  query GetPaymentCustomizations($first: Int!, $query: String) {\n    paymentCustomizations(first: $first, query: $query) {\n      edges{\n        node{\n          id\n          enabled\n          title\n          functionId\n          metafield(namespace: \"tmr_app\", key: \"function-configuration\") {\n            value\n            jsonValue\n          }\n          errorHistory{\n            errorsFirstOccurredAt\n            firstOccurredAt\n            hasBeenSharedSinceLastError\n            hasSharedRecentErrors\n          }\n        }\n      }\n    }\n  }\n": {return: GetPaymentCustomizationsQuery, variables: GetPaymentCustomizationsQueryVariables},
  "#graphql\n  query BulkGetProductsWithPrices {\n    products {\n      edges {\n        node {\n          id\n          title\n          handle\n          vendor\n          productType\n          tags\n          status\n          collections(first: 10) {\n            edges {\n              node {\n                id\n                title\n                handle\n              }\n            }\n          }\n          variants {\n            edges {\n              node {\n                id\n                title\n                sku\n                price\n                compareAtPrice\n                inventoryQuantity\n                inventoryItem {\n                  id\n                  unitCost {\n                    amount\n                    currencyCode\n                  }\n                }\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: BulkGetProductsWithPricesQuery, variables: BulkGetProductsWithPricesQueryVariables},
  "#graphql\n  query GetProductWithPrices($id: ID!) {\n    product(id: $id) {\n      id\n      title\n      handle\n      vendor\n      productType\n      tags\n      status\n      collections(first: 10) {\n        edges {\n          node {\n            id\n            title\n            handle\n          }\n        }\n      }\n      variants(first: 100) {\n        edges {\n          node {\n            id\n            title\n            sku\n            price\n            compareAtPrice\n            inventoryQuantity\n            inventoryItem {\n              id\n              unitCost {\n                amount\n                currencyCode\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetProductWithPricesQuery, variables: GetProductWithPricesQueryVariables},
  "#graphql\n  query GetProductsByCollection($collectionId: ID!, $first: Int!) {\n    collection(id: $collectionId) {\n      id\n      title\n      products(first: $first) {\n        edges {\n          node {\n            id\n            title\n            handle\n            variants(first: 100) {\n              edges {\n                node {\n                  id\n                  title\n                  sku\n                  price\n                  compareAtPrice\n                }\n              }\n            }\n          }\n        }\n        pageInfo {\n          hasNextPage\n          endCursor\n        }\n      }\n    }\n  }\n": {return: GetProductsByCollectionQuery, variables: GetProductsByCollectionQueryVariables},
  "#graphql\n  query GetShopCurrency {\n    shop {\n      id\n      name\n      currencyCode\n      currencyFormats {\n        moneyFormat\n        moneyWithCurrencyFormat\n      }\n    }\n  }\n": {return: GetShopCurrencyQuery, variables: GetShopCurrencyQueryVariables},
  "#graphql\n  query SearchProductsForPricing($query: String!, $first: Int!) {\n    products(first: $first, query: $query) {\n      edges {\n        node {\n          id\n          title\n          handle\n          vendor\n          productType\n          tags\n          variants(first: 100) {\n            edges {\n              node {\n                id\n                title\n                sku\n                price\n                compareAtPrice\n              }\n            }\n          }\n        }\n      }\n      pageInfo {\n        hasNextPage\n        endCursor\n      }\n    }\n  }\n": {return: SearchProductsForPricingQuery, variables: SearchProductsForPricingQueryVariables},
  "#graphql\n  query GetVariantCosts($variantIds: [ID!]!) {\n    nodes(ids: $variantIds) {\n      ... on ProductVariant {\n        id\n        inventoryItem {\n          id\n          unitCost {\n            amount\n            currencyCode\n          }\n        }\n      }\n    }\n  }\n": {return: GetVariantCostsQuery, variables: GetVariantCostsQueryVariables},
  "#graphql\n  query GetProductPriceHistory($productId: ID!) {\n    product(id: $productId) {\n      id\n      metafields(namespace: \"price_management\", first: 10) {\n        edges {\n          node {\n            id\n            key\n            value\n            type\n          }\n        }\n      }\n    }\n  }\n": {return: GetProductPriceHistoryQuery, variables: GetProductPriceHistoryQueryVariables},
  "#graphql\n  query GetProductTags {\n    productTags(first: 250) {\n      edges {\n        node\n      }\n    }\n  }\n": {return: GetProductTagsQuery, variables: GetProductTagsQueryVariables},
  "#graphql\n  query BulkProductsQuery {\n    products {\n      edges {\n        node {\n          id\n          title\n          handle\n          vendor\n          productType\n          tags\n          status\n          collections(first: 10) {\n            edges {\n              node {\n                id\n                title\n                handle\n              }\n            }\n          }\n          variants {\n            edges {\n              node {\n                id\n                title\n                sku\n                barcode\n                price\n                compareAtPrice\n                inventoryQuantity\n                inventoryItem {\n                  id\n                  unitCost {\n                    amount\n                    currencyCode\n                  }\n                }\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: BulkProductsQueryQuery, variables: BulkProductsQueryQueryVariables},
  "#graphql\n  query GetCollections($first: Int!) {\n    collections(first: $first) {\n      edges {\n        node {\n          id\n          title\n          handle\n        }\n      }\n    }\n  }\n": {return: GetCollectionsQuery, variables: GetCollectionsQueryVariables},
  "#graphql\n  query GetProductTypes($first: Int!) {\n    productTypes(first: $first) {\n      edges {\n        node\n      }\n    }\n  }\n": {return: GetProductTypesQuery, variables: GetProductTypesQueryVariables},
  "#graphql\n  query GetVendors($first: Int!) {\n    productVendors(first: $first) {\n      edges {\n        node\n      }\n    }\n  }\n": {return: GetVendorsQuery, variables: GetVendorsQueryVariables},
  "#graphql\n  query GetProduct($id: ID!) {\n    product(id: $id) {\n      id\n      title\n      handle\n      description\n      descriptionHtml\n      vendor\n      productType\n      status\n      onlineStoreUrl\n      featuredMedia {\n        id\n        preview {\n          image {\n            url\n            width\n            height\n          }\n        }\n      }\n      options {\n        id\n        name\n        values\n      }\n    }\n  }\n": {return: GetProductQuery, variables: GetProductQueryVariables},
  "#graphql\n  query GetProductDetailed($id: ID!, $variantsFirst: Int!, $metafieldsFirst: Int!) {\n    product(id: $id) {\n      id\n      title\n      handle\n      description\n      descriptionHtml\n      vendor\n      productType\n      status\n      onlineStoreUrl\n      featuredMedia {\n        id\n        preview {\n          image {\n            url\n            width\n            height\n          }\n        }\n      }\n      options {\n        id\n        name\n        values\n      }\n      variants(first: $variantsFirst) {\n        edges {\n          node {\n            id\n            title\n            price\n            compareAtPrice\n            sku\n            inventoryQuantity\n            selectedOptions {\n              name\n              value\n            }\n            image {\n              id\n              url\n              altText\n            }\n          }\n        }\n      }\n      metafields(first: $metafieldsFirst, namespace: \"tmr_app\") {\n        edges {\n          node {\n            id\n            key\n            value\n            definition {\n              id\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetProductDetailedQuery, variables: GetProductDetailedQueryVariables},
  "#graphql\n  query SearchProducts($query: String!, $first: Int!) {\n    products(query: $query, first: $first) {\n      edges {\n        node {\n          id\n          title\n          handle\n          status\n          tags\n          productType\n          vendor\n          variants(first: 5) {\n            edges {\n              node {\n                id\n                title\n                price\n                sku\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: SearchProductsQuery, variables: SearchProductsQueryVariables},
  "#graphql\n  query GetProductVariant($id: ID!) {\n    productVariant(id: $id) {\n      id\n      title\n      price\n      compareAtPrice\n      sku\n      inventoryQuantity\n      selectedOptions {\n        name\n        value\n      }\n      image {\n        id\n        url\n        altText\n      }\n      product {\n        id\n        title\n        handle\n      }\n    }\n  }\n": {return: GetProductVariantQuery, variables: GetProductVariantQueryVariables},
  "#graphql\n  query GetPublications($first: Int!) {\n    publications(first: $first) {\n      edges {\n        node {\n          id\n          name\n        }\n      }\n    }\n  }\n": {return: GetPublicationsQuery, variables: GetPublicationsQueryVariables},
  "#graphql\n  query GetShopPlan {\n    shop {\n      plan {\n        shopifyPlus\n        publicDisplayName\n      }\n    }\n  }\n": {return: GetShopPlanQuery, variables: GetShopPlanQueryVariables},
  "#graphql\n  query GetShop {\n    shop {\n      id\n      name\n      url\n      currencyCode\n      currencyFormats{\n        moneyFormat\n        moneyInEmailsFormat\n        moneyWithCurrencyFormat\n        moneyWithCurrencyInEmailsFormat\n      }\n      myshopifyDomain\n      primaryDomain {\n        url\n        host\n      }\n      plan {\n        publicDisplayName\n        partnerDevelopment\n        shopifyPlus\n      }\n    }\n  }\n": {return: GetShopQuery, variables: GetShopQueryVariables},
  "#graphql\n  query GetShopMetafield($namespace: String!, $key: String!) {\n    shop {\n      id\n      metafield(namespace: $namespace, key: $key) {\n        id\n        namespace\n        key\n        type\n        value\n        jsonValue\n        definition {\n          id\n          name\n          description\n        }\n      }\n    }\n  }\n": {return: GetShopMetafieldQuery, variables: GetShopMetafieldQueryVariables},
  "#graphql\n  query GetMarkets {\n    markets(first: 250) {\n      edges {\n        node {\n          id\n          handle\n        }\n      }\n    }\n  }\n": {return: GetMarketsQuery, variables: GetMarketsQueryVariables},
  "#graphql\n  query GetShopLocales($published: Boolean) {\n    shopLocales(published: $published) {\n      locale\n      name\n      primary\n      published\n    }\n  }\n": {return: GetShopLocalesQuery, variables: GetShopLocalesQueryVariables},
  "#graphql\n  query GetTranslatableResources(\n    $resourceType: TranslatableResourceType!\n    $first: Int!\n    $after: String\n  ) {\n    translatableResources(\n      resourceType: $resourceType\n      first: $first\n      after: $after\n    ) {\n      edges {\n        cursor\n        node {\n          resourceId\n          translatableContent {\n            key\n            value\n            digest\n            locale\n            type\n          }\n        }\n      }\n      pageInfo {\n        hasNextPage\n        hasPreviousPage\n        startCursor\n        endCursor\n      }\n    }\n  }\n": {return: GetTranslatableResourcesQuery, variables: GetTranslatableResourcesQueryVariables},
  "#graphql\n  query GetTranslatableResourceById($resourceId: ID!) {\n    translatableResource(resourceId: $resourceId) {\n      resourceId\n      translatableContent {\n        key\n        value\n        digest\n        locale\n        type\n      }\n      translations(locale: \"en\") {\n        key\n        locale\n        value\n        outdated\n        updatedAt\n      }\n    }\n  }\n": {return: GetTranslatableResourceByIdQuery, variables: GetTranslatableResourceByIdQueryVariables},
  "#graphql\n  query BulkGetTranslatableResourcesByIds($resourceIds: [ID!]!, $first: Int, $after: String) {\n    translatableResourcesByIds(resourceIds: $resourceIds, first: $first, after: $after) {\n      edges {\n        cursor\n        node {\n          resourceId\n          translatableContent {\n            key\n            value\n            digest\n            locale\n            type\n          }\n        }\n      }\n      pageInfo {\n        hasNextPage\n        hasPreviousPage\n        startCursor\n        endCursor\n      }\n    }\n  }\n": {return: BulkGetTranslatableResourcesByIdsQuery, variables: BulkGetTranslatableResourcesByIdsQueryVariables},
  "#graphql\n  query GetProductDefaultVariant($id: ID!) {\n    product(id: $id) {\n      id\n      title\n      defaultVariant: variants(first: 1) {\n        edges {\n          node {\n            id\n          }\n        }\n      }\n    }\n  }\n": {return: GetProductDefaultVariantQuery, variables: GetProductDefaultVariantQueryVariables},
  "#graphql\n  query GetVariantInfo($id: ID!) {\n    productVariant(id: $id) {\n      id\n      title\n      sku\n      price\n      compareAtPrice\n      product {\n        id\n        title\n        featuredMedia {\n          preview {\n            image {\n              url\n              altText\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetVariantInfoQuery, variables: GetVariantInfoQueryVariables},
  "#graphql\n  query PromoBannerDefinition($type: String!) {\n    metaobjectDefinitionByType(type: $type) {\n      id\n      name\n      type\n      fieldDefinitions {\n        key\n        name\n        description\n        required\n        type {\n          name\n        }\n        validations {\n          name\n          value\n        }\n      }\n    }\n  }\n": {return: PromoBannerDefinitionQuery, variables: PromoBannerDefinitionQueryVariables},
  "#graphql\n  query PromoBannerMetaobjects($type: String!, $first: Int!, $after: String) {\n    metaobjects(type: $type, first: $first, after: $after) {\n      edges {\n        node {\n          id\n          handle\n          displayName\n          updatedAt\n          fields {\n            key\n            value\n            type\n          }\n        }\n        cursor\n      }\n      pageInfo {\n        hasNextPage\n        endCursor\n      }\n    }\n  }\n": {return: PromoBannerMetaobjectsQuery, variables: PromoBannerMetaobjectsQueryVariables},
  "#graphql\n  query PromoBannerMetaobject($id: ID!) {\n    metaobject(id: $id) {\n      id\n      handle\n      displayName\n      updatedAt\n      fields {\n        key\n        value\n        type\n      }\n    }\n  }\n": {return: PromoBannerMetaobjectQuery, variables: PromoBannerMetaobjectQueryVariables},
  "#graphql\n  query GetAbandonedCheckouts($first: Int!, $after: String) {\n    abandonedCheckouts(first: $first, after: $after) {\n      pageInfo {\n        hasNextPage\n        hasPreviousPage\n        startCursor\n        endCursor\n      }\n      edges {\n        node {\n          id\n          abandonedCheckoutUrl\n          customer {\n            id\n            defaultEmailAddress {\n              emailAddress\n            }\n            defaultPhoneNumber {\n              phoneNumber\n            }\n          }\n          totalPriceSet {\n            shopMoney {\n              amount\n              currencyCode\n            }\n          }\n          subtotalPriceSet {\n            shopMoney {\n              amount\n              currencyCode\n            }\n          }\n          lineItems(first: 50) {\n            edges {\n              node {\n                id\n                title\n                quantity\n                variant {\n                  id\n                  title\n                  product {\n                    id\n                    title\n                    handle\n                  }\n                }\n              }\n            }\n          }\n          shippingAddress {\n            firstName\n            lastName\n            address1\n            address2\n            city\n            province\n            country\n            zip\n            phone\n          }\n          billingAddress {\n            firstName\n            lastName\n            address1\n            address2\n            city\n            province\n            country\n            zip\n            phone\n          }\n          createdAt\n          updatedAt\n        }\n      }\n    }\n  }\n": {return: GetAbandonedCheckoutsQuery, variables: GetAbandonedCheckoutsQueryVariables},
  "#graphql\n  query BulkGetAbandonedCheckouts {\n    abandonedCheckouts {\n      edges {\n        node {\n          id\n          abandonedCheckoutUrl\n          customer {\n            id\n            defaultEmailAddress {\n              emailAddress\n            }\n            defaultPhoneNumber {\n              phoneNumber\n            }\n          }\n          totalPriceSet {\n            shopMoney {\n              amount\n              currencyCode\n            }\n          }\n          subtotalPriceSet {\n            shopMoney {\n              amount\n              currencyCode\n            }\n          }\n          lineItems {\n            edges {\n              node {\n                id\n                title\n                quantity\n                variant {\n                  id\n                  title\n                  product {\n                    id\n                    title\n                    handle\n                  }\n                }\n              }\n            }\n          }\n          shippingAddress {\n            firstName\n            lastName\n            address1\n            address2\n            city\n            province\n            country\n            zip\n            phone\n          }\n          billingAddress {\n            firstName\n            lastName\n            address1\n            address2\n            city\n            province\n            country\n            zip\n            phone\n          }\n          createdAt\n          updatedAt\n        }\n      }\n    }\n  }\n": {return: BulkGetAbandonedCheckoutsQuery, variables: BulkGetAbandonedCheckoutsQueryVariables},
  "#graphql\n  query GetAbandonedCheckoutById($id: ID!) {\n    abandonedCheckout: node(id: $id) {\n      ... on AbandonedCheckout {\n        id\n        abandonedCheckoutUrl\n        customer {\n          id\n          defaultEmailAddress {\n            emailAddress\n          }\n          defaultPhoneNumber {\n            phoneNumber\n          }\n        }\n        totalPriceSet {\n          shopMoney {\n            amount\n            currencyCode\n          }\n        }\n        subtotalPriceSet {\n          shopMoney {\n            amount\n            currencyCode\n          }\n        }\n        lineItems(first: 50) {\n          edges {\n            node {\n              id\n              title\n              quantity\n              variant {\n                id\n                title\n                product {\n                  id\n                  title\n                  handle\n                }\n              }\n            }\n          }\n        }\n        shippingAddress {\n          firstName\n          lastName\n          address1\n          address2\n          city\n          province\n          country\n          zip\n          phone\n        }\n        billingAddress {\n          firstName\n          lastName\n          address1\n          address2\n          city\n          province\n          country\n          zip\n          phone\n        }\n        createdAt\n        updatedAt\n      }\n    }\n  }\n": {return: GetAbandonedCheckoutByIdQuery, variables: GetAbandonedCheckoutByIdQueryVariables},
  "#graphql\n  query GetAbandonmentById($id: ID!) {\n    abandonment(id: $id) {\n      id\n      abandonedCheckoutPayload {\n        id\n        abandonedCheckoutUrl\n        customer {\n          id\n          defaultEmailAddress {\n            emailAddress\n          }\n          defaultPhoneNumber {\n            phoneNumber\n          }\n        }\n        totalPriceSet {\n          shopMoney {\n            amount\n            currencyCode\n          }\n        }\n        subtotalPriceSet {\n          shopMoney {\n            amount\n            currencyCode\n          }\n        }\n        lineItems(first: 50) {\n          edges {\n            node {\n              id\n              title\n              quantity\n              variant {\n                id\n                title\n                product {\n                  id\n                  title\n                  handle\n                }\n              }\n            }\n          }\n        }\n        shippingAddress {\n          firstName\n          lastName\n          address1\n          address2\n          city\n          province\n          country\n          zip\n          phone\n        }\n        billingAddress {\n          firstName\n          lastName\n          address1\n          address2\n          city\n          province\n          country\n          zip\n          phone\n        }\n        createdAt\n        updatedAt\n      }\n      customer {\n        id\n        defaultEmailAddress {\n          emailAddress\n        }\n        defaultPhoneNumber {\n          phoneNumber\n        }\n      }\n      createdAt\n    }\n  }\n": {return: GetAbandonmentByIdQuery, variables: GetAbandonmentByIdQueryVariables},
  "#graphql\n  query currentBulkOperation($type: BulkOperationType!) {\n    currentBulkOperation(type: $type) {\n      id\n      status\n      errorCode\n      createdAt\n      completedAt\n      objectCount\n      fileSize\n      url\n      partialDataUrl\n      type\n      rootObjectCount\n    }\n  }\n": {return: CurrentBulkOperationQuery, variables: CurrentBulkOperationQueryVariables},
  "#graphql\n  query ExportProducts {\n    products(query: \"publishable_status:online_store_channel\") {\n      edges {\n        node {\n          id\n          title\n          onlineStoreUrl\n          hasOnlyDefaultVariant\n          handle\n          options{\n            id\n            name\n            position\n            values\n          }\n          vendor\n          status\n          onlineStoreUrl\n          __typename\n          variants{\n            edges{\n              node{\n                id\n                title\n                sku\n                barcode\n                image{\n                  id\n                  altText\n                  url\n                }\n                price\n                compareAtPrice\n                inventoryQuantity\n                sellableOnlineQuantity\n                availableForSale\n                inventoryPolicy\n                inventoryItem{\n                  tracked\n                  requiresShipping\n                  unitCost{\n                    amount\n                    currencyCode\n                  }\n                }\n              }\n            }\n          }\n          seo{\n            title\n            description\n          }\n          vendor\n          productCategory{\n            productTaxonomyNode{\n              id\n              name\n              fullName\n              isLeaf\n              isRoot\n            }\n          }\n          description\n          descriptionHtml\n          productType\n          tags\n          metafields(namespace: \"custom\") {\n            edges{\n              node{\n                id\n                namespace\n                key\n                value\n              }\n            }\n          }\n          createdAt\n          updatedAt\n        }\n      }\n    }\n  }\n": {return: ExportProductsQuery, variables: ExportProductsQueryVariables},
  "#graphql\n  query GetOrderForFulfillmentCheck($orderId: ID!) {\n    order(id: $orderId) {\n      id\n      name\n      displayFulfillmentStatus\n      fulfillmentOrders(first: 10) {\n        edges {\n          node {\n            id\n            status\n            lineItems(first: 250) {\n              edges {\n                node {\n                  id\n                  totalQuantity\n                  remainingQuantity\n                  productTitle\n                  variantTitle\n                  variant {\n                    id\n                    product {\n                      id\n                      tags\n                    }\n                  }\n                }\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetOrderForFulfillmentCheckQuery, variables: GetOrderForFulfillmentCheckQueryVariables},
  "#graphql\n  query GetOrdersForPackageProtectionFulfillment {\n    orders(first: 250, query: \"fulfillment_status:partial OR fulfillment_status:unfulfilled\") {\n      edges {\n        node {\n          id\n          name\n          createdAt\n          displayFulfillmentStatus\n          lineItems(first: 50) {\n            edges {\n              node {\n                id\n                name\n                quantity\n                unfulfilledQuantity\n                variant {\n                  id\n                  product {\n                    id\n                    title\n                  }\n                }\n              }\n            }\n          }\n          fulfillmentOrders(first: 50) {\n            edges {\n              node {\n                id\n                status\n                requestStatus\n                lineItems(first: 50) {\n                  edges {\n                    node {\n                      id\n                      totalQuantity\n                      remainingQuantity\n                      variant {\n                        id\n                        product {\n                          id\n                          title\n                        }\n                      }\n                    }\n                  }\n                }\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetOrdersForPackageProtectionFulfillmentQuery, variables: GetOrdersForPackageProtectionFulfillmentQueryVariables},
  "#graphql\n  query GetOrderFulfillmentInsights($orderId: ID!) {\n    order(id: $orderId) {\n      id\n      createdAt\n      fulfillments(first: 10) {\n        id\n        name\n        createdAt\n        deliveredAt\n        estimatedDeliveryAt\n        inTransitAt\n        updatedAt\n        status\n        displayStatus\n        service {\n          serviceName\n        }\n        events(first: 250) {\n          edges {\n            node {\n              id\n              createdAt\n              estimatedDeliveryAt\n              happenedAt\n              status\n              message\n            }\n          }\n        }\n        trackingInfo(first: 250) {\n          company\n          number\n          url\n        }\n      }\n    }\n  }\n": {return: GetOrderFulfillmentInsightsQuery, variables: GetOrderFulfillmentInsightsQueryVariables},
  "#graphql\n  query DeliveryCustomizationsSpecializedFunctions($first: Int!, $query: String) {\n    deliveryCustomizations(first: $first, query: $query) {\n      edges{\n        node{\n          id\n          enabled\n          title\n          functionId\n          metafield(namespace: \"tmr_app\", key: \"additional_information\"){\n            id\n            namespace\n            key\n            type\n            value\n          }\n          errorHistory{\n            errorsFirstOccurredAt\n            firstOccurredAt\n            hasBeenSharedSinceLastError\n            hasSharedRecentErrors\n          }\n        }\n      }\n    }\n  }\n": {return: DeliveryCustomizationsSpecializedFunctionsQuery, variables: DeliveryCustomizationsSpecializedFunctionsQueryVariables},
  "#graphql\n  query BulkGetAllInventoryItems {\n    products {\n      edges {\n        node {\n          id\n          title\n          handle\n          status\n          variants {\n            edges {\n              node {\n                id\n                title\n                inventoryItem {\n                  id\n                  tracked\n                  inventoryLevels {\n                    edges {\n                      node {\n                        id\n                        canDeactivate\n                        location {\n                          id\n                          name\n                        }\n                        quantities(names: [\"available\", \"on_hand\"]) {\n                          name\n                          quantity\n                        }\n                      }\n                    }\n                  }\n                }\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: BulkGetAllInventoryItemsQuery, variables: BulkGetAllInventoryItemsQueryVariables},
  "#graphql\n  query GetAllLocations {\n    locations(first: 250) {\n      edges {\n        node {\n          id\n          name\n          address {\n            formatted\n          }\n          fulfillmentService {\n            id\n            serviceName\n          }\n        }\n      }\n    }\n  }\n": {return: GetAllLocationsQuery, variables: GetAllLocationsQueryVariables},
  "#graphql\n  query GetInventoryLevels($inventoryItemIds: [ID!]!) {\n    nodes(ids: $inventoryItemIds) {\n      ... on InventoryItem {\n        id\n        tracked\n        inventoryLevels(first: 250) {\n          edges {\n            node {\n              id\n              canDeactivate\n              location {\n                id\n                name\n              }\n              quantities(names: [\"available\", \"on_hand\"]) {\n                name\n                quantity\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetInventoryLevelsQuery, variables: GetInventoryLevelsQueryVariables},
  "#graphql\n  query GetProductVariantsWithInventory($productIds: [ID!]!) {\n    nodes(ids: $productIds) {\n      ... on Product {\n        id\n        title\n        handle\n        variants(first: 100) {\n          edges {\n            node {\n              id\n              title\n              sku\n              inventoryItem {\n                id\n                tracked\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetProductVariantsWithInventoryQuery, variables: GetProductVariantsWithInventoryQueryVariables},
  "#graphql\n  query GetMetaobjectDefinitions($first: Int!) {\n    metaobjectDefinitions(first: $first) {\n      edges {\n        node {\n          id\n          type\n          name\n          description\n          access {\n            admin\n            storefront\n          }\n          capabilities {\n            publishable {\n              enabled\n            }\n            translatable {\n              enabled\n            }\n          }\n          fieldDefinitions {\n            key\n            name\n            description\n            required\n            type {\n              name\n              category\n            }\n            validations {\n              name\n              type\n              value\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetMetaobjectDefinitionsQuery, variables: GetMetaobjectDefinitionsQueryVariables},
  "#graphql\n  query GetMetaobjectDefinitionByType($type: String!) {\n    metaobjectDefinitionByType(type: $type) {\n      id\n      type\n      name\n      description\n      access {\n        admin\n        storefront\n      }\n      capabilities {\n        publishable {\n          enabled\n        }\n        translatable {\n          enabled\n        }\n      }\n      fieldDefinitions {\n        key\n        name\n        description\n        required\n        type {\n          name\n          category\n        }\n        validations {\n          name\n          type\n          value\n        }\n      }\n    }\n  }\n": {return: GetMetaobjectDefinitionByTypeQuery, variables: GetMetaobjectDefinitionByTypeQueryVariables},
  "#graphql\n  query GetMetaobjectsByType($type: String!, $first: Int!) {\n    metaobjects(type: $type, first: $first) {\n      edges {\n        node {\n          id\n          handle\n          type\n          displayName\n          fields {\n            key\n            value\n            type\n          }\n          definition {\n            id\n            type\n            name\n            description\n          }\n        }\n      }\n    }\n  }\n": {return: GetMetaobjectsByTypeQuery, variables: GetMetaobjectsByTypeQueryVariables},
  "#graphql\n  query GetMetafieldDefinitionsByOwner($ownerType: MetafieldOwnerType!, $first: Int!) {\n    metafieldDefinitions(ownerType: $ownerType, first: $first) {\n      edges {\n        node {\n          id\n          namespace\n          key\n          name\n          description\n          type {\n            name\n          }\n          ownerType\n        }\n      }\n    }\n  }\n": {return: GetMetafieldDefinitionsByOwnerQuery, variables: GetMetafieldDefinitionsByOwnerQueryVariables},
  "#graphql\n  query GetMetafieldDefinitionByKey($namespace: String!, $key: String!, $ownerType: MetafieldOwnerType!) {\n    metafieldDefinitions(first: 1, namespace: $namespace, key: $key, ownerType: $ownerType) {\n      edges {\n        node {\n          id\n          namespace\n          key\n          name\n          description\n          type {\n            name\n            category\n          }\n          ownerType\n          validations {\n            name\n            type\n            value\n          }\n        }\n      }\n    }\n  }\n": {return: GetMetafieldDefinitionByKeyQuery, variables: GetMetafieldDefinitionByKeyQueryVariables},
  "#graphql\n  query GetMetaobjectTypesByIds($ids: [ID!]!) {\n    nodes(ids: $ids) {\n      ... on Metaobject {\n        id\n        type\n        handle\n        displayName\n      }\n    }\n  }\n": {return: GetMetaobjectTypesByIdsQuery, variables: GetMetaobjectTypesByIdsQueryVariables},
  "#graphql\n  query GetAllProductsForMatching {\n    products {\n      edges {\n        node {\n          id\n          handle\n          title\n          variants {\n            edges {\n              node {\n                id\n                sku\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetAllProductsForMatchingQuery, variables: GetAllProductsForMatchingQueryVariables},
  "#graphql\n  query GetPackageProtectionOrders($first: Int!, $after: String) {\n    orders(first: $first, after: $after, sortKey: PROCESSED_AT, reverse: true) {\n      pageInfo {\n        hasNextPage\n        hasPreviousPage\n        startCursor\n        endCursor\n      }\n      edges {\n        node {\n          id\n          name\n          createdAt\n          processedAt\n          displayFinancialStatus\n          totalPriceSet {\n            shopMoney {\n              amount\n              currencyCode\n            }\n          }\n          lineItems(first: 250) {\n            edges {\n              node {\n                id\n                name\n                quantity\n                currentQuantity\n                originalTotalSet {\n                  shopMoney {\n                    amount\n                    currencyCode\n                  }\n                }\n                discountedTotalSet {\n                  shopMoney {\n                    amount\n                    currencyCode\n                  }\n                }\n                product {\n                  id\n                }\n                variant {\n                  id\n                  title\n                }\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: GetPackageProtectionOrdersQuery, variables: GetPackageProtectionOrdersQueryVariables},
  "#graphql\n  query SPPaymentsPaymentCustomizations($first: Int!, $query: String) {\n    paymentCustomizations(first: $first, query: $query) {\n      edges{\n        node{\n          id\n          enabled\n          title\n          functionId\n          configMetafield: metafield(namespace: \"tmr_app\", key: \"function-configuration\"){\n            id\n            namespace\n            key\n            type\n            value\n            jsonValue\n          }\n          errorHistory{\n            errorsFirstOccurredAt\n            firstOccurredAt\n            hasBeenSharedSinceLastError\n            hasSharedRecentErrors\n          }\n        }\n      }\n    }\n  }\n": {return: SPPaymentsPaymentCustomizationsQuery, variables: SPPaymentsPaymentCustomizationsQueryVariables},
  "#graphql\n  query BulkGetAllProducts {\n    products {\n      edges {\n        node {\n          id\n          handle\n          title\n          status\n        }\n      }\n    }\n  }\n": {return: BulkGetAllProductsQuery, variables: BulkGetAllProductsQueryVariables},
  "#graphql\n  query BulkGetProductsInPublication($publicationId: ID!) {\n    publication(id: $publicationId) {\n      products {\n        edges {\n          node {\n            id\n            handle\n            title\n            status\n          }\n        }\n      }\n    }\n  }\n": {return: BulkGetProductsInPublicationQuery, variables: BulkGetProductsInPublicationQueryVariables},
  "#graphql\n  query BulkGetAllCollections {\n    collections {\n      edges {\n        node {\n          id\n          handle\n          title\n        }\n      }\n    }\n  }\n": {return: BulkGetAllCollectionsQuery, variables: BulkGetAllCollectionsQueryVariables},
  "#graphql\n  query BulkGetCollectionsInPublication {\n    publication(id: \"PUBLICATION_ID_PLACEHOLDER\") {\n      collections {\n        edges {\n          node {\n            id\n            handle\n            title\n          }\n        }\n      }\n    }\n  }\n": {return: BulkGetCollectionsInPublicationQuery, variables: BulkGetCollectionsInPublicationQueryVariables},
  "#graphql\n  query ProductSpecializedWebhooks($id: ID!, $firstResourcePublications: Int!) {\n    product(id: $id){\n      id\n      title\n      resourcePublicationsV2(catalogType: MARKET, first: $firstResourcePublications){\n        edges{\n          node{\n            isPublished\n            publication{\n              id\n              catalog{\n                id\n                title\n              }\n            }\n          }\n        }\n      }\n    }\n  }\n": {return: ProductSpecializedWebhooksQuery, variables: ProductSpecializedWebhooksQueryVariables},
}

interface GeneratedMutationTypes {
  "#graphql\n  mutation CreateCarrierService($input: DeliveryCarrierServiceCreateInput!) {\n    carrierServiceCreate(input: $input) {\n      carrierService {\n        id\n        name\n        active\n        callbackUrl\n        formattedName\n        supportsServiceDiscovery\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreateCarrierServiceMutation, variables: CreateCarrierServiceMutationVariables},
  "#graphql\n  mutation UpdateCarrierService($input: DeliveryCarrierServiceUpdateInput!) {\n    carrierServiceUpdate(input: $input) {\n      carrierService {\n        id\n        name\n        active\n        callbackUrl\n        formattedName\n        supportsServiceDiscovery\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateCarrierServiceMutation, variables: UpdateCarrierServiceMutationVariables},
  "#graphql\n  mutation DeleteCarrierService($id: ID!) {\n    carrierServiceDelete(id: $id) {\n      deletedId\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeleteCarrierServiceMutation, variables: DeleteCarrierServiceMutationVariables},
  "#graphql\n  mutation CreateStagedUploads($input: [StagedUploadInput!]!) {\n    stagedUploadsCreate(input: $input) {\n      stagedTargets {\n        url\n        resourceUrl\n        parameters {\n          name\n          value\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreateStagedUploadsMutation, variables: CreateStagedUploadsMutationVariables},
  "#graphql\n  mutation CreateFiles($files: [FileCreateInput!]!) {\n    fileCreate(files: $files) {\n      files {\n        id\n        fileStatus\n        alt\n        createdAt\n        preview {\n          image {\n            url\n            width\n            height\n            altText\n          }\n        }\n        ... on GenericFile {\n          __typename\n        }\n        ... on MediaImage {\n          __typename\n        }\n        ... on Video {\n          __typename\n          sources {\n            url\n            format\n            mimeType\n            fileSize\n            width\n            height\n          }\n        }\n        ... on Model3d {\n          __typename\n          sources {\n            url\n            format\n            mimeType\n            filesize\n          }\n        }\n        fileErrors {\n          code\n          message\n          details\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreateFilesMutation, variables: CreateFilesMutationVariables},
  "#graphql\n  mutation UpdateCustomer($input: CustomerInput!, $metafieldsCount: Int!) {\n    customerUpdate(input: $input) {\n      customer {\n        id\n        firstName\n        lastName\n        displayName\n        defaultAddress {\n          id\n          address1\n          address2\n          city\n          province\n          country\n          zip\n        }\n        defaultPhoneNumber {\n          phoneNumber\n          marketingState\n        }\n        defaultEmailAddress {\n          emailAddress\n          marketingState\n        }\n        amountSpent {\n          amount\n          currencyCode\n        }\n        numberOfOrders\n        createdAt\n        updatedAt\n        tags\n        metafields(first: $metafieldsCount, namespace: \"tmr_app\") {\n          edges {\n            node {\n              id\n              key\n              value\n              definition {\n                id\n              }\n            }\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateCustomerMutation, variables: UpdateCustomerMutationVariables},
  "#graphql\n  mutation CreateDeliveryCustomization($deliveryCustomization: DeliveryCustomizationInput!) {\n    deliveryCustomizationCreate(deliveryCustomization: $deliveryCustomization) {\n      deliveryCustomization {\n        id\n        title\n        enabled\n        functionId\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreateDeliveryCustomizationMutation, variables: CreateDeliveryCustomizationMutationVariables},
  "#graphql\n  mutation UpdateDeliveryCustomization($deliveryCustomization: DeliveryCustomizationInput!, $id: ID!) {\n    deliveryCustomizationUpdate(deliveryCustomization: $deliveryCustomization, id: $id) {\n      deliveryCustomization {\n        id\n        enabled\n        title\n        functionId\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateDeliveryCustomizationMutation, variables: UpdateDeliveryCustomizationMutationVariables},
  "#graphql\n  mutation DeleteDeliveryCustomization($id: ID!) {\n    deliveryCustomizationDelete(id: $id) {\n      deletedId\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeleteDeliveryCustomizationMutation, variables: DeleteDeliveryCustomizationMutationVariables},
  "#graphql\n  mutation UpdateDeliveryProfile($id: ID!, $profile: DeliveryProfileInput!, $firstLocationGroupZones: Int!) {\n    deliveryProfileUpdate(id: $id, profile: $profile) {\n      profile {\n        id\n        name\n        default\n        locationsWithoutRatesCount\n        profileLocationGroups{\n          locationGroup{\n            id\n          }\n          locationGroupZones(first: $firstLocationGroupZones) {\n            edges{\n              node{\n                zone{\n                  id\n                  name\n                }\n              }\n            }\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateDeliveryProfileMutation, variables: UpdateDeliveryProfileMutationVariables},
  "#graphql\n  mutation CreateDiscountCodeApp($codeAppDiscount: DiscountCodeAppInput!) {\n    discountCodeAppCreate(codeAppDiscount: $codeAppDiscount) {\n      codeAppDiscount {\n        discountId\n        title\n        appDiscountType {\n          description\n          functionId\n        }\n        combinesWith {\n          orderDiscounts\n          productDiscounts\n          shippingDiscounts\n        }\n        codes(first: 250) {\n          nodes {\n            code\n          }\n        }\n        status\n        usageLimit\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreateDiscountCodeAppMutation, variables: CreateDiscountCodeAppMutationVariables},
  "#graphql\n  mutation UpdateDiscountCodeApp($id: ID!, $codeAppDiscount: DiscountCodeAppInput!) {\n    discountCodeAppUpdate(codeAppDiscount: $codeAppDiscount, id: $id) {\n      codeAppDiscount {\n        discountId\n        title\n        endsAt\n        status\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateDiscountCodeAppMutation, variables: UpdateDiscountCodeAppMutationVariables},
  "#graphql\n  mutation CreateDiscountCodeBasic($basicCodeDiscount: DiscountCodeBasicInput!) {\n    discountCodeBasicCreate(basicCodeDiscount: $basicCodeDiscount) {\n      codeDiscountNode {\n        id\n        codeDiscount {\n          ... on DiscountCodeBasic {\n            title\n            startsAt\n            endsAt\n            status\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreateDiscountCodeBasicMutation, variables: CreateDiscountCodeBasicMutationVariables},
  "#graphql\n  mutation UpdateDiscountCodeBasic($id: ID!, $basicCodeDiscount: DiscountCodeBasicInput!) {\n    discountCodeBasicUpdate(id: $id, basicCodeDiscount: $basicCodeDiscount) {\n      codeDiscountNode {\n        id\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateDiscountCodeBasicMutation, variables: UpdateDiscountCodeBasicMutationVariables},
  "#graphql\n  mutation ActivateDiscountCode($id: ID!) {\n    discountCodeActivate(id: $id) {\n      codeDiscountNode {\n        codeDiscount {\n          ... on DiscountCodeApp {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountCodeBasic {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountCodeBxgy {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountCodeFreeShipping {\n            title\n            status\n            startsAt\n            endsAt\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: ActivateDiscountCodeMutation, variables: ActivateDiscountCodeMutationVariables},
  "#graphql\n  mutation DeactivateDiscountCode($id: ID!) {\n    discountCodeDeactivate(id: $id) {\n      codeDiscountNode {\n        codeDiscount {\n          ... on DiscountCodeApp {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountCodeBasic {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountCodeBxgy {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountCodeFreeShipping {\n            title\n            status\n            startsAt\n            endsAt\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeactivateDiscountCodeMutation, variables: DeactivateDiscountCodeMutationVariables},
  "#graphql\n  mutation DeleteDiscountCode($id: ID!) {\n    discountCodeDelete(id: $id) {\n      deletedCodeDiscountId\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeleteDiscountCodeMutation, variables: DeleteDiscountCodeMutationVariables},
  "#graphql\n  mutation CreateAutomaticAppDiscount($discount: DiscountAutomaticAppInput!) {\n    discountAutomaticAppCreate(automaticAppDiscount: $discount) {\n      automaticAppDiscount {\n        discountId\n        title\n        startsAt\n        endsAt\n        status\n        appDiscountType {\n          appKey\n          functionId\n        }\n        combinesWith {\n          orderDiscounts\n          productDiscounts\n          shippingDiscounts\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreateAutomaticAppDiscountMutation, variables: CreateAutomaticAppDiscountMutationVariables},
  "#graphql\n  mutation UpdateAutomaticAppDiscount($id: ID!, $discount: DiscountAutomaticAppInput!) {\n    discountAutomaticAppUpdate(id: $id, automaticAppDiscount: $discount) {\n      automaticAppDiscount {\n        title\n        status\n        appDiscountType {\n          appKey\n          functionId\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateAutomaticAppDiscountMutation, variables: UpdateAutomaticAppDiscountMutationVariables},
  "#graphql\n  mutation CreateAutomaticBasicDiscount($automaticBasicDiscount: DiscountAutomaticBasicInput!) {\n    discountAutomaticBasicCreate(automaticBasicDiscount: $automaticBasicDiscount) {\n      automaticDiscountNode {\n        id\n        automaticDiscount {\n          ... on DiscountAutomaticBasic {\n            title\n            startsAt\n            combinesWith {\n              productDiscounts\n              shippingDiscounts\n              orderDiscounts\n            }\n            minimumRequirement {\n              ... on DiscountMinimumSubtotal {\n                greaterThanOrEqualToSubtotal {\n                  amount\n                  currencyCode\n                }\n              }\n            }\n            customerGets {\n              value {\n                ... on DiscountAmount {\n                  amount {\n                    amount\n                    currencyCode\n                  }\n                }\n              }\n              items {\n                ... on AllDiscountItems {\n                  allItems\n                }\n              }\n            }\n          }\n        }\n      }\n      userErrors {\n        field\n        code\n        message\n      }\n    }\n  }\n": {return: CreateAutomaticBasicDiscountMutation, variables: CreateAutomaticBasicDiscountMutationVariables},
  "#graphql\n  mutation UpdateAutomaticBasicDiscount($automaticBasicDiscount: DiscountAutomaticBasicInput!, $id: ID!) {\n    discountAutomaticBasicUpdate(automaticBasicDiscount: $automaticBasicDiscount, id: $id) {\n      automaticDiscountNode {\n        id\n        automaticDiscount {\n          ... on DiscountAutomaticBasic {\n            title\n            startsAt\n            endsAt\n            status\n            combinesWith {\n              productDiscounts\n              shippingDiscounts\n              orderDiscounts\n            }\n            minimumRequirement {\n              ... on DiscountMinimumSubtotal {\n                greaterThanOrEqualToSubtotal {\n                  amount\n                  currencyCode\n                }\n              }\n            }\n            customerGets {\n              value {\n                ... on DiscountAmount {\n                  amount {\n                    amount\n                    currencyCode\n                  }\n                }\n              }\n              items {\n                ... on AllDiscountItems {\n                  allItems\n                }\n              }\n            }\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateAutomaticBasicDiscountMutation, variables: UpdateAutomaticBasicDiscountMutationVariables},
  "#graphql\n  mutation CreateAutomaticBxgyDiscount($automaticBxgyDiscount: DiscountAutomaticBxgyInput!) {\n    discountAutomaticBxgyCreate(automaticBxgyDiscount: $automaticBxgyDiscount) {\n      automaticDiscountNode {\n        id\n        automaticDiscount {\n          ... on DiscountAutomaticApp {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticBasic {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticBxgy {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticFreeShipping {\n            title\n            status\n            startsAt\n            endsAt\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreateAutomaticBxgyDiscountMutation, variables: CreateAutomaticBxgyDiscountMutationVariables},
  "#graphql\n  mutation UpdateAutomaticBxgyDiscount($id: ID!, $automaticBxgyDiscount: DiscountAutomaticBxgyInput!) {\n    discountAutomaticBxgyUpdate(id: $id, automaticBxgyDiscount: $automaticBxgyDiscount) {\n      automaticDiscountNode {\n        id\n        automaticDiscount {\n          ... on DiscountAutomaticApp {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticBasic {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticBxgy {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticFreeShipping {\n            title\n            status\n            startsAt\n            endsAt\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateAutomaticBxgyDiscountMutation, variables: UpdateAutomaticBxgyDiscountMutationVariables},
  "#graphql\n  mutation DeleteAutomaticDiscount($id: ID!) {\n    discountAutomaticDelete(id: $id) {\n      deletedAutomaticDiscountId\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeleteAutomaticDiscountMutation, variables: DeleteAutomaticDiscountMutationVariables},
  "#graphql\n  mutation ActivateAutomaticDiscount($id: ID!) {\n    discountAutomaticActivate(id: $id) {\n      automaticDiscountNode {\n        automaticDiscount {\n          ... on DiscountAutomaticApp {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticBasic {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticBxgy {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticFreeShipping {\n            title\n            status\n            startsAt\n            endsAt\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: ActivateAutomaticDiscountMutation, variables: ActivateAutomaticDiscountMutationVariables},
  "#graphql\n  mutation DeactivateAutomaticDiscount($id: ID!) {\n    discountAutomaticDeactivate(id: $id) {\n      automaticDiscountNode {\n        automaticDiscount {\n          ... on DiscountAutomaticApp {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticBasic {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticBxgy {\n            title\n            status\n            startsAt\n            endsAt\n          }\n          ... on DiscountAutomaticFreeShipping {\n            title\n            status\n            startsAt\n            endsAt\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeactivateAutomaticDiscountMutation, variables: DeactivateAutomaticDiscountMutationVariables},
  "#graphql\n  mutation FlowTriggerReceive($handle: String!, $payload: JSON!) {\n    flowTriggerReceive(handle: $handle, payload: $payload) {\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: FlowTriggerReceiveMutation, variables: FlowTriggerReceiveMutationVariables},
  "#graphql\n  mutation CreateCartTransform($functionId: String!, $blockOnFailure: Boolean, $metafields: [MetafieldInput!]) {\n    cartTransformCreate(functionId: $functionId, blockOnFailure: $blockOnFailure, metafields: $metafields) {\n      cartTransform {\n        id\n        functionId\n        blockOnFailure\n        metafield(namespace: \"tmr_app\", key: \"function-configuration\") {\n          id\n          value\n        }\n      }\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: CreateCartTransformMutation, variables: CreateCartTransformMutationVariables},
  "#graphql\n  mutation DeleteCartTransform($id: ID!) {\n    cartTransformDelete(id: $id) {\n      deletedId\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: DeleteCartTransformMutation, variables: DeleteCartTransformMutationVariables},
  "#graphql\n  mutation SetMetafields($metafields: [MetafieldsSetInput!]!) {\n    metafieldsSet(metafields: $metafields) {\n      metafields {\n        id\n        namespace\n        key\n        type\n        value\n        jsonValue\n        owner {\n          ... on CartTransform {\n            id\n            functionId\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: SetMetafieldsMutation, variables: SetMetafieldsMutationVariables},
  "#graphql\n  mutation CreateMenu($title: String!, $handle: String!, $items: [MenuItemCreateInput!]!) {\n    menuCreate(title: $title, handle: $handle, items: $items) {\n      menu{\n        id\n      }\n      userErrors {\n        code\n        message\n        field\n      }\n    }\n  }\n": {return: CreateMenuMutation, variables: CreateMenuMutationVariables},
  "#graphql\n  mutation CreatePaymentCustomization($paymentCustomization: PaymentCustomizationInput!) {\n    paymentCustomizationCreate(paymentCustomization: $paymentCustomization) {\n      paymentCustomization {\n        id\n        title\n        enabled\n        functionId\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreatePaymentCustomizationMutation, variables: CreatePaymentCustomizationMutationVariables},
  "#graphql\n  mutation UpdatePaymentCustomization($paymentCustomization: PaymentCustomizationInput!, $id: ID!) {\n    paymentCustomizationUpdate(paymentCustomization: $paymentCustomization, id: $id) {\n      paymentCustomization {\n        id\n        enabled\n        title\n        functionId\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdatePaymentCustomizationMutation, variables: UpdatePaymentCustomizationMutationVariables},
  "#graphql\n  mutation DeletePaymentCustomization($id: ID!) {\n    paymentCustomizationDelete(id: $id) {\n      deletedId\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeletePaymentCustomizationMutation, variables: DeletePaymentCustomizationMutationVariables},
  "#graphql\n  mutation BulkUpdateVariantPrices($productId: ID!, $mutations: [ProductVariantsBulkInput!]!) {\n    productVariantsBulkUpdate(\n      productId: $productId\n      variants: $mutations\n    ) {\n      productVariants {\n        id\n        price\n        compareAtPrice\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: BulkUpdateVariantPricesMutation, variables: BulkUpdateVariantPricesMutationVariables},
  "#graphql\n  mutation RollbackVariantPrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {\n    productVariantsBulkUpdate(productId: $productId, variants: $variants) {\n      productVariants {\n        id\n        price\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: RollbackVariantPriceMutation, variables: RollbackVariantPriceMutationVariables},
  "#graphql\n  mutation UpdateInventoryItemCost($id: ID!, $input: InventoryItemInput!) {\n    inventoryItemUpdate(id: $id, input: $input) {\n      inventoryItem {\n        id\n        unitCost {\n          amount\n          currencyCode\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateInventoryItemCostMutation, variables: UpdateInventoryItemCostMutationVariables},
  "#graphql\n  mutation UpsertPriceHistoryMetafield($metafields: [MetafieldsSetInput!]!) {\n    metafieldsSet(metafields: $metafields) {\n      metafields {\n        id\n        key\n        value\n        type\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpsertPriceHistoryMetafieldMutation, variables: UpsertPriceHistoryMetafieldMutationVariables},
  "#graphql\n  mutation BulkUpdateVariants($stagedUploadPath: String!) {\n    bulkOperationRunMutation(\n      mutation: \"mutation productVariantUpdate($input: ProductVariantInput!) { productVariantUpdate(input: $input) { productVariant { id price compareAtPrice } userErrors { field message } } }\",\n      stagedUploadPath: $stagedUploadPath\n    ) {\n      bulkOperation {\n        id\n        status\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: BulkUpdateVariantsMutation, variables: BulkUpdateVariantsMutationVariables},
  "#graphql\n  mutation ProductSet($input: ProductSetInput!) {\n    productSet(input: $input) {\n      product {\n        id\n        title\n        handle\n        description\n        vendor\n        productType\n        status\n        tags\n        options {\n          id\n          name\n          values\n        }\n        variants(first: 100) {\n          edges {\n            node {\n              id\n              title\n              price\n              compareAtPrice\n              sku\n              selectedOptions {\n                name\n                value\n              }\n            }\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: ProductSetMutation, variables: ProductSetMutationVariables},
  "#graphql\n  mutation ProductPublish($id: ID!, $input: [PublicationInput!]!) {\n    publishablePublish(id: $id, input: $input) {\n      publishable {\n        publishedOnCurrentPublication\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: ProductPublishMutation, variables: ProductPublishMutationVariables},
  "#graphql\n  mutation DeleteProduct($input: ProductDeleteInput!) {\n    productDelete(input: $input) {\n      deletedProductId\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeleteProductMutation, variables: DeleteProductMutationVariables},
  "#graphql\n  mutation UpdatePublication($id: ID!, $input: PublicationUpdateInput!) {\n    publicationUpdate(id: $id, input: $input) {\n      publication {\n        id\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdatePublicationMutation, variables: UpdatePublicationMutationVariables},
  "#graphql\n  mutation RegisterTranslations(\n    $resourceId: ID!\n    $translations: [TranslationInput!]!\n  ) {\n    translationsRegister(\n      resourceId: $resourceId\n      translations: $translations\n    ) {\n      userErrors {\n        field\n        message\n      }\n      translations {\n        locale\n        key\n        value\n        outdated\n        updatedAt\n      }\n    }\n  }\n": {return: RegisterTranslationsMutation, variables: RegisterTranslationsMutationVariables},
  "#graphql\n  mutation EnableShopLocale($locale: String!) {\n    shopLocaleEnable(locale: $locale) {\n      userErrors {\n        field\n        message\n      }\n      shopLocale {\n        locale\n        name\n        primary\n        published\n      }\n    }\n  }\n": {return: EnableShopLocaleMutation, variables: EnableShopLocaleMutationVariables},
  "#graphql\n  mutation UpdateShopLocale($locale: String!, $shopLocale: ShopLocaleInput!) {\n    shopLocaleUpdate(locale: $locale, shopLocale: $shopLocale) {\n      userErrors {\n        field\n        message\n      }\n      shopLocale {\n        locale\n        name\n        primary\n        published\n      }\n    }\n  }\n": {return: UpdateShopLocaleMutation, variables: UpdateShopLocaleMutationVariables},
  "#graphql\n  mutation UpdateVariantPrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {\n    productVariantsBulkUpdate(productId: $productId, variants: $variants) {\n      productVariants {\n        id\n        price\n        compareAtPrice\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: UpdateVariantPriceMutation, variables: UpdateVariantPriceMutationVariables},
  "#graphql\n  mutation PromoBannerMetaobjectCreate($metaobject: MetaobjectCreateInput!) {\n    metaobjectCreate(metaobject: $metaobject) {\n      metaobject {\n        id\n        handle\n        displayName\n        fields {\n          key\n          value\n        }\n      }\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: PromoBannerMetaobjectCreateMutation, variables: PromoBannerMetaobjectCreateMutationVariables},
  "#graphql\n  mutation PromoBannerDefinitionCreate($definition: MetaobjectDefinitionCreateInput!) {\n    metaobjectDefinitionCreate(definition: $definition) {\n      metaobjectDefinition {\n        id\n        name\n        type\n        fieldDefinitions {\n          key\n          name\n          type {\n            name\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: PromoBannerDefinitionCreateMutation, variables: PromoBannerDefinitionCreateMutationVariables},
  "#graphql\n  mutation PromoBannerDefinitionDelete($id: ID!) {\n    metaobjectDefinitionDelete(id: $id) {\n      deletedId\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: PromoBannerDefinitionDeleteMutation, variables: PromoBannerDefinitionDeleteMutationVariables},
  "#graphql\n  mutation PromoBannerMetaobjectUpdate($id: ID!, $metaobject: MetaobjectUpdateInput!) {\n    metaobjectUpdate(id: $id, metaobject: $metaobject) {\n      metaobject {\n        id\n        handle\n        displayName\n        fields {\n          key\n          value\n        }\n      }\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: PromoBannerMetaobjectUpdateMutation, variables: PromoBannerMetaobjectUpdateMutationVariables},
  "#graphql\n  mutation PromoBannerMetaobjectDelete($id: ID!) {\n    metaobjectDelete(id: $id) {\n      deletedId\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: PromoBannerMetaobjectDeleteMutation, variables: PromoBannerMetaobjectDeleteMutationVariables},
  "#graphql\n  mutation bulkMutationPublish($id: ID!, $input: [PublicationInput!]!) {\n    publishablePublish(id: $id, input: $input) {\n      publishable {\n        ... on Product {\n          id\n          title\n        }\n        ... on Collection {\n          id\n          title\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: BulkMutationPublishMutation, variables: BulkMutationPublishMutationVariables},
  "#graphql\n  mutation bulkMutationUnpublish($id: ID!, $input: [PublicationInput!]!) {\n    publishableUnpublish(id: $id, input: $input) {\n      publishable {\n        ... on Product {\n          id\n          title\n        }\n        ... on Collection {\n          id\n          title\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: BulkMutationUnpublishMutation, variables: BulkMutationUnpublishMutationVariables},
  "#graphql\n  mutation bulkOperationRunQuery($query: String!) {\n    bulkOperationRunQuery(\n      query: $query\n    ) {\n      bulkOperation {\n        id\n        status\n        type\n        url\n        partialDataUrl\n        fileSize\n        objectCount\n        rootObjectCount\n        errorCode\n        createdAt\n        completedAt\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: BulkOperationRunQueryMutation, variables: BulkOperationRunQueryMutationVariables},
  "#graphql\n  mutation bulkOperationRunMutation($mutation: String!, $stagedUploadPath: String!, $clientIdentifier: String) {\n    bulkOperationRunMutation(\n      mutation: $mutation,\n      stagedUploadPath: $stagedUploadPath,\n      clientIdentifier: $clientIdentifier\n    ) {\n      bulkOperation {\n        id\n        status\n        type\n        url\n        partialDataUrl\n        fileSize\n        objectCount\n        rootObjectCount\n        errorCode\n        createdAt\n        completedAt\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: BulkOperationRunMutationMutation, variables: BulkOperationRunMutationMutationVariables},
  "#graphql\n  mutation bulkOperationCancel($id: ID!) {\n    bulkOperationCancel(id: $id) {\n      bulkOperation {\n        id\n        status\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: BulkOperationCancelMutation, variables: BulkOperationCancelMutationVariables},
  "#graphql\n  mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {\n    stagedUploadsCreate(input: $input) {\n      stagedTargets {\n        url\n        resourceUrl\n        parameters {\n          name\n          value\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: StagedUploadsCreateMutation, variables: StagedUploadsCreateMutationVariables},
  "#graphql\n  mutation CreateFulfillment($fulfillment: FulfillmentInput!) {\n    fulfillmentCreate(fulfillment: $fulfillment) {\n      fulfillment {\n        id\n        status\n        trackingInfo {\n          company\n          number\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: CreateFulfillmentMutation, variables: CreateFulfillmentMutationVariables},
  "#graphql\n  mutation DeliveryCustomizationUpdateSpecializedFunctions($deliveryCustomization: DeliveryCustomizationInput!, $id: ID!) {\n    deliveryCustomizationUpdate(deliveryCustomization: $deliveryCustomization, id: $id) {\n      deliveryCustomization {\n        id\n        enabled\n        title\n        functionId\n        metafield(namespace: \"tmr_app\", key: \"additional_information\"){\n          id\n          namespace\n          key\n          type\n          value\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeliveryCustomizationUpdateSpecializedFunctionsMutation, variables: DeliveryCustomizationUpdateSpecializedFunctionsMutationVariables},
  "#graphql\n  mutation InventoryActivate($inventoryItemId: ID!, $locationId: ID!, $available: Int, $onHand: Int) {\n    inventoryActivate(inventoryItemId: $inventoryItemId, locationId: $locationId, available: $available, onHand: $onHand) {\n      inventoryLevel {\n        id\n        location {\n          id\n          name\n        }\n        quantities(names: [\"available\", \"on_hand\"]) {\n          name\n          quantity\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: InventoryActivateMutation, variables: InventoryActivateMutationVariables},
  "#graphql\n  mutation InventoryDeactivate($inventoryLevelId: ID!) {\n    inventoryDeactivate(inventoryLevelId: $inventoryLevelId) {\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: InventoryDeactivateMutation, variables: InventoryDeactivateMutationVariables},
  "#graphql\n  mutation InventoryBulkToggleActivation($inventoryItemId: ID!, $inventoryItemUpdates: [InventoryBulkToggleActivationInput!]!) {\n    inventoryBulkToggleActivation(inventoryItemId: $inventoryItemId, inventoryItemUpdates: $inventoryItemUpdates) {\n      inventoryItem {\n        id\n        tracked\n      }\n      inventoryLevels {\n        id\n        location {\n          id\n          name\n        }\n        quantities(names: [\"available\", \"on_hand\"]) {\n          name\n          quantity\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: InventoryBulkToggleActivationMutation, variables: InventoryBulkToggleActivationMutationVariables},
  "#graphql\n  mutation CreateMetaobjectDefinition($definition: MetaobjectDefinitionCreateInput!) {\n    metaobjectDefinitionCreate(definition: $definition) {\n      metaobjectDefinition {\n        id\n        type\n        name\n        description\n        access {\n          admin\n          storefront\n        }\n        capabilities {\n          publishable {\n            enabled\n          }\n          translatable {\n            enabled\n          }\n        }\n        fieldDefinitions {\n          key\n          name\n          description\n          required\n          type {\n            name\n            category\n          }\n          validations {\n            name\n            type\n            value\n          }\n        }\n      }\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: CreateMetaobjectDefinitionMutation, variables: CreateMetaobjectDefinitionMutationVariables},
  "#graphql\n  mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {\n    metafieldDefinitionCreate(definition: $definition) {\n      createdDefinition {\n        id\n        name\n        key\n        namespace\n        description\n        ownerType\n        type {\n          name\n          category\n        }\n        validations {\n          name\n          type\n          value\n        }\n        access {\n          admin\n          storefront\n        }\n      }\n      userErrors {\n        field\n        message\n        code\n        elementIndex\n      }\n    }\n  }\n": {return: CreateMetafieldDefinitionMutation, variables: CreateMetafieldDefinitionMutationVariables},
  "#graphql\n  mutation CreateMetaobject($metaobject: MetaobjectCreateInput!) {\n    metaobjectCreate(metaobject: $metaobject) {\n      metaobject {\n        id\n        handle\n        type\n        displayName\n        fields {\n          key\n          value\n          type\n        }\n      }\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: CreateMetaobjectMutation, variables: CreateMetaobjectMutationVariables},
  "#graphql\n  mutation SetShopMetafield($metafields: [MetafieldsSetInput!]!) {\n    metafieldsSet(metafields: $metafields) {\n      metafields {\n        id\n        namespace\n        key\n        type\n        value\n        jsonValue\n      }\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: SetShopMetafieldMutation, variables: SetShopMetafieldMutationVariables},
  "#graphql\n  mutation DeleteMetafields($metafields: [MetafieldIdentifierInput!]!) {\n    metafieldsDelete(metafields: $metafields) {\n      deletedMetafields {\n        namespace\n        key\n        ownerId\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: DeleteMetafieldsMutation, variables: DeleteMetafieldsMutationVariables},
  "#graphql\n  mutation DeleteMetaobjectDefinition($id: ID!) {\n    metaobjectDefinitionDelete(id: $id) {\n      deletedId\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: DeleteMetaobjectDefinitionMutation, variables: DeleteMetaobjectDefinitionMutationVariables},
  "#graphql\n  mutation DeleteMetafieldDefinition($id: ID!, $deleteAllAssociatedMetafields: Boolean!) {\n    metafieldDefinitionDelete(id: $id, deleteAllAssociatedMetafields: $deleteAllAssociatedMetafields) {\n      deletedDefinitionId\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: DeleteMetafieldDefinitionMutation, variables: DeleteMetafieldDefinitionMutationVariables},
  "#graphql\n  mutation UpdateMetaobject($id: ID!, $metaobject: MetaobjectUpdateInput!) {\n    metaobjectUpdate(id: $id, metaobject: $metaobject) {\n      metaobject {\n        id\n        handle\n        type\n        displayName\n        fields {\n          key\n          value\n          type\n        }\n      }\n      userErrors {\n        field\n        message\n        code\n      }\n    }\n  }\n": {return: UpdateMetaobjectMutation, variables: UpdateMetaobjectMutationVariables},
  "#graphql\n  mutation SPPaymentsPaymentCustomizationUpdate($paymentCustomization: PaymentCustomizationInput!, $id: ID!) {\n    paymentCustomizationUpdate(paymentCustomization: $paymentCustomization, id: $id) {\n      paymentCustomization {\n        id\n        enabled\n        title\n        functionId\n        configMetafield: metafield(namespace: \"tmr_app\", key: \"function-configuration\"){\n          id\n          namespace\n          key\n          type\n          value\n          jsonValue\n        }\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: SPPaymentsPaymentCustomizationUpdateMutation, variables: SPPaymentsPaymentCustomizationUpdateMutationVariables},
  "#graphql\n  mutation PublishablePublish($id: ID!, $input: [PublicationInput!]!) {\n    publishablePublish(id: $id, input: $input) {\n      publishable {\n        publishedOnCurrentPublication\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: PublishablePublishMutation, variables: PublishablePublishMutationVariables},
  "#graphql\n  mutation PublishableUnpublish($id: ID!, $input: [PublicationInput!]!) {\n    publishableUnpublish(id: $id, input: $input) {\n      publishable {\n        publishedOnCurrentPublication\n      }\n      userErrors {\n        field\n        message\n      }\n    }\n  }\n": {return: PublishableUnpublishMutation, variables: PublishableUnpublishMutationVariables},
}
declare module '@shopify/admin-api-client' {
  type InputMaybe<T> = AdminTypes.InputMaybe<T>;
  interface AdminQueries extends GeneratedQueryTypes {}
  interface AdminMutations extends GeneratedMutationTypes {}
}
