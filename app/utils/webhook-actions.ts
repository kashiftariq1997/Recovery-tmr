import { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import {
  CreateFulfillmentMutation,
  CreateFulfillmentMutationVariables,
  GetOrderForFulfillmentCheckQuery,
  GetOrderForFulfillmentCheckQueryVariables,
  UpdatePublicationMutation,
  UpdatePublicationMutationVariables,
  ProductSpecializedWebhooksQuery,
  ProductSpecializedWebhooksQueryVariables
} from "../types/codegen/admin/admin.generated";
import {
  BulkOperationFinishWebhook,
  ProductCreateWebhook,
  ProductUpdateWebhook
} from "../types/shopify-webhooks";
import { CheckoutCreateWebhook, CheckoutUpdateWebhook } from "../types/shopify-webhooks/Checkout";
import { FulfillmentCreateWebhook } from "../types/shopify-webhooks/Fulfillment";
import {
  UPDATE_PUBLICATION,
  SP_WEBHOOKS_PRODUCT,
  GET_ORDER_FOR_FULFILLMENT_CHECK,
  CREATE_FULFILLMENT
} from "../graphql/admin";
import { ShopifyBulk } from "../utils/shopify-bulk.server";
import { GraphQL } from "../utils.server";
import { upsertAbandonedCheckout } from "./abandoned-checkout.server";
import { renderShopifyId } from "../utils";
import { GID } from "../types/Utils";
import { getShopSettings } from "../utils.server";
import db from "../db.server";

// ============================================================================
// TYPES AND INTERFACES
// ============================================================================

interface WebhookProcessorContext {
  admin?: AdminApiContextWithoutRest;
  webhookId: string;
  topic: string;
  shop: string;
  session?: any;
}

interface ProcessorResult {
  success: boolean;
  error?: string;
  data?: any;
}

// ============================================================================
// WEBHOOK PROCESSOR CLASS
// ============================================================================

export class WebhookProcessor {
  constructor(private context: WebhookProcessorContext) { }

  // ============================================================================
  // DATABASE UTILITIES
  // ============================================================================

  /**
   * Mark webhook as successfully processed
   */
  async markAsProcessed(data?: any): Promise<void> {
    await this.updateWebhookRecord({
      treated: true,
      errors: undefined,
      ...(data && { payload: JSON.stringify(data, null, 2) })
    });
  }

  /**
   * Mark webhook as failed with error details
   */
  async markAsError(error: any): Promise<void> {
    const errorString = typeof error === 'string' ? error : JSON.stringify(error, null, 2);
    await this.updateWebhookRecord({
      treated: false,
      errors: errorString
    });
  }

  /**
   * Update webhook record in database
   */
  private async updateWebhookRecord(updates: {
    treated?: boolean;
    errors?: string | undefined;
    payload?: string;
  }): Promise<void> {
    try {
      await db.webhook.update({
        where: { webhookId: this.context.webhookId },
        data: {
          ...updates,
          updatedAt: new Date()
        }
      });
    } catch (dbError) {
      console.error(`Failed to update webhook record ${this.context.webhookId}:`, dbError);
    }
  }

  // ============================================================================
  // PRODUCT WEBHOOK PROCESSORS
  // ============================================================================

  /**
   * Process product creation webhook
   */
  async processProductCreate(payload: ProductCreateWebhook): Promise<void> {
    const processors = [
      () => this.removeJewelryFromHungaryMarket(payload)
    ];

    await this.executeProcessors(processors, payload);
  }

  /**
   * Process product update webhook
   */
  async processProductUpdate(payload: ProductUpdateWebhook): Promise<void> {
    const processors = [
      () => this.removeJewelryFromHungaryMarket(payload)
    ];

    await this.executeProcessors(processors, payload);
  }

  /**
   * Removes jewelry products from Hungary market publication
   */
  private async removeJewelryFromHungaryMarket(
    payload: ProductCreateWebhook | ProductUpdateWebhook
  ): Promise<ProcessorResult> {
    const { id, admin_graphql_api_id, tags } = payload;

    if (!tags.includes('jewelry')) {
      return { success: true };
    }

    if (!this.context.admin) {
      throw new Error('Admin context required for product processing');
    }

    try {

      const productData = await GraphQL.execute<
        ProductSpecializedWebhooksQuery,
        ProductSpecializedWebhooksQueryVariables
      >(
        this.context.admin,
        SP_WEBHOOKS_PRODUCT,
        {
          variables: {
            id: admin_graphql_api_id,
            firstResourcePublications: 25
          }
        }
      );

      const hungaryMarketPublication = productData?.product?.resourcePublicationsV2.edges.find(
        ({ node }) => node?.publication?.catalog?.title === 'Hungary'
      );

      if (!hungaryMarketPublication) {
        return { success: true };
      }

      if (!hungaryMarketPublication.node.isPublished) {
        return { success: true };
      }

      const publicationUpdateData = await GraphQL.execute<
        UpdatePublicationMutation,
        UpdatePublicationMutationVariables
      >(this.context.admin, UPDATE_PUBLICATION, {
        variables: {
          id: hungaryMarketPublication.node.publication.id,
          input: {
            publishablesToRemove: [admin_graphql_api_id]
          }
        }
      });

      if (publicationUpdateData?.publicationUpdate?.userErrors?.length) {
        const error = {
          stage: 'Unlist from HU market',
          errors: publicationUpdateData.publicationUpdate.userErrors
        };
        throw error;
      }

      return { success: true };
    } catch (error) {
      console.error(`Error removing jewelry from Hungary market:`, error);
      throw error;
    }
  }

  // ============================================================================
  // CHECKOUT WEBHOOK PROCESSORS
  // ============================================================================

  /**
   * Process checkout creation webhook
   */
  async processCheckoutCreate(payload: CheckoutCreateWebhook): Promise<void> {
    const processors = [
      () => this.storeInitialCheckout(payload)
    ];

    await this.executeProcessors(processors, payload);
  }

  /**
   * Process checkout update webhook
   */
  async processCheckoutUpdate(payload: CheckoutUpdateWebhook): Promise<void> {
    const processors = [
      () => this.updateCheckoutData(payload)
    ];

    await this.executeProcessors(processors, payload);
  }

  /**
   * Store initial checkout data for potential abandonment tracking
   */
  private async storeInitialCheckout(payload: CheckoutCreateWebhook): Promise<ProcessorResult> {
    try {

      const checkoutGid = renderShopifyId(payload.id.toString(), GID.ABANDONEDCHECKOUT).gid;

      await upsertAbandonedCheckout({
        shop: this.context.shop,
        checkoutId: checkoutGid,
        checkoutToken: payload.token,
        email: payload.email || undefined,
        phone: payload.phone || undefined,
        totalPrice: payload.total_price,
        subtotalPrice: payload.subtotal_price,
        lineItems: payload.line_items,
        shippingAddress: payload.shipping_address || undefined,
        billingAddress: payload.billing_address || undefined,
        abandonedAt: new Date(payload.created_at),
        source: 'shopify',
        isValid: false // Not valid until confirmed abandoned by Flow
      });

      return { success: true };
    } catch (error) {
      console.error(`Error processing checkout creation webhook:`, error);
      throw error;
    }
  }

  /**
   * Update existing checkout data
   */
  private async updateCheckoutData(payload: CheckoutUpdateWebhook): Promise<ProcessorResult> {
    try {

      const checkoutGid = renderShopifyId(payload.id.toString(), GID.ABANDONEDCHECKOUT).gid;

      await upsertAbandonedCheckout({
        shop: this.context.shop,
        checkoutId: checkoutGid,
        checkoutToken: payload.token,
        email: payload.email || undefined,
        phone: payload.phone || undefined,
        totalPrice: payload.total_price,
        subtotalPrice: payload.subtotal_price,
        lineItems: payload.line_items,
        shippingAddress: payload.shipping_address || undefined,
        billingAddress: payload.billing_address || undefined,
        abandonedAt: new Date(payload.updated_at),
        source: 'shopify',
        isValid: false // Still not valid until confirmed abandoned by Flow
      });

      return { success: true };
    } catch (error) {
      console.error(`Error processing checkout update webhook:`, error);
      throw error;
    }
  }

  // ============================================================================
  // FULFILLMENT WEBHOOK PROCESSORS
  // ============================================================================

  /**
   * Process fulfillment creation webhook
   */
  async processFulfillmentCreate(payload: FulfillmentCreateWebhook): Promise<void> {
    const processors = [
      () => this.checkPackageProtectionFulfillment(payload)
    ];

    await this.executeProcessors(processors, payload);
  }

  /**
   * Check and fulfill package protection if needed
   */
  private async checkPackageProtectionFulfillment(
    payload: FulfillmentCreateWebhook
  ): Promise<ProcessorResult> {
    try {

      if (!this.context.admin) {
        throw new Error('Admin context required for fulfillment processing');
      }

      const orderGid = renderShopifyId(payload.order_id.toString(), GID.ORDER).gid;
      await this.checkAndFulfillPackageProtectionForOrder(orderGid);

      return { success: true };
    } catch (error) {
      console.error('Error processing fulfillment creation:', error);
      throw error;
    }
  }

  /**
   * Check if a specific order needs package protection fulfillment and fulfill it if needed
   */
  private async checkAndFulfillPackageProtectionForOrder(orderId: string): Promise<void> {
    if (!this.context.admin) {
      throw new Error('Admin context required for package protection fulfillment');
    }

    try {
      // Get shop settings to get package protection configuration
      const settings = await getShopSettings(this.context.shop);
      const packageProtection = settings?.packageProtection;

      if (!packageProtection?.enabled || !packageProtection.productId) {
        return;
      }

      // Query the specific order to check its fulfillment status
      const orderResponse = await GraphQL.execute<
        GetOrderForFulfillmentCheckQuery,
        GetOrderForFulfillmentCheckQueryVariables
      >(this.context.admin, GET_ORDER_FOR_FULFILLMENT_CHECK, {
        variables: { orderId }
      });

      const order = orderResponse?.order;
      if (!order) {
        return;
      }

      const fulfillmentOrders = order.fulfillmentOrders.edges.map((edge) => edge.node);

      // Separate package protection fulfillment orders from regular fulfillment orders
      const packageProtectionFulfillmentOrders = fulfillmentOrders.filter((fo) => {
        const lineItems = fo.lineItems.edges.map((edge) => edge.node);
        return lineItems.some((item) => item.variant?.product?.id === packageProtection.productId);
      });

      const regularFulfillmentOrders = fulfillmentOrders.filter((fo) => {
        const lineItems = fo.lineItems.edges.map((edge) => edge.node);
        return !lineItems.some((item) => item.variant?.product?.id === packageProtection.productId);
      });

      // Skip if no package protection fulfillment orders
      if (packageProtectionFulfillmentOrders.length === 0) {
        return;
      }

      // Check if all regular fulfillment orders have all items fulfilled
      const allRegularFulfillmentOrdersFulfilled = regularFulfillmentOrders.length === 0 ||
        regularFulfillmentOrders.every((fo) => {
          const lineItems = fo.lineItems.edges.map((edge) => edge.node);
          return lineItems.every((item) => item.remainingQuantity === 0);
        });

      // Check if package protection fulfillment orders still need fulfillment
      const packageProtectionNeedsFulfillment = packageProtectionFulfillmentOrders.some((fo) => {
        const lineItems = fo.lineItems.edges.map((edge) => edge.node);
        return lineItems.some((item) => item.remainingQuantity > 0);
      });

      if (allRegularFulfillmentOrdersFulfilled && packageProtectionNeedsFulfillment) {

        // Create fulfillment for package protection items that need fulfillment
        for (const packageProtectionFO of packageProtectionFulfillmentOrders) {
          const lineItems = packageProtectionFO.lineItems.edges.map((edge) => edge.node);
          const itemsToFulfill = lineItems.filter((item) => item.remainingQuantity > 0);

          if (itemsToFulfill.length > 0) {
            const fulfillmentOrderLineItems = itemsToFulfill.map((item) => ({
              id: item.id,
              quantity: item.remainingQuantity
            }));

            const fulfillmentResponse = await GraphQL.execute<
              CreateFulfillmentMutation,
              CreateFulfillmentMutationVariables
            >(this.context.admin, CREATE_FULFILLMENT, {
              variables: {
                fulfillment: {
                  lineItemsByFulfillmentOrder: [
                    {
                      fulfillmentOrderId: packageProtectionFO.id,
                      fulfillmentOrderLineItems: fulfillmentOrderLineItems
                    }
                  ],
                  notifyCustomer: false
                }
              }
            });

            if (fulfillmentResponse?.fulfillmentCreate?.userErrors?.length) {
              console.error(
                `Failed to create package protection fulfillment for order ${order.name}:`,
                fulfillmentResponse.fulfillmentCreate.userErrors
              );
            }
          }
        }
      }
    } catch (error) {
      console.error('Error checking package protection fulfillment:', error);
      throw error;
    }
  }

  // ============================================================================
  // BULK OPERATION WEBHOOK PROCESSORS
  // ============================================================================

  /**
   * Process bulk operation completion webhook
   */
  async processBulkOperationFinish(payload: BulkOperationFinishWebhook): Promise<void> {
    const processors = [
      () => this.handleBulkOperationCompletion(payload)
    ];

    await this.executeProcessors(processors, payload);
  }

  /**
   * Handle bulk operation completion
   */
  private async handleBulkOperationCompletion(
    payload: BulkOperationFinishWebhook
  ): Promise<ProcessorResult> {
    try {

      if (!this.context.admin) {
        throw new Error('Admin context required for bulk operation processing');
      }

      await ShopifyBulk.processBulkOperationWebhook(this.context.admin, this.context.shop, payload);

      return { success: true };
    } catch (error) {
      console.error(`Error processing bulk operation webhook:`, error);
      throw error;
    }
  }

  // ============================================================================
  // PROCESSOR EXECUTION UTILITIES
  // ============================================================================

  /**
   * Execute multiple processors for a webhook payload
   */
  private async executeProcessors<T>(
    processors: Array<() => Promise<ProcessorResult>>,
    payload: T
  ): Promise<void> {
    const results: ProcessorResult[] = [];
    const errors: any[] = [];

    // Execute all processors and collect results
    for (const processor of processors) {
      try {
        const result = await processor();
        results.push(result);
      } catch (error) {
        console.error(`Processor error for ${this.context.topic}:`, error);
        errors.push(error);
        results.push({ success: false, error: (error as Error).toString() });
      }
    }

    // Determine overall success
    const allSuccessful = results.every(result => result.success);

    if (allSuccessful) {
      await this.markAsProcessed();
    } else {
      await this.markAsError(errors.length > 0 ? errors : 'Some processors failed');
    }
  }
}