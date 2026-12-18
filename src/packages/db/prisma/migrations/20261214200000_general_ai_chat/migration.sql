-- Один общий чат на пользователя (Issue #60).
-- `@@unique([userId, taskId])` в PostgreSQL не ограничивает строки с `taskId IS NULL`,
-- поэтому добавляем частичный уникальный индекс: дубли общего чата невозможны.
CREATE UNIQUE INDEX "AIChat_userId_general_chat_key" ON "AIChat"("userId") WHERE "taskId" IS NULL;
