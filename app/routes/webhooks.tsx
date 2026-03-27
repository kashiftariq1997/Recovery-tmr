import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
  AppUninstalledWebhook,
  WebhookTopic,
  ProductCreateWebhook,
  ProductUpdateWebhook,
  BulkOperationFinishWebhook,
  CheckoutCreateWebhook,
  CheckoutUpdateWebhook,
  FulfillmentCreateWebhook
} from "../types/shopify-webhooks";
import { WebhookProcessor } from "../utils/webhook-actions";

export const action = async ({ request }: ActionFunctionArgs) => {
  let topic: string;
  let shop: string;
  let webhookId: string;
  let payload: any;
  let admin: any;
  let session: any;

  try {
    const webhookData = await authenticate.webhook(request);
    topic = webhookData.topic;
    shop = webhookData.shop;
    session = webhookData.session;
    admin = webhookData.admin;
    payload = webhookData.payload;
    webhookId = webhookData.webhookId;
  } catch (error) {
    console.error('Webhook authentication failed:', error);
    return new Response('Webhook authentication failed', { status: 401 });
  }

  // Immediately log the webhook receipt to database for tracking
  try {
    await db.webhook.upsert({
      where: { webhookId },
      update: {
        shop,
        topic,
        payload: JSON.stringify(payload, null, 2),
        treated: false,
        errors: undefined,
        updatedAt: new Date()
      },
      create: {
        shop,
        webhookId,
        topic,
        payload: JSON.stringify(payload, null, 2),
        treated: false
      }
    });
  } catch (dbError) {
    console.error('Failed to log webhook to database:', dbError);
  }

  processWebhookAsync({
    topic,
    shop,
    session,
    admin,
    payload,
    webhookId
  }).catch(error => {
    console.error(`Async webhook processing failed for ${topic}:`, error);
  });

  // Immediately respond to Shopify with success
  return new Response('OK', { status: 200 });
};

/**
 * Asynchronous webhook processor that handles the actual business logic
 * This runs after we've already responded to Shopify
 */
const processWebhookAsync = async ({
  topic,
  shop,
  session,
  admin,
  payload,
  webhookId
}: {
  topic: string;
  shop: string;
  session?: any;
  admin?: any;
  payload: any;
  webhookId: string;
}) => {
  const processor = new WebhookProcessor({
    admin,
    webhookId,
    topic,
    shop,
    session
  });

  try {
    // Handle special cases that don't require admin context
    if (topic === WebhookTopic.APP_UNINSTALLED) {
      if (session) {
        const appUninstalledPayload = payload as AppUninstalledWebhook;
        await db.session.deleteMany({ where: { shop } });
        await processor.markAsProcessed();
      }
      return;
    }

    // For SHOP_REDACT, admin context may not be available up to 48 hours after uninstall
    if (topic === WebhookTopic.SHOP_REDACT) {
      await processor.markAsProcessed();
      return;
    }

    // Check if admin context is available for other webhooks
    if (!admin) {
      const error = 'Admin context is not available';
      console.error(`${error} for topic: ${topic}, shop: ${shop}`);
      await processor.markAsError(error);
      return;
    }

    // Process webhooks based on topic
    switch (topic) {
      case WebhookTopic.PRODUCTS_CREATE:
        await processor.processProductCreate(payload as ProductCreateWebhook);
        break;

      case WebhookTopic.PRODUCTS_UPDATE:
        await processor.processProductUpdate(payload as ProductUpdateWebhook);
        break;

      case WebhookTopic.CHECKOUTS_CREATE:
        await processor.processCheckoutCreate(payload as CheckoutCreateWebhook);
        break;

      case WebhookTopic.CHECKOUTS_UPDATE:
        await processor.processCheckoutUpdate(payload as CheckoutUpdateWebhook);
        break;

      case WebhookTopic.BULK_OPERATIONS_FINISH:
        await processor.processBulkOperationFinish(payload as BulkOperationFinishWebhook);
        break;

      case WebhookTopic.FULFILLMENTS_CREATE:
        await processor.processFulfillmentCreate(payload as FulfillmentCreateWebhook);
        break;

      case WebhookTopic.APP_SCOPES_UPDATE:
      case WebhookTopic.CUSTOMERS_DATA_REQUEST:
      case WebhookTopic.CUSTOMERS_REDACT:
        // These topics are acknowledged but not processed
        await processor.markAsProcessed();
        break;

      default:
        const error = `Unhandled webhook topic: ${topic}`;
        console.warn(error);
        await processor.markAsError(error);
        break;
    }

  } catch (error) {
    console.error(`Error processing webhook ${topic} for shop ${shop}:`, error);
    await processor.markAsError(error as Error);
  }
};