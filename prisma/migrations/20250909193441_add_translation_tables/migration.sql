-- CreateTable
CREATE TABLE "TranslatableResource" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TranslatableResource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TranslationEntry" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "translatableResourceId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT,
    "digest" TEXT NOT NULL,
    "shouldTranslate" BOOLEAN NOT NULL DEFAULT true,
    "isTranslated" BOOLEAN NOT NULL DEFAULT false,
    "originalValue" TEXT,
    "translatedValue" TEXT,
    "contentType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TranslationEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TranslatableResource_shop_resourceType_idx" ON "TranslatableResource"("shop", "resourceType");

-- CreateIndex
CREATE UNIQUE INDEX "TranslatableResource_shop_resourceId_key" ON "TranslatableResource"("shop", "resourceId");

-- CreateIndex
CREATE INDEX "TranslationEntry_shop_locale_idx" ON "TranslationEntry"("shop", "locale");

-- CreateIndex
CREATE INDEX "TranslationEntry_shop_shouldTranslate_idx" ON "TranslationEntry"("shop", "shouldTranslate");

-- CreateIndex
CREATE INDEX "TranslationEntry_shop_isTranslated_idx" ON "TranslationEntry"("shop", "isTranslated");

-- CreateIndex
CREATE UNIQUE INDEX "TranslationEntry_translatableResourceId_locale_key_key" ON "TranslationEntry"("translatableResourceId", "locale", "key");

-- AddForeignKey
ALTER TABLE "TranslationEntry" ADD CONSTRAINT "TranslationEntry_translatableResourceId_fkey" FOREIGN KEY ("translatableResourceId") REFERENCES "TranslatableResource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
