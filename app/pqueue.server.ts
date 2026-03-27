import PQueue from 'p-queue';
import type { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import { GraphQL } from './utils.server';
import { GET_SHOP_PLAN } from './graphql/admin/common/shop';
// Note: GetShopPlanQuery type will be available after TypeScript picks up the generated types

// Shopify Admin API rate limit configurations based on official documentation
// https://shopify.dev/docs/api/usage/limits#rate-limits
export const SHOPIFY_TIER_CONFIGS = {
  STANDARD: {
    name: 'Standard Shopify',
    // GraphQL Admin API: 100 points/second, bucket size 1000 points
    // REST Admin API: 2 requests/second, bucket size 40 requests
    // Using conservative settings for GraphQL (most common in our app)
    concurrency: 1,
    interval: 1000, // 1 second
    intervalCap: 1, // 1 request per second (very conservative for GraphQL)
  },
  ADVANCED: {
    name: 'Advanced Shopify',
    // GraphQL Admin API: 200 points/second, bucket size 1000 points
    // REST Admin API: 4 requests/second, bucket size 40 requests
    concurrency: 1,
    interval: 1000, // 1 second
    intervalCap: 2, // 2 requests per second
  },
  PLUS: {
    name: 'Shopify Plus',
    // GraphQL Admin API: 1000 points/second, bucket size 1000 points
    // REST Admin API: 20 requests/second, bucket size 400 requests
    concurrency: 2,
    interval: 1000, // 1 second
    intervalCap: 5, // 5 requests per second
  },
  ENTERPRISE: {
    name: 'Shopify for Enterprise (Commerce Components)',
    // GraphQL Admin API: 2000 points/second, bucket size 1000 points
    // REST Admin API: 40 requests/second, bucket size 400 requests
    concurrency: 3,
    interval: 1000, // 1 second
    intervalCap: 10, // 10 requests per second
  },
} as const;

export type ShopifyTier = keyof typeof SHOPIFY_TIER_CONFIGS;

// Import AzureTier from shared types
import { AzureTier } from './types/AzureTier';

// Azure Translation tier configurations based on Microsoft documentation
// https://learn.microsoft.com/en-us/azure/ai-services/translator/service-limits
export const AZURE_TIER_CONFIGS = {
  F0: {
    name: 'Free',
    charactersPerHour: 2_000_000,
    charactersPerMinute: 33_333,
    charactersPerSecond: 556,
    // Ultra-conservative settings for free tier
    concurrency: 1,
    interval: 2000, // 2 seconds
    intervalCap: 1, // 1 request per 2 seconds
  },
  S1: {
    name: 'Standard S1',
    charactersPerHour: 40_000_000,
    charactersPerMinute: 666_667,
    charactersPerSecond: 11_111,
    // More aggressive settings for paid tier
    concurrency: 2,
    interval: 1000, // 1 second
    intervalCap: 3, // 3 requests per second
  },
  S2: {
    name: 'Standard S2',
    charactersPerHour: 40_000_000,
    charactersPerMinute: 666_667,
    charactersPerSecond: 11_111,
    concurrency: 2,
    interval: 1000,
    intervalCap: 3,
  },
  S3: {
    name: 'Standard S3',
    charactersPerHour: 120_000_000,
    charactersPerMinute: 2_000_000,
    charactersPerSecond: 33_333,
    concurrency: 3,
    interval: 1000,
    intervalCap: 5,
  },
  S4: {
    name: 'Standard S4',
    charactersPerHour: 200_000_000,
    charactersPerMinute: 3_333_333,
    charactersPerSecond: 55_556,
    concurrency: 4,
    interval: 1000,
    intervalCap: 8,
  },
  C2: {
    name: 'Container C2',
    charactersPerHour: 40_000_000,
    charactersPerMinute: 666_667,
    charactersPerSecond: 11_111,
    concurrency: 2,
    interval: 1000,
    intervalCap: 3,
  },
  C3: {
    name: 'Container C3',
    charactersPerHour: 120_000_000,
    charactersPerMinute: 2_000_000,
    charactersPerSecond: 33_333,
    concurrency: 3,
    interval: 1000,
    intervalCap: 5,
  },
  C4: {
    name: 'Container C4',
    charactersPerHour: 200_000_000,
    charactersPerMinute: 3_333_333,
    charactersPerSecond: 55_556,
    concurrency: 4,
    interval: 1000,
    intervalCap: 8,
  },
} as const;

// AzureTier type is now the enum above

// Function to create Shopify Admin API queue based on tier
export function createShopifyQueue(tier: ShopifyTier = 'STANDARD'): PQueue {
  const config = SHOPIFY_TIER_CONFIGS[tier];
  return new PQueue({
    concurrency: config.concurrency,
    interval: config.interval,
    intervalCap: config.intervalCap,
  });
}

// Function to create Azure translation queue based on tier
export function createAzureTranslationQueue(tier: AzureTier = AzureTier.S1): PQueue {
  const config = AZURE_TIER_CONFIGS[tier];
  return new PQueue({
    concurrency: config.concurrency,
    interval: config.interval,
    intervalCap: config.intervalCap,
  });
}

declare global {
  var pqueueGlobal: PQueue;
  var klaviyoQueueGlobal: PQueue;
  var attentiveQueueGlobal: PQueue;
  var azureTranslationQueueGlobal: PQueue;
  var currentAzureTier: AzureTier;
  var shopifyQueueGlobal: PQueue;
  var currentShopifyTier: ShopifyTier;
  var shopifyQueueInitialized: boolean;
}

if (process.env.NODE_ENV !== "production") {
  if (!global.pqueueGlobal) {
    global.pqueueGlobal = new PQueue({
      concurrency: 1,
      interval: 1000,
      intervalCap: 1,
    });
  }

  if (!global.klaviyoQueueGlobal) {
    // Conservative rate limiting for Klaviyo API
    // Using M tier limits: 10/s burst, 150/m steady
    // We'll be more conservative and use 5/s to avoid hitting burst limits
    global.klaviyoQueueGlobal = new PQueue({
      concurrency: 1,
      interval: 1000, // 1 second window
      intervalCap: 5,  // 5 requests per second (conservative)
    });
  }

  if (!global.attentiveQueueGlobal) {
    // Conservative rate limiting for Attentive API
    // Attentive typically allows 100 requests per minute
    // We'll be conservative and use 1 request per second
    global.attentiveQueueGlobal = new PQueue({
      concurrency: 1,
      interval: 1000, // 1 second window
      intervalCap: 1,  // 1 request per second (very conservative)
    });
  }

  if (!global.azureTranslationQueueGlobal) {
    // Initialize with default S1 tier - will be updated dynamically based on shop configuration
    const defaultTier: AzureTier = AzureTier.S1;
    global.azureTranslationQueueGlobal = createAzureTranslationQueue(defaultTier);
    global.currentAzureTier = defaultTier;
  }

  if (!global.shopifyQueueGlobal) {
    // Initialize with default STANDARD tier - will be updated dynamically based on shop plan
    const defaultTier: ShopifyTier = 'STANDARD';
    global.shopifyQueueGlobal = createShopifyQueue(defaultTier);
    global.currentShopifyTier = defaultTier;
  }
}

const queue = global.pqueueGlobal ?? new PQueue({
  concurrency: 1,
  interval: 1000,
  intervalCap: 1,
});

export const klaviyoQueue = global.klaviyoQueueGlobal ?? new PQueue({
  concurrency: 1,
  interval: 1000, // 1 second window
  intervalCap: 5,  // 5 requests per second (conservative)
});

export const attentiveQueue = global.attentiveQueueGlobal ?? new PQueue({
  concurrency: 1,
  interval: 1000, // 1 second window
  intervalCap: 1,  // 1 request per second (very conservative)
});

// Function to update Shopify Admin API queue based on tier
export function updateShopifyQueue(tier: ShopifyTier): void {
  const newQueue = createShopifyQueue(tier);

  if (global.shopifyQueueGlobal) {
    // Clear the existing queue and replace it
    global.shopifyQueueGlobal.clear();
    global.shopifyQueueGlobal = newQueue;
  } else {
    global.shopifyQueueGlobal = newQueue;
  }

  global.currentShopifyTier = tier;
  console.log(`Shopify Admin API queue updated to ${SHOPIFY_TIER_CONFIGS[tier].name} tier (${tier})`);
}

// Function to update Azure translation queue based on tier
export function updateAzureTranslationQueue(tier: AzureTier): void {
  const newQueue = createAzureTranslationQueue(tier);

  if (global.azureTranslationQueueGlobal) {
    // Clear the existing queue and replace it
    global.azureTranslationQueueGlobal.clear();
    global.azureTranslationQueueGlobal = newQueue;
  } else {
    global.azureTranslationQueueGlobal = newQueue;
  }

  global.currentAzureTier = tier;
  console.log(`Azure Translation queue updated to ${AZURE_TIER_CONFIGS[tier].name} tier (${tier})`);
}

// Function to detect Shopify tier from shop plan
export function detectShopifyTierFromPlan(shopPlan: { shopifyPlus: boolean; publicDisplayName: string }): ShopifyTier {
  // Check for Shopify Plus first (most specific)
  if (shopPlan.shopifyPlus) {
    return 'PLUS';
  }

  // Check public display name for other tiers
  const displayName = shopPlan.publicDisplayName.toLowerCase();

  if (displayName.includes('advanced')) {
    return 'ADVANCED';
  }

  if (displayName.includes('enterprise') || displayName.includes('commerce components')) {
    return 'ENTERPRISE';
  }

  // Default to STANDARD for Basic, Development, Grow, Lite, etc.
  return 'STANDARD';
}

// Function to automatically update Shopify queue based on shop plan (runs only once on startup)
export async function updateShopifyQueueFromShopPlan(admin: AdminApiContextWithoutRest): Promise<void> {
  // Only run once on startup
  if (global.shopifyQueueInitialized) {
    return;
  }

  try {
    // Query shop plan information using proper GraphQL.execute pattern
    const response = await GraphQL.execute(admin, GET_SHOP_PLAN);

    if (response?.shop?.plan) {
      const detectedTier = detectShopifyTierFromPlan(response.shop.plan);

      // Update queue to detected tier
      updateShopifyQueue(detectedTier);
      console.log(`Shopify queue initialized to ${detectedTier} tier based on shop plan: ${response.shop.plan.publicDisplayName}`);

      // Mark as initialized
      global.shopifyQueueInitialized = true;
    }
  } catch (error) {
    console.error('Failed to detect Shopify tier from shop plan:', error);
    // Fallback to STANDARD tier on error
    updateShopifyQueue('STANDARD');
    global.shopifyQueueInitialized = true;
  }
}

// Get current Shopify tier information
export function getCurrentShopifyTierInfo(): { tier: ShopifyTier; config: typeof SHOPIFY_TIER_CONFIGS[ShopifyTier] } {
  const currentTier = global.currentShopifyTier || 'STANDARD';
  return {
    tier: currentTier,
    config: SHOPIFY_TIER_CONFIGS[currentTier]
  };
}

// Get current Azure tier information
export function getCurrentAzureTierInfo(): { tier: AzureTier; config: typeof AZURE_TIER_CONFIGS[AzureTier] } {
  const currentTier = global.currentAzureTier || AzureTier.S1;
  return {
    tier: currentTier,
    config: AZURE_TIER_CONFIGS[currentTier]
  };
}

export const shopifyQueue = global.shopifyQueueGlobal ?? createShopifyQueue('STANDARD');
export const azureTranslationQueue = global.azureTranslationQueueGlobal ?? createAzureTranslationQueue(AzureTier.S1);

export default queue;
