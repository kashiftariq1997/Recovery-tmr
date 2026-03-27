/*
  Warnings:

  - You are about to drop the column `sessionId` on the `Webhook` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Webhook" DROP COLUMN "sessionId";

-- CreateTable
CREATE TABLE "AbandonedCheckout" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "checkoutId" TEXT NOT NULL,
    "checkoutToken" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "totalPrice" TEXT NOT NULL,
    "subtotalPrice" TEXT NOT NULL,
    "lineItems" JSONB NOT NULL,
    "shippingAddress" JSONB,
    "billingAddress" JSONB,
    "source" TEXT NOT NULL DEFAULT 'shopify',
    "isValid" BOOLEAN NOT NULL DEFAULT false,
    "abandonedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AbandonedCheckout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AbandonedCheckout_checkoutToken_idx" ON "AbandonedCheckout"("checkoutToken");

-- CreateIndex
CREATE UNIQUE INDEX "AbandonedCheckout_shop_checkoutId_key" ON "AbandonedCheckout"("shop", "checkoutId");
