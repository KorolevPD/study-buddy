-- CreateTable
CREATE TABLE "StudyProgram" (
    "id" TEXT NOT NULL,
    "urfuId" TEXT NOT NULL,
    "directionCode" TEXT NOT NULL,
    "programName" TEXT NOT NULL,
    "directionName" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudyProgram_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgramDocument" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sourcePath" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "publicUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProgramDocument_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "User" ADD COLUMN "programId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "StudyProgram_urfuId_key" ON "StudyProgram"("urfuId");

-- CreateIndex
CREATE INDEX "StudyProgram_directionCode_idx" ON "StudyProgram"("directionCode");

-- CreateIndex
CREATE INDEX "StudyProgram_year_idx" ON "StudyProgram"("year");

-- CreateIndex
CREATE UNIQUE INDEX "ProgramDocument_programId_sourcePath_key" ON "ProgramDocument"("programId", "sourcePath");

-- CreateIndex
CREATE INDEX "ProgramDocument_programId_idx" ON "ProgramDocument"("programId");

-- CreateIndex
CREATE INDEX "User_programId_idx" ON "User"("programId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_programId_fkey" FOREIGN KEY ("programId") REFERENCES "StudyProgram"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgramDocument" ADD CONSTRAINT "ProgramDocument_programId_fkey" FOREIGN KEY ("programId") REFERENCES "StudyProgram"("id") ON DELETE CASCADE ON UPDATE CASCADE;
