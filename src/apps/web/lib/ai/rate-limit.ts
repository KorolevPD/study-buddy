import { prisma } from '@/lib/prisma'
import {
    RATE_LIMIT_WINDOW_MS,
    RateLimitConfigError,
    buildRateLimitKey,
    evaluateRateLimit,
    getWindowResetAt,
    getWindowStart,
    type RateLimitDecision,
} from './rate-limit-core'

export interface CheckRateLimitParams {
    /** Кто делает запрос: userId для авторизованных, хеш IP — для анонимных. */
    subject: string
    /** Действие, на которое считается лимит, например `ai-chat`. */
    action: string
    /** Максимум запросов за окно. */
    limit: number
    /** Текущий момент; параметр нужен для детерминированных тестов. */
    now?: Date
    /** Размер окна в миллисекундах, по умолчанию 60 секунд. */
    windowMs?: number
}

interface RateLimitRow {
    count: number
    resetAt: Date
}

/**
 * Проверяет и одновременно увеличивает счётчик rate limit.
 *
 * Используется один атомарный `INSERT ... ON CONFLICT DO UPDATE`: между
 * чтением и записью нет окна для гонки, поэтому параллельные запросы
 * получают уникальные номера в рамках окна.
 *
 * Вызывающий код при `allowed === false` должен ответить 429 с
 * заголовком `Retry-After: retryAfterSeconds` и не обращаться к провайдеру.
 */
export async function checkRateLimit({
    subject,
    action,
    limit,
    now = new Date(),
    windowMs = RATE_LIMIT_WINDOW_MS,
}: CheckRateLimitParams): Promise<RateLimitDecision> {
    if (!Number.isInteger(limit) || limit <= 0) {
        throw new RateLimitConfigError('Лимит rate limit должен быть положительным целым числом')
    }

    const windowStart = getWindowStart(now, windowMs)
    const resetAt = getWindowResetAt(now, windowMs)
    const key = buildRateLimitKey(subject, action, windowStart)
    const nowIso = now.toISOString()
    const resetAtIso = resetAt.toISOString()

    const rows = await prisma.$queryRaw<RateLimitRow[]>`
        INSERT INTO "RateLimit" ("key", "count", "resetAt")
        VALUES (${key}, 1, ${resetAtIso}::timestamp)
        ON CONFLICT ("key") DO UPDATE
        SET "count" = CASE
                WHEN "RateLimit"."resetAt" <= ${nowIso}::timestamp THEN 1
                ELSE "RateLimit"."count" + 1
            END,
            "resetAt" = CASE
                WHEN "RateLimit"."resetAt" <= ${nowIso}::timestamp THEN ${resetAtIso}::timestamp
                ELSE "RateLimit"."resetAt"
            END
        RETURNING "count", "resetAt";
    `

    const row = rows[0]
    if (!row) {
        throw new Error('Rate limit upsert не вернул строку')
    }

    return evaluateRateLimit({
        count: Number(row.count),
        resetAt: new Date(row.resetAt),
        limit,
        now,
    })
}

/**
 * Удаляет строки с истёкшим окном. Нужна для регулярной очистки таблицы,
 * чтобы ключи со `windowStart` не накапливались бесконечно.
 */
export async function cleanupExpiredRateLimits(now = new Date()): Promise<number> {
    const { count } = await prisma.rateLimit.deleteMany({
        where: { resetAt: { lt: now } },
    })
    return count
}
