-- Issue #92: изображения товаров каталога и статусы получения награды.
-- Идемпотентно там, где это возможно, чтобы повторное применение было безопасным.

-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "RedemptionStatus" AS ENUM ('PENDING', 'RECEIVED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AlterTable: изображение товара (имя файла из apps/web/public)
ALTER TABLE "MarketplaceItem" ADD COLUMN IF NOT EXISTS "image" TEXT;

-- AlterTable: статус получения награды
ALTER TABLE "Redemption" ADD COLUMN IF NOT EXISTS "status" "RedemptionStatus" NOT NULL DEFAULT 'PENDING';
ALTER TABLE "Redemption" ADD COLUMN IF NOT EXISTS "receivedAt" TIMESTAMP(3);

-- Новый каталог из шести товаров (Issue #92): названия, цены и изображения
-- синхронизированы с apps/web/lib/store-products.ts.
UPDATE "MarketplaceItem" SET "title" = 'Бесплатный кофе в столовой', "cost" = 100, "image" = 'coffee.png' WHERE "id" = 'coffee-free';
UPDATE "MarketplaceItem" SET "title" = 'Стикерпак Study-Buddy', "cost" = 150, "image" = 'stickerpack.png' WHERE "id" = 'stickers';
UPDATE "MarketplaceItem" SET "title" = 'Блокнот с логотипом', "cost" = 350, "image" = 'notepad.png' WHERE "id" = 'notebook';
UPDATE "MarketplaceItem" SET "title" = 'Термокружка', "cost" = 500, "image" = 'termalmug.png' WHERE "id" = 'mug';
UPDATE "MarketplaceItem" SET "title" = 'Лонгслив Study-Buddy', "cost" = 800, "image" = 'longsleeve.png' WHERE "id" = 'longsleeve';

-- Новый товар «Брелок» (250 поинтов) вместо «Промокод на кофе».
INSERT INTO "MarketplaceItem" ("id", "title", "description", "cost", "image", "isActive", "createdAt", "updatedAt")
VALUES ('keychain', 'Брелок', 'Металлический брелок с логотипом Study-Buddy.', 250, 'keychain.png', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- «Промокод на кофе» убираем из каталога: удаляем, только если на товар нет
-- ссылок из истории покупок (FK onDelete: Restrict), иначе скрываем его.
DELETE FROM "MarketplaceItem"
WHERE "id" = 'coffee-code'
  AND NOT EXISTS (SELECT 1 FROM "Redemption" r WHERE r."itemId" = 'coffee-code');
UPDATE "MarketplaceItem" SET "isActive" = false WHERE "id" = 'coffee-code';
