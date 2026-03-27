import { CollectionSortOrder } from "../codegen/admin/admin.types";

/**
 * * Collection Create Webhook
 * Occurs whenever a collection is created.
 * @requires products
 * @resource Collection
 */
export interface CollectionCreateWebhook {
  id:                   number;
  handle:               string;
  title:                string;
  updated_at:           Date;
  body_html:            string;
  published_at:         Date;
  sort_order:           CollectionSortOrder;
  template_suffix:      string | null;
  published_scope:      string;
  admin_graphql_api_id: string;
}

/**
 * * Collection Delete Webhook
 * Occurs whenever a collection is deleted.
 * @requires products
 * @resource Collection
 */
export interface CollectionDeleteWebhook {
  id:                   number;
  published_scope:      string;
  admin_graphql_api_id: string;
}

/**
 * * Collection Update Webhook
 * Occurs whenever a collection is updated, including whenever products are added or removed from the collection. Occurs once if multiple products are added or removed from a collection at the same time.
 * @requires products
 * @resource Collection
 */
export interface CollectionUpdateWebhook extends CollectionCreateWebhook {}

/**
 * * Collection Listings Add Webhook
 * Occurs whenever a collection listing is added.
 * @requires product_listings
 * @resource CollectionPublication
 */
export interface CollectionListingsAddWebhook {
  collection_listing: CollectionListingAdd;
}

export interface CollectionListingAdd {
  collection_id:         number;
  updated_at:            Date;
  body_html:             string;
  default_product_image: string;
  handle:                string;
  image:                 string;
  title:                 string;
  sort_order:            CollectionSortOrder;
  published_at:          Date;
}

/**
 * * Collection Listings Remove Webhook
 * Occurs whenever a collection listing is removed.
 * @requires product_listings
 * @resource CollectionPublication
 */
export interface CollectionListingsRemoveWebhook {
  collection_listing: CollectionListingRemove;
}

export interface CollectionListingRemove {
  collection_id: number;
}

/**
 * * Collection Listings Update Webhook
 * Occurs whenever a collection listing is updated.
 * @requires product_listings
 * @resource CollectionPublication
 */
export interface CollectionListingsUpdateWebhook extends CollectionListingsAddWebhook {}

/**
 * * Collection Publications Create Webhook
 * Occurs whenever a collection publication is created.
 * @requires publications
 * @resource CollectionPublication
 */
export interface CollectionPublicationsCreateWebhook {
  // TODO Check if types are correct
  id:             string;
  publication_id: number;
  published_at:   Date;
  published:      boolean;
  created_at:     Date;
  updated_at:     Date;
  collection_id:  number;
}

/**
 * * Collection Publications Delete Webhook
 * Occurs whenever a collection publication is deleted.
 * @requires publications
 * @resource CollectionPublication
 */
export interface CollectionPublicationsDeleteWebhook {
  // TODO Check if types are correct
  id:             string;
}

/**
 * * Collection Publications Update Webhook
 * Occurs whenever a collection publication is updated.
 * @requires publications
 * @resource CollectionPublication
 */
export interface CollectionPublicationsUpdateWebhook extends CollectionPublicationsCreateWebhook {}