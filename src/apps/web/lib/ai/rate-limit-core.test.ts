import { describe, expect, it } from 'vitest'
import {
    RATE_LIMIT_WINDOW_MS,
    RateLimitConfigError,
    buildRateLimitKey,
    evaluateRateLimit,
    getWindowResetAt,
    getWindowStart,
} from './rate-limit-core'

const NOW = new Date('2026-12-05T10:00:42.500Z')
const RESET_AT = new Date('2026-12-05T10:01:00.000Z')

describe('Окно rate limit', () => {
    it('должен выравнивать начало и конец окна по 60 секундам', () => {
        // Дано: момент внутри минуты
        // Когда: вычисляется окно по умолчанию
        // Тогда: начало — на границе минуты, конец — через 60 секунд
        expect(RATE_LIMIT_WINDOW_MS).toBe(60_000)
        expect(getWindowStart(NOW).toISOString()).toBe('2026-12-05T10:00:00.000Z')
        expect(getWindowResetAt(NOW).toISOString()).toBe(RESET_AT.toISOString())
    })

    it('должен относить моменты до границы к одному окну', () => {
        // Дано: начало и конец одной минуты
        // Когда: вычисляется начало окна
        // Тогда: оба момента попадают в одно окно
        const start = new Date('2026-12-05T10:00:00.000Z')
        const end = new Date('2026-12-05T10:00:59.999Z')
        expect(getWindowStart(start).getTime()).toBe(getWindowStart(end).getTime())
    })

    it('должен открывать новое окно ровно на границе', () => {
        // Дано: момент за миллисекунду до границы и ровно на границе
        // Когда: вычисляется начало окна
        // Тогда: начало окна сдвигается вперёд
        const before = new Date('2026-12-05T10:00:59.999Z')
        const boundary = new Date('2026-12-05T10:01:00.000Z')
        expect(getWindowStart(before).getTime()).toBeLessThan(getWindowStart(boundary).getTime())
    })

    it('должен отклонять некорректный размер окна и дату', () => {
        // Дано: нулевое, отрицательное и NaN-окно, а также Invalid Date
        // Когда: вычисляется окно
        // Тогда: выбрасывается ошибка конфигурации
        expect(() => getWindowStart(NOW, 0)).toThrow(RateLimitConfigError)
        expect(() => getWindowStart(NOW, -1)).toThrow(RateLimitConfigError)
        expect(() => getWindowStart(NOW, Number.NaN)).toThrow(RateLimitConfigError)
        expect(() => getWindowStart(new Date('invalid'))).toThrow(RateLimitConfigError)
    })
})

describe('Ключ rate limit', () => {
    it('должен быть детерминированным sha-256 и не содержать сырой субъект', () => {
        // Дано: пользователь, действие и начало окна
        // Когда: строится ключ
        // Тогда: это 64 hex-символа, детерминированные и без сырого userId
        const windowStart = getWindowStart(NOW)
        const key = buildRateLimitKey('user-123', 'ai-chat', windowStart)

        expect(key).toHaveLength(64)
        expect(key).toMatch(/^[a-f0-9]{64}$/)
        expect(key).toBe(buildRateLimitKey('user-123', 'ai-chat', windowStart))
        expect(key).not.toContain('user-123')
    })

    it('должен различаться для разных субъектов, действий и окон', () => {
        // Дано: разные субъекты, действия и окна
        // Когда: строятся ключи
        // Тогда: все ключи различаются
        const windowStart = getWindowStart(NOW)
        const nextWindow = getWindowStart(new Date('2026-12-05T10:01:00.000Z'))
        const base = buildRateLimitKey('u1', 'ai-chat', windowStart)

        expect(base).not.toBe(buildRateLimitKey('u2', 'ai-chat', windowStart))
        expect(base).not.toBe(buildRateLimitKey('u1', 'other', windowStart))
        expect(base).not.toBe(buildRateLimitKey('u1', 'ai-chat', nextWindow))
    })

    it('должен отклонять пустой субъект или действие', () => {
        // Дано: пустые строки вместо субъекта/действия
        // Когда: строится ключ
        // Тогда: выбрасывается ошибка конфигурации
        const windowStart = getWindowStart(NOW)
        expect(() => buildRateLimitKey('', 'ai-chat', windowStart)).toThrow(RateLimitConfigError)
        expect(() => buildRateLimitKey('u1', '   ', windowStart)).toThrow(RateLimitConfigError)
    })
})

describe('Решение rate limit', () => {
    it('должен разрешать запрос в пределах лимита и считать остаток', () => {
        // Дано: 3 запроса из 5 в окне
        // Когда: принимается решение
        // Тогда: запрос разрешён, осталось 2
        const decision = evaluateRateLimit({ count: 3, resetAt: RESET_AT, limit: 5, now: NOW })

        expect(decision).toMatchObject({
            allowed: true,
            count: 3,
            limit: 5,
            remaining: 2,
            retryAfterSeconds: 0,
        })
        expect(decision.resetAt).toBe(RESET_AT)
    })

    it('должен разрешать ровно N-й запрос', () => {
        // Дано: пятый запрос при лимите 5
        // Когда: принимается решение
        // Тогда: запрос ещё разрешён
        expect(evaluateRateLimit({ count: 5, resetAt: RESET_AT, limit: 5, now: NOW }).allowed).toBe(true)
    })

    it('должен запрещать N+1-й запрос и отдавать Retry-After до конца окна', () => {
        // Дано: шестой запрос при лимите 5, до конца окна 17.5 секунды
        // Когда: принимается решение
        // Тогда: запрос запрещён, remaining = 0, Retry-After = 18 секунд (округление вверх)
        const decision = evaluateRateLimit({ count: 6, resetAt: RESET_AT, limit: 5, now: NOW })

        expect(decision.allowed).toBe(false)
        expect(decision.remaining).toBe(0)
        expect(decision.retryAfterSeconds).toBe(18)
    })

    it('должен отдавать минимум 1 секунду Retry-After', () => {
        // Дано: отказ за 0.1 секунды до конца окна
        // Когда: принимается решение
        // Тогда: Retry-After не меньше 1
        const almostReset = new Date('2026-12-05T10:00:59.900Z')
        const decision = evaluateRateLimit({ count: 2, resetAt: RESET_AT, limit: 1, now: almostReset })

        expect(decision.retryAfterSeconds).toBe(1)
    })

    it('должен отклонять некорректный лимит и счётчик', () => {
        // Дано: нулевой лимит и нулевой счётчик
        // Когда: принимается решение
        // Тогда: выбрасывается ошибка конфигурации
        expect(() => evaluateRateLimit({ count: 1, resetAt: RESET_AT, limit: 0, now: NOW })).toThrow(
            RateLimitConfigError
        )
        expect(() => evaluateRateLimit({ count: 0, resetAt: RESET_AT, limit: 5, now: NOW })).toThrow(
            RateLimitConfigError
        )
    })
})
