-- Add index for contentType to improve filter performance
CREATE INDEX "TranslationEntry_shop_contentType_idx" ON "TranslationEntry"("shop", "contentType");

-- Add index for isOutdated to improve filter performance  
CREATE INDEX "TranslationEntry_shop_isOutdated_idx" ON "TranslationEntry"("shop", "isOutdated");
