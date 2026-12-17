-- Issue #58: учебные группы и связь пользователя с группой.

-- CreateTable
CREATE TABLE "Group" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Group_name_key" ON "Group"("name");

-- Переносим существующие значения User.groupId (использовались в групповых
-- заданиях, Issue #59) в справочник групп, чтобы внешний ключ не потерял данные.
INSERT INTO "Group" ("id", "name", "createdAt", "updatedAt")
SELECT DISTINCT "groupId", "groupId", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User"
WHERE "groupId" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;
