-- CreateEnum
CREATE TYPE "Category" AS ENUM ('CHARACTERS', 'ENVIRONMENT', 'PROPS', 'VEHICLES', 'NATURE', 'ARCHITECTURE', 'SCIFI', 'FANTASY');

-- CreateEnum
CREATE TYPE "License" AS ENUM ('CC0', 'CC_BY', 'CC_BY_SA', 'CC_BY_NC');

-- AlterTable
ALTER TABLE "Asset" DROP COLUMN "priceCents",
ADD COLUMN     "category" "Category",
ADD COLUMN     "downloads" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "license" "License" NOT NULL DEFAULT 'CC_BY',
ADD COLUMN     "search" tsvector,
ADD COLUMN     "thumbPath" TEXT;

-- CreateIndex
CREATE INDEX "Asset_published_downloads_idx" ON "Asset"("published", "downloads");

-- CreateIndex
CREATE INDEX "Asset_search_idx" ON "Asset" USING GIN ("search");

-- CreateIndex
CREATE INDEX "Asset_tags_idx" ON "Asset" USING GIN ("tags");


-- Full-text search document, kept up to date by a trigger.
-- Weights: title (A) > tags and category (B) > description (C).
-- 'simple' config for title/tags (names, no stemming), 'english' for prose.
CREATE OR REPLACE FUNCTION asset_search_update() RETURNS trigger AS $$
BEGIN
  NEW."search" :=
    setweight(to_tsvector('simple', coalesce(NEW."title", '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(array_to_string(NEW."tags", ' '), '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(replace(lower(NEW."category"::text), '_', ' '), '')), 'B') ||
    setweight(to_tsvector('english', coalesce(NEW."description", '')), 'C');
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER asset_search_trigger
  BEFORE INSERT OR UPDATE OF "title", "tags", "category", "description" ON "Asset"
  FOR EACH ROW EXECUTE FUNCTION asset_search_update();

-- Backfill existing rows.
UPDATE "Asset" SET "title" = "title";
