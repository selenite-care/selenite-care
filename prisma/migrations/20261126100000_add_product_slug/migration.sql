ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "slug" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Product_slug_key" ON "Product"("slug");