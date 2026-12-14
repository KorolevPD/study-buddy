// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Схема и миграция — часть контракта «один общий чат на пользователя».
 * Тест читает файлы миграции из репозитория: если частичный уникальный индекс
 * пропадёт или переименуется, проверка упадёт.
 */
const DB_DIR = path.resolve(process.cwd(), '../../packages/db')

describe('Миграция общего ИИ-чата', () => {
    it('должен защищать один общий чат на пользователя частичным уникальным индексом', () => {
        // Дано: миграция общего чата (Issue #60)
        const sql = readFileSync(
            path.join(
                DB_DIR,
                'prisma/migrations/20261214200000_general_ai_chat/migration.sql'
            ),
            'utf8'
        )

        // Тогда: индекс уникален по userId и действует только для taskId IS NULL
        expect(sql).toMatch(
            /CREATE UNIQUE INDEX "AIChat_userId_general_chat_key"\s+ON "AIChat"\("userId"\)\s+WHERE "taskId" IS NULL/i
        )
    })

    it('должен ссылаться на этот индекс в схеме Prisma', () => {
        // Дано: схема Prisma
        const schema = readFileSync(path.join(DB_DIR, 'prisma/schema.prisma'), 'utf8')

        // Тогда: комментарий объясняет, что индекс создаётся миграцией
        expect(schema).toContain('20261214200000_general_ai_chat')
    })
})
