import { createHash } from 'node:crypto'

/** Размер окна rate limit по умолчанию — 60 секунд (fixed window). */
export const RATE_LIMIT_WINDOW_MS = 60_000

export interface RateLimitDecision {
    /** Можно ли выполнить запрос в текущем окне. */
    allowed: boolean
    /** Настроенный лимит запросов на окно. */
    limit: number
    /** Сколько запросов уже учтено в окне, включая текущий. */
    count: number
    /** Сколько запросов осталось до лимита (не меньше нуля). */
    remaining: number
    /** Момент окончания текущего окна (UTC). */
    resetAt: Date
    /** Через сколько секунд можно повторить запрос; 0, если запрос разрешён. */
    retryAfterSeconds: number
}

/** Ошибка конфигурации rate limit: некорректные параметры, а не отказ по лимиту. */
export class RateLimitConfigError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'RateLimitConfigError'
    }
}

function assertValidDate(value: Date, name: string): void {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
        throw new RateLimitConfigError(`${name} должен быть корректной датой`)
    }
}

function assertValidWindow(windowMs: number): void {
    if (!Number.isFinite(windowMs) || windowMs <= 0) {
        throw new RateLimitConfigError('Размер окна rate limit должен быть положительным числом')
    }
}

/**
 * Начало текущего fixed window: момент времени, выровненный вниз по границе окна.
 */
export function getWindowStart(now: Date, windowMs = RATE_LIMIT_WINDOW_MS): Date {
    assertValidDate(now, 'Момент времени')
    assertValidWindow(windowMs)
    return new Date(Math.floor(now.getTime() / windowMs) * windowMs)
}

/** Момент окончания текущего fixed window. */
export function getWindowResetAt(now: Date, windowMs = RATE_LIMIT_WINDOW_MS): Date {
    const windowStart = getWindowStart(now, windowMs)
    return new Date(windowStart.getTime() + windowMs)
}

/**
 * Ключ счётчика: sha256(subject|action|windowStart).
 * Сырые идентификаторы (userId, IP) в БД не попадают.
 */
export function buildRateLimitKey(subject: string, action: string, windowStart: Date): string {
    if (!subject.trim()) {
        throw new RateLimitConfigError('Субъект rate limit не может быть пустым')
    }
    if (!action.trim()) {
        throw new RateLimitConfigError('Действие rate limit не может быть пустым')
    }
    assertValidDate(windowStart, 'Начало окна rate limit')

    return createHash('sha256')
        .update(`${subject}|${action}|${windowStart.toISOString()}`)
        .digest('hex')
}

/**
 * Преобразует счётчик из БД в решение для вызывающего кода.
 * N-й запрос разрешён, N+1-й — нет.
 */
export function evaluateRateLimit(params: {
    count: number
    resetAt: Date
    limit: number
    now: Date
}): RateLimitDecision {
    const { count, resetAt, limit, now } = params

    if (!Number.isInteger(limit) || limit <= 0) {
        throw new RateLimitConfigError('Лимит rate limit должен быть положительным целым числом')
    }
    if (!Number.isInteger(count) || count < 1) {
        throw new RateLimitConfigError('Счётчик rate limit должен быть положительным целым числом')
    }
    assertValidDate(resetAt, 'Конец окна rate limit')
    assertValidDate(now, 'Момент времени')

    const allowed = count <= limit

    return {
        allowed,
        limit,
        count,
        remaining: Math.max(0, limit - count),
        resetAt,
        retryAfterSeconds: allowed
            ? 0
            : Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 1000)),
    }
}
