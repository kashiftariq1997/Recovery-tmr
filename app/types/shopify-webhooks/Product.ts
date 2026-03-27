/**
 * * Product Create Webhook
 * Occurs whenever a product is created. Product webhooks will return a full variants payload for the first 100 records. For records 101 and higher, the payload won't include the full variant details, but the variant_gids field will still include a admin_graphql_api_id value for these variants. variant_gids are sorted by updated_at, with the gids for recently updated variants appearing first.
 * @requires {@link https://shopify.dev/api/usage/access-scopes#authenticated-access-scopes|products}
 * @resource {@link https://shopify.dev/api/admin-graphql/2024-10/objects/Product|Product}
 */
export interface ProductCreateWebhook {
  admin_graphql_api_id:                  string;
  body_html:                             string;
  created_at:                            string;
  handle:                                string;
  id:                                    number;
  product_type:                          string;
  published_at:                          string;
  template_suffix:                       string | null;
  title:                                 string;
  updated_at:                            string;
  vendor:                                string;
  status:                                string;
  published_scope:                       string;
  tags:                                  string;
  variants:                              Variant[];
  options:                               Option[];
  images:                                Image[];
  image:                                 Image;
  media:                                 Media[];
  variant_gids:                          VariantGid[];
  has_variants_that_requires_components: boolean;
  category:                              Category
}

export interface Category {
  admin_graphql_api_id: string;
  name:                 string;
  full_name:            string;
}

export interface Image {
  id:                   number;
  product_id:           number;
  position:             number;
  created_at:           string;
  updated_at:           string;
  alt:                  string;
  width:                number;
  height:               number;
  src:                  string;
  variant_ids:          any[];
  admin_graphql_api_id: string;
}

export interface Media {
  id:                   number;
  product_id:           number;
  position:             number;
  created_at:           Date;
  updated_at:           string;
  alt:                  string;
  status:               string;
  media_content_type:   string;
  preview_image:        PreviewImage;
  variant_ids:          any[];
  admin_graphql_api_id: string;
}

export interface PreviewImage {
  width:  number;
  height: number;
  src:    string;
  status: string;
}

export interface Option {
  name:       string;
  id:         number;
  product_id: number;
  position:   number;
  values:     string[];
}

export interface VariantGid {
  admin_graphql_api_id: string;
  updated_at:           string;
}

export interface Variant {
  admin_graphql_api_id:   string;
  barcode:                string | null;
  compare_at_price:       string | null;
  created_at:             string;
  id:                     number;
  inventory_policy:       string;
  position:               number;
  price:                  string;
  product_id:             number;
  sku:                    string | null;
  taxable:                boolean;
  title:                  string;
  updated_at:             string;
  option1:                string;
  option2:                string | null;
  option3:                string | null;
  image_id:               string | null;
  inventory_item_id:      number | null;
  inventory_quantity:     number;
  old_inventory_quantity: number;
}


/**
 * * Product Delete Webhook
 * Occurs whenever a product is deleted.
 * @requires {@link https://shopify.dev/api/usage/access-scopes#authenticated-access-scopes|products}
 * @resource {@link https://shopify.dev/api/admin-graphql/2024-10/objects/Product|Product}
 */
export interface ProductDeleteWebhook {
  id:                   number;
}

/**
 * * Product Update Webhook
 * Occurs whenever a product is updated, ordered, or variants are added, removed or updated. Product webhooks will return a full variants payload for the first 100 records. For records 101 and higher, the payload won't include the full variant details, but the variant_gids field will still include a admin_graphql_api_id value for these variants. variant_gids are sorted by updated_at, with the gids for recently updated variants appearing first.
 * @requires {@link https://shopify.dev/api/usage/access-scopes#authenticated-access-scopes|products}
 * @resource {@link https://shopify.dev/api/admin-graphql/2024-10/objects/Product|Product}
 */
export interface ProductUpdateWebhook extends ProductCreateWebhook {}