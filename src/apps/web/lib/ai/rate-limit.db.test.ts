import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildRateLimitKey, getWindowStart } from './rate-limit-core'

// Integration-тест на реальной Postgres. Локально/в CI без БД он пропускается.
// Запуск: поднять Postgres (docker compose up -d db), задать DATABASE_URL и
// выполнить `npx prisma migrate deploy` в src/packages/db, затем `npm run test`.
const describeWithDatabase = process.env.DATABASE_URL ? describe : describe.skip

describeWithDatabase('checkRateLimit с реальной Postgres', () => {
    let prisma: typeof import('@/lib/prisma').prisma
    let checkRateLimit: typeof import('./rate-limit').checkRateLimit
    const keys: string[] = []

    beforeAll(async () => {
        ;({ prisma } = await import('@/lib/prisma'))
        ;({ checkRateLimit } = await import('./rate-limit'))
    })

    afterAll(async () => {
        if (keys.length > 0) {
            await prisma.rateLimit.deleteMany({ where: { key: { in: keys } } })
        }
    })

    it('должен атомарно считать 25 параллельных запросов', async () => {
        // Дано: чистое окно и лимит 10
        const subject = `race-${Date.now()}-${Math.random()}`
        const action = 'ai-chat'
        const now = new Date('2026-12-05T10:00:30.000Z')
        keys.push(buildRateLimitKey(subject, action, getWindowStart(now)))

        // Когда: 25 запросов выполняются одновременно
        const results = await Promise.all(
            Array.from({ length: 25 }, () =>
                checkRateLimit({ subject, action, limit: 10, now })
            )
        )

        // Тогда: разрешено ровно 10, а в БД учтены все 25
        expect(results.filter((decision) => decision.allowed)).toHaveLength(10)
        const row = await prisma.rateLimit.findUnique({ where: { key: keys[0]! } })
        expect(row?.count).toBe(25)
    })

    it('должен начинать новый счётчик в следующем окне', async () => {
        // Дано: запрос в одном окне
        const subject = `reset-${Date.now()}-${Math.random()}`
        const action = 'ai-chat'
        const first = new Date('2026-12-05T10:00:30.000Z')
        const next = new Date('2026-12-05T10:01:30.000Z')
        keys.push(buildRateLimitKey(subject, action, getWindowStart(first)))
        keys.push(buildRateLimitKey(subject, action, getWindowStart(next)))

        await checkRateLimit({ subject, action, limit: 5, now: first })

        // Когда: приходит запрос в следующем окне
        const decision = await checkRateLimit({ subject, action, limit: 5, now: next })

        // Тогда: счётчик начинается заново с 1
        expect(decision.count).toBe(1)
        expect(decision.allowed).toBe(true)
    })
})
