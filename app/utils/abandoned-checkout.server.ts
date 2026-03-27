import prisma from "../db.server";

export interface AbandonedCheckoutData {
  shop: string;
  checkoutId: string;
  checkoutToken: string | null;
  email?: string | null;
  phone?: string | null;
  totalPrice: string;
  subtotalPrice: string;
  lineItems: any;
  shippingAddress?: any;
  billingAddress?: any;
  abandonedAt: Date;
  source: 'shopify' | 'flow';
  isValid?: boolean;
}

/**
 * Centralized function to create or update abandoned checkout records
 * Ensures consistency across all sources (Shopify webhooks, Flow webhooks)
 */
export async function upsertAbandonedCheckout(data: AbandonedCheckoutData) {
  const {
    shop,
    checkoutId,
    checkoutToken,
    email,
    phone,
    totalPrice,
    subtotalPrice,
    lineItems,
    shippingAddress,
    billingAddress,
    abandonedAt,
    source,
    isValid
  } = data;

  // Use explicit isValid flag if provided, otherwise default based on source
  const checkoutIsValid = isValid !== undefined ? isValid : source === 'flow';

  // Check if there's an existing record to preserve validity
  const existingCheckout = await prisma.abandonedCheckout.findUnique({
    where: {
      shop_checkoutId: {
        shop,
        checkoutId
      }
    },
    select: {
      isValid: true
    }
  });

  // If checkout is already valid, preserve that status - never downgrade to invalid
  const finalIsValid = existingCheckout?.isValid === true ? true : checkoutIsValid;

  // Log when we're preserving validity
  if (existingCheckout?.isValid === true && checkoutIsValid === false) {
    console.log(`Preserving valid status for checkout ${checkoutId} - not downgrading to invalid (source: ${source})`);
  }

  return await prisma.abandonedCheckout.upsert({
    where: {
      shop_checkoutId: {
        shop,
        checkoutId
      }
    },
    update: {
      checkoutToken: checkoutToken || undefined,
      email: email || undefined,
      phone: phone || undefined,
      totalPrice,
      subtotalPrice,
      lineItems,
      shippingAddress: shippingAddress || undefined,
      billingAddress: billingAddress || undefined,
      abandonedAt,
      updatedAt: new Date(),
      source,
      isValid: finalIsValid // Preserve validity if already valid
    },
    create: {
      shop,
      checkoutId,
      checkoutToken: checkoutToken || undefined,
      email: email || undefined,
      phone: phone || undefined,
      totalPrice,
      subtotalPrice,
      lineItems,
      shippingAddress: shippingAddress || undefined,
      billingAddress: billingAddress || undefined,
      abandonedAt,
      source,
      isValid: checkoutIsValid // Use original logic for new records
    }
  });
}

/**
 * Marks a checkout as abandoned and valid when confirmed by Shopify Flow
 * This function looks for an existing checkout record with the matching checkout GID
 * and updates it to be valid for recovery
 */
export async function markCheckoutAsAbandoned(
  shop: string,
  checkoutId: string,
  abandonedAt: Date,
  additionalData?: {
    email?: string;
    phone?: string;
    totalPrice?: string;
    subtotalPrice?: string;
    lineItems?: any;
    shippingAddress?: any;
    billingAddress?: any;
  }
): Promise<boolean> {
  try {
    // First, try to find an existing checkout record (with any validity status)
    const existingCheckout = await prisma.abandonedCheckout.findFirst({
      where: {
        shop,
        checkoutId
      }
    });

    if (existingCheckout) {
      // Update existing checkout to mark it as abandoned and valid
      const updateData: any = {
        isValid: true,
        abandonedAt,
        updatedAt: new Date(),
        source: 'flow' // Update source to reflect Flow confirmation
      };

      // Merge any additional data from Flow if provided
      if (additionalData) {
        if (additionalData.email) updateData.email = additionalData.email;
        if (additionalData.phone) updateData.phone = additionalData.phone;
        if (additionalData.totalPrice) updateData.totalPrice = additionalData.totalPrice;
        if (additionalData.subtotalPrice) updateData.subtotalPrice = additionalData.subtotalPrice;
        if (additionalData.lineItems) updateData.lineItems = additionalData.lineItems;
        if (additionalData.shippingAddress) updateData.shippingAddress = additionalData.shippingAddress;
        if (additionalData.billingAddress) updateData.billingAddress = additionalData.billingAddress;
      }

      await prisma.abandonedCheckout.update({
        where: {
          id: existingCheckout.id
        },
        data: updateData
      });

      console.log(`Successfully updated existing checkout as abandoned: ${checkoutId}`);
      return true;
    } else {
      // No existing checkout found - create a new valid abandoned checkout record
      // This handles cases where Flow webhook arrives before initial checkout webhook
      if (!additionalData?.totalPrice || !additionalData?.subtotalPrice) {
        console.log(`Cannot create new abandoned checkout without price data for ID: ${checkoutId}`);
        return false;
      }

      await prisma.abandonedCheckout.create({
        data: {
          shop,
          checkoutId,
          checkoutToken: null, // No token available from Flow webhook
          email: additionalData?.email || null,
          phone: additionalData?.phone || null,
          totalPrice: additionalData.totalPrice,
          subtotalPrice: additionalData.subtotalPrice,
          lineItems: additionalData?.lineItems || [],
          shippingAddress: additionalData?.shippingAddress || null,
          billingAddress: additionalData?.billingAddress || null,
          abandonedAt,
          source: 'flow',
          isValid: true // Flow confirmation means it's valid
        }
      });

      console.log(`Successfully created new abandoned checkout from Flow: ${checkoutId}`);
      return true;
    }
  } catch (error) {
    console.error(`Error marking checkout as abandoned for shop ${shop}, checkoutId ${checkoutId}:`, {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      checkoutId,
      shop
    });
    return false;
  }
}

/**
 * Get all valid abandoned checkouts (those with proper tokens from reliable sources)
 */
export async function getValidAbandonedCheckouts(shop: string, limit?: number) {
  return await prisma.abandonedCheckout.findMany({
    where: {
      shop,
      isValid: true
    },
    orderBy: {
      abandonedAt: 'desc'
    },
    take: limit,
    select: {
      id: true,
      checkoutId: true,
      checkoutToken: true,
      email: true,
      phone: true,
      totalPrice: true,
      subtotalPrice: true,
      lineItems: true,
      abandonedAt: true,
      source: true,
      isValid: true,
      createdAt: true,
      updatedAt: true
    }
  });
}

/**
 * Get abandoned checkout statistics by source
 */
export async function getAbandonedCheckoutStats(shop: string) {
  const [total, valid, bySource] = await Promise.all([
    // Total count
    prisma.abandonedCheckout.count({
      where: { shop }
    }),

    // Valid count
    prisma.abandonedCheckout.count({
      where: { shop, isValid: true }
    }),

    // Count by source
    prisma.abandonedCheckout.groupBy({
      by: ['source', 'isValid'],
      where: { shop },
      _count: {
        id: true
      }
    })
  ]);

  const sourceStats = bySource.reduce((acc, item) => {
    if (!acc[item.source]) {
      acc[item.source] = { total: 0, valid: 0 };
    }
    acc[item.source].total += item._count.id;
    if (item.isValid) {
      acc[item.source].valid += item._count.id;
    }
    return acc;
  }, {} as Record<string, { total: number; valid: number }>);

  return {
    total,
    valid,
    invalid: total - valid,
    bySource: sourceStats
  };
}