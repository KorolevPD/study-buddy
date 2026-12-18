import { randomUUID } from 'node:crypto'
import { AIProviderConfigError, AIProviderRequestError } from './provider-types'
import { performFetch, readErrorBody, readJson } from './http'

/** Целевой адрес GigaChat API с миграцией 2026 года. */
export const GIGACHAT_DEFAULT_BASE_URL = 'https://api.giga.chat'
/** OAuth-эндпоинт GigaChat (токен живёт 30 минут). */
export const GIGACHAT_DEFAULT_OAUTH_URL =
    'https://ngw.devices.sberbank.ru:9443/api/v2/oauth'
export const GIGACHAT_DEFAULT_SCOPE = 'GIGACHAT_API_PERS'

/** Токен обновляем чуть раньше срока, чтобы не ловить 401 на границе. */
const TOKEN_EXPIRY_SAFETY_MS = 60_000

/** Общие параметры подключения к GigaChat для чата и эмбеддингов. */
export interface GigaChatAuthConfig {
    /** Client ID из личного кабинета GigaChat API. */
    clientId?: string
    /** Client Secret из личного кабинета GigaChat API. */
    clientSecret?: string
    /** Готовый Base64-ключ авторизации; приоритетнее пары clientId/clientSecret. */
    authKey?: string
    /** Scope OAuth: GIGACHAT_API_PERS, GIGACHAT_API_B2B или GIGACHAT_API_CORP. */
    scope?: string
    baseUrl?: string
    oauthUrl?: string
    /** Подмена fetch в тестах. */
    fetchImpl?: typeof fetch
    /** Текущее время в миллисекундах; подмена в тестах кеша токена. */
    now?: () => number
}

interface CachedAccessToken {
    accessToken: string
    expiresAtMs: number
}

interface GigaChatTokenResponse {
    access_token?: unknown
    expires_at?: unknown
}

/** Проверяет и нормализует URL GigaChat; ошибка не раскрывает ключи. */
export function normalizeGigaChatUrl(value: string, name: string): string {
    try {
        const url = new URL(value)
        if (url.protocol !== 'https:' && url.protocol !== 'http:') {
            throw new Error('unsupported protocol')
        }
        return url.toString().replace(/\/$/, '')
    } catch {
        throw new AIProviderConfigError(`${name} должен быть корректным URL`)
    }
}

function buildAuthKey(config: GigaChatAuthConfig): string {
    if (config.authKey && config.authKey.trim().length > 0) {
        return config.authKey.trim()
    }

    const clientId = config.clientId?.trim()
    const clientSecret = config.clientSecret?.trim()
    if (!clientId || !clientSecret) {
        throw new AIProviderConfigError(
            'Для GigaChat задайте GIGACHAT_CLIENT_ID и GIGACHAT_CLIENT_SECRET (или GIGACHAT_AUTH_KEY)'
        )
    }

    return Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')
}

export interface GigaChatConnection {
    baseUrl: string
    fetchImpl: typeof fetch
    /** Секреты для очистки сообщений об ошибках. */
    secrets: string[]
    getAccessToken(forceRefresh?: boolean): Promise<string>
}

/**
 * Создаёт подключение к GigaChat: нормализует URL, проверяет ключи и кеширует
 * OAuth-токен. Используется и чат-адаптером, и адаптером эмбеддингов, чтобы
 * оба ходили в один API под одним токеном.
 */
export function createGigaChatConnection(config: GigaChatAuthConfig = {}): GigaChatConnection {
    const authKey = buildAuthKey(config)
    const scope = config.scope?.trim() || GIGACHAT_DEFAULT_SCOPE
    const baseUrl = normalizeGigaChatUrl(
        config.baseUrl?.trim() || GIGACHAT_DEFAULT_BASE_URL,
        'GIGACHAT_BASE_URL'
    )
    const oauthUrl = normalizeGigaChatUrl(
        config.oauthUrl?.trim() || GIGACHAT_DEFAULT_OAUTH_URL,
        'GIGACHAT_OAUTH_URL'
    )
    const fetchImpl = config.fetchImpl ?? fetch
    const now = config.now ?? Date.now
    const secrets = [authKey, config.clientSecret ?? '']

    let cachedToken: CachedAccessToken | undefined

    async function requestAccessToken(): Promise<CachedAccessToken> {
        const response = await performFetch(
            fetchImpl,
            oauthUrl,
            {
                method: 'POST',
                headers: {
                    Authorization: `Basic ${authKey}`,
                    RqUID: randomUUID(),
                    'Content-Type': 'application/x-www-form-urlencoded',
                    Accept: 'application/json',
                },
                body: new URLSearchParams({ scope }).toString(),
            },
            'gigachat',
            secrets
        )

        if (!response.ok) {
            const body = await readErrorBody(response, secrets)
            throw new AIProviderRequestError(
                `GigaChat OAuth вернул ${response.status}${body ? `: ${body}` : ''}`,
                { provider: 'gigachat', status: response.status }
            )
        }

        const payload = (await readJson(response, 'gigachat')) as GigaChatTokenResponse
        const accessToken = payload.access_token
        const expiresAt = payload.expires_at

        if (typeof accessToken !== 'string' || accessToken.length === 0) {
            throw new AIProviderRequestError('GigaChat OAuth не вернул access_token', {
                provider: 'gigachat',
            })
        }
        if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= 0) {
            throw new AIProviderRequestError('GigaChat OAuth не вернул expires_at', {
                provider: 'gigachat',
            })
        }

        return { accessToken, expiresAtMs: expiresAt * 1000 }
    }

    async function getAccessToken(forceRefresh = false): Promise<string> {
        if (
            !forceRefresh &&
            cachedToken &&
            cachedToken.expiresAtMs - TOKEN_EXPIRY_SAFETY_MS > now()
        ) {
            return cachedToken.accessToken
        }

        cachedToken = await requestAccessToken()
        return cachedToken.accessToken
    }

    return { baseUrl, fetchImpl, secrets, getAccessToken }
}
