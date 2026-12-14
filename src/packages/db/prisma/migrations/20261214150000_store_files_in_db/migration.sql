-- Issue #56: аватары и PDF документов программ хранятся в PostgreSQL (bytea),
-- внешний Supabase Storage больше не используется.

-- AlterTable: аватар в БД вместо публичного URL.
ALTER TABLE "User" ADD COLUMN "avatarData" BYTEA;
ALTER TABLE "User" ADD COLUMN "avatarMimeType" TEXT;
ALTER TABLE "User" ADD COLUMN "avatarUpdatedAt" TIMESTAMP(3);
-- Прежние Supabase-URL больше не используются: битые изображения не показываем.
ALTER TABLE "User" DROP COLUMN "avatarUrl";

-- AlterTable: PDF документа программы в БД вместо пути и публичного URL.
-- У существующих записей data = NULL: их нужно скачать заново штатной кнопкой.
ALTER TABLE "ProgramDocument" ADD COLUMN "sizeBytes" INTEGER;
ALTER TABLE "ProgramDocument" ADD COLUMN "data" BYTEA;
ALTER TABLE "ProgramDocument" DROP COLUMN "storagePath";
ALTER TABLE "ProgramDocument" DROP COLUMN "publicUrl";
