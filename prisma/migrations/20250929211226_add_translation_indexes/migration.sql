-- CreateIndex
CREATE INDEX "TranslationEntry_shop_isOutdated_idx" ON "TranslationEntry"("shop", "isOutdated");

-- CreateIndex
CREATE INDEX "TranslationEntry_shop_locale_shouldTranslate_isTranslated_i_idx" ON "TranslationEntry"("shop", "locale", "shouldTranslate", "isTranslated", "isOutdated");
