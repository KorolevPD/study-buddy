import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: {
        $queryRaw: vi.fn(),
        rateLimit: {
            deleteMany: vi.fn(),
        },
    },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

import { RateLimitConfigError } from './rate-limit-core'
import { checkRateLimit, cleanupExpiredRateLimits } from './rate-limit'

const NOW = new Date('2026-12-05T10:00:42.500Z')
const RESET_AT = new Date('2026-12-05T10:01:00.000Z')

beforeEach(() => {
    vi.clearAllMocks()
})

describe('checkRateLimit', () => {
    it('должен разрешать запрос и возвращать решение по строке из БД', async () => {
        // Дано: в БД уже 2 запроса из 5
        prismaMock.$queryRaw.mockResolvedValue([{ count: 2, resetAt: RESET_AT }])

        // Когда: проверяется лимит
        const decision = await checkRateLimit({ subject: 'u1', action: 'ai-chat', limit: 5, now: NOW })

        // Тогда: запрос разрешён, осталось 3
        expect(decision).toMatchObject({ allowed: true, count: 2, remaining: 3 })
    })

    it('должен блокировать запрос сверх лимита', async () => {
        // Дано: в БД уже 6 запросов при лимите 5
        prismaMock.$queryRaw.mockResolvedValue([{ count: 6, resetAt: RESET_AT }])

        // Когда: проверяется лимит
        const decision = await checkRateLimit({ subject: 'u1', action: 'ai-chat', limit: 5, now: NOW })

        // Тогда: запрос запрещён, клиенту нужен Retry-After
        expect(decision.allowed).toBe(false)
        expect(decision.remaining).toBe(0)
        expect(decision.retryAfterSeconds).toBe(18)
    })

    it('должен выполнять атомарный upsert одним SQL-запросом', async () => {
        // Дано: мок БД возвращает первую строку окна
        prismaMock.$queryRaw.mockResolvedValue([{ count: 1, resetAt: RESET_AT }])

        // Когда: проверяется лимит
        await checkRateLimit({ subject: 'u1', action: 'ai-chat', limit: 5, now: NOW })

        // Тогда: выполнен ровно один INSERT ... ON CONFLICT без предварительного SELECT
        expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1)
        const [strings, ...values] = prismaMock.$queryRaw.mock.calls[0] as [
            TemplateStringsArray,
            ...unknown[],
        ]
        const sql = Array.from(strings).join('?')

        expect(sql).toContain('INSERT INTO "RateLimit"')
        expect(sql).toContain('ON CONFLICT ("key") DO UPDATE')
        expect(sql).toContain('"RateLimit"."count" + 1')
        expect(sql).toContain('RETURNING "count", "resetAt"')
        expect(sql).not.toMatch(/SELECT/i)

        // Первый параметр — хеш ключа, а не сырой subject
        const key = String(values[0])
        expect(key).toMatch(/^[a-f0-9]{64}$/)
        expect(key).not.toContain('u1')
        expect(values[1]).toBe(RESET_AT.toISOString())
        expect(values[2]).toBe(NOW.toISOString())
    })

    it('должен корректно считать конкурентные вызовы при атомарном счётчике', async () => {
        // Дано: атомарный счётчик, который увеличивается на каждый вызов
        let count = 0
        prismaMock.$queryRaw.mockImplementation(async () => {
            count += 1
            return [{ count, resetAt: RESET_AT }]
        })

        // Когда: 25 запросов уходят одновременно при лимите 10
        const results = await Promise.all(
            Array.from({ length: 25 }, () =>
                checkRateLimit({ subject: 'u1', action: 'ai-chat', limit: 10, now: NOW })
            )
        )

        // Тогда: разрешено ровно 10, счётчики уникальны от 1 до 25
        expect(results.filter((decision) => decision.allowed)).toHaveLength(10)
        expect(results.map((decision) => decision.count).sort((a, b) => a - b)).toEqual(
            Array.from({ length: 25 }, (_, index) => index + 1)
        )
    })

    it('должен отклонять некорректный лимит без обращения к БД', async () => {
        // Дано: нулевой лимит
        // Когда: проверяется лимит
        // Тогда: ошибка конфигурации, БД не вызывается
        await expect(
            checkRateLimit({ subject: 'u1', action: 'ai-chat', limit: 0, now: NOW })
        ).rejects.toBeInstanceOf(RateLimitConfigError)
        expect(prismaMock.$queryRaw).not.toHaveBeenCalled()
    })
})

describe('cleanupExpiredRateLimits', () => {
    it('должен удалять строки с истёкшим окном', async () => {
        // Дано: в БД есть просроченные окна
        prismaMock.rateLimit.deleteMany.mockResolvedValue({ count: 3 })

        // Когда: запускается очистка
        const removed = await cleanupExpiredRateLimits(NOW)

        // Тогда: удаляются строки с resetAt < now
        expect(removed).toBe(3)
        expect(prismaMock.rateLimit.deleteMany).toHaveBeenCalledWith({
            where: { resetAt: { lt: NOW } },
        })
    })
})
