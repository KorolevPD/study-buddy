import { createHmac, timingSafeEqual } from 'node:crypto'
import { ROLES, type Role } from '@workspace/lib'

/** Имя cookie с сессией. */
export const SESSION_COOKIE = 'study_buddy_session'
/** Время жизни сессии — 7 дней. */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7

/**
 * Секрет для подписи cookie. В production обязан быть задан через `AUTH_SECRET`,
 * в dev/test используется предсказуемое значение, чтобы приложение запускалось без настройки.
 */
const DEV_AUTH_SECRET = 'study-buddy-dev-insecure-secret'

const ROLES_LIST: readonly string[] = Object.values(ROLES)

export interface SessionPayload {
    userId: string
    role: Role
    /** Unix-время истечения сессии, секунды. */
    exp: number
}

export function getAuthSecret(): string {
    const secret = process.env.AUTH_SECRET
    if (secret && secret.length >= 16) return secret
    if (process.env.NODE_ENV === 'production') {
        throw new Error('AUTH_SECRET не настроен: задайте переменную окружения длиной не менее 16 символов')
    }
    return DEV_AUTH_SECRET
}

function signBody(body: string, secret: string): string {
    return createHmac('sha256', secret).update(body).digest('base64url')
}

/** Подписывает payload и возвращает значение для cookie: `base64url(payload).hmac`. */
export function signSession(
    payload: SessionPayload,
    secret: string = getAuthSecret()
): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
    return `${body}.${signBody(body, secret)}`
}

/**
 * Проверяет подпись и срок жизни cookie. Возвращает `null` при любой проблеме:
 * неверный формат, подделка, истёкший срок, неизвестная роль.
 */
export function verifySessionToken(
    token: string | undefined | null,
    secret?: string
): SessionPayload | null {
    // Сначала проверяем наличие токена: без него разбирать нечего и секрет не нужен.
    // Это критично для production без `AUTH_SECRET`, где `getAuthSecret()` бросает исключение,
    // а публичные страницы (/login, /register) не должны падать с 500.
    if (!token) return null

    let resolvedSecret: string
    try {
        resolvedSecret = secret ?? getAuthSecret()
    } catch {
        // Секрет для проверки подписи недоступен (production без `AUTH_SECRET`).
        // Считаем сессию недействительной вместо падения страницы.
        return null
    }

    const separator = token.lastIndexOf('.')
    if (separator <= 0 || separator === token.length - 1) return null

    const body = token.slice(0, separator)
    const signature = token.slice(separator + 1)
    const expected = signBody(body, resolvedSecret)

    const providedBuffer = Buffer.from(signature)
    const expectedBuffer = Buffer.from(expected)
    if (providedBuffer.length !== expectedBuffer.length) return null
    if (!timingSafeEqual(providedBuffer, expectedBuffer)) return null

    try {
        const parsed: unknown = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
        if (typeof parsed !== 'object' || parsed === null) return null

        const { userId, role, exp } = parsed as Partial<SessionPayload>
        if (typeof userId !== 'string' || userId.length === 0) return null
        if (typeof role !== 'string' || !ROLES_LIST.includes(role)) return null
        if (typeof exp !== 'number' || !Number.isFinite(exp)) return null
        if (exp <= Math.floor(Date.now() / 1000)) return null

        return { userId, role: role as Role, exp }
    } catch {
        return null
    }
}
