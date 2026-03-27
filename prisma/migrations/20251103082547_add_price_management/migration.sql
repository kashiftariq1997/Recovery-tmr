-- CreateTable
CREATE TABLE "PriceManagementVariant" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "variantTitle" TEXT,
    "productTitle" TEXT NOT NULL,
    "productHandle" TEXT NOT NULL,
    "currentPrice" DECIMAL(65,30) NOT NULL,
    "originalPrice" DECIMAL(65,30),
    "compareAtPrice" DECIMAL(65,30),
    "cost" DECIMAL(65,30),
    "sku" TEXT,
    "barcode" TEXT,
    "inventoryQuantity" INTEGER,
    "productTags" JSONB NOT NULL,
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PriceManagementVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceManagementOperation" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "variantRefId" TEXT,
    "variantId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "operationType" TEXT NOT NULL,
    "operationAction" TEXT,
    "previousPrice" DECIMAL(65,30) NOT NULL,
    "newPrice" DECIMAL(65,30) NOT NULL,
    "priceChange" DECIMAL(65,30) NOT NULL,
    "changePercentage" DECIMAL(65,30),
    "changeValue" DECIMAL(65,30),
    "changeType" TEXT,
    "productTitle" TEXT NOT NULL,
    "variantTitle" TEXT,
    "productTags" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "errorMessage" TEXT,
    "batchId" TEXT,
    "batchTotal" INTEGER,
    "batchProcessed" INTEGER,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PriceManagementOperation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PriceManagementVariant_shop_idx" ON "PriceManagementVariant"("shop");

-- CreateIndex
CREATE INDEX "PriceManagementVariant_shop_productId_idx" ON "PriceManagementVariant"("shop", "productId");

-- CreateIndex
CREATE INDEX "PriceManagementVariant_shop_lastSyncedAt_idx" ON "PriceManagementVariant"("shop", "lastSyncedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PriceManagementVariant_shop_variantId_key" ON "PriceManagementVariant"("shop", "variantId");

-- CreateIndex
CREATE INDEX "PriceManagementOperation_shop_idx" ON "PriceManagementOperation"("shop");

-- CreateIndex
CREATE INDEX "PriceManagementOperation_shop_variantId_idx" ON "PriceManagementOperation"("shop", "variantId");

-- CreateIndex
CREATE INDEX "PriceManagementOperation_shop_batchId_idx" ON "PriceManagementOperation"("shop", "batchId");

-- CreateIndex
CREATE INDEX "PriceManagementOperation_shop_operationType_idx" ON "PriceManagementOperation"("shop", "operationType");

-- CreateIndex
CREATE INDEX "PriceManagementOperation_shop_status_idx" ON "PriceManagementOperation"("shop", "status");

-- CreateIndex
CREATE INDEX "PriceManagementOperation_executedAt_idx" ON "PriceManagementOperation"("executedAt");

-- AddForeignKey
ALTER TABLE "PriceManagementOperation" ADD CONSTRAINT "PriceManagementOperation_variantRefId_fkey" FOREIGN KEY ("variantRefId") REFERENCES "PriceManagementVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
