-- DropIndex
DROP INDEX "TranslationEntry_shop_contentType_idx";

-- DropIndex
DROP INDEX "TranslationEntry_shop_isOutdated_idx";

-- AlterTable
ALTER TABLE "TranslationEntry" ADD COLUMN     "isRegistered" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastRegistrationError" TEXT,
ADD COLUMN     "registrationAttempts" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "TranslationEntry_shop_isRegistered_idx" ON "TranslationEntry"("shop", "isRegistered");
