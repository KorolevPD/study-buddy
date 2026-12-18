-- Issue #69: RAG по документам образовательной программы для общего чата.
-- Храним фрагменты PDF и их векторные представления в PostgreSQL (без Redis и
-- внешнего векторного хранилища); у документа появляется год программы и
-- метаданные индексации, у ответа ассистента — использованные источники.

-- AlterTable
ALTER TABLE "ProgramDocument" ADD COLUMN     "indexHash" TEXT,
ADD COLUMN     "indexedAt" TIMESTAMP(3),
ADD COLUMN     "year" INTEGER;

-- AlterTable
ALTER TABLE "AIMessage" ADD COLUMN     "sources" JSONB;

-- CreateTable
CREATE TABLE "ProgramDocumentChunk" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "embedding" DOUBLE PRECISION[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgramDocumentChunk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProgramDocumentChunk_documentId_idx" ON "ProgramDocumentChunk"("documentId");

-- CreateIndex
CREATE UNIQUE INDEX "ProgramDocumentChunk_documentId_chunkIndex_key" ON "ProgramDocumentChunk"("documentId", "chunkIndex");

-- CreateIndex
CREATE INDEX "ProgramDocument_programId_year_idx" ON "ProgramDocument"("programId", "year");

-- AddForeignKey
ALTER TABLE "ProgramDocumentChunk" ADD CONSTRAINT "ProgramDocumentChunk_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ProgramDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
