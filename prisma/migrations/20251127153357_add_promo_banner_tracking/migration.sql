-- CreateEnum
CREATE TYPE "PromoBannerEventType" AS ENUM ('VIEW', 'CLICK', 'DISMISS');

-- CreateTable
CREATE TABLE "PromoBannerTracking" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "bannerId" TEXT NOT NULL,
    "eventType" "PromoBannerEventType" NOT NULL,
    "market" TEXT NOT NULL,
    "cartData" JSONB,
    "customerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PromoBannerTracking_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PromoBannerTracking_shop_idx" ON "PromoBannerTracking"("shop");

-- CreateIndex
CREATE INDEX "PromoBannerTracking_shop_bannerId_idx" ON "PromoBannerTracking"("shop", "bannerId");

-- CreateIndex
CREATE INDEX "PromoBannerTracking_shop_eventType_idx" ON "PromoBannerTracking"("shop", "eventType");

-- CreateIndex
CREATE INDEX "PromoBannerTracking_shop_market_idx" ON "PromoBannerTracking"("shop", "market");

-- CreateIndex
CREATE INDEX "PromoBannerTracking_shop_bannerId_eventType_idx" ON "PromoBannerTracking"("shop", "bannerId", "eventType");

-- CreateIndex
CREATE INDEX "PromoBannerTracking_createdAt_idx" ON "PromoBannerTracking"("createdAt");
