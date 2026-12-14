import { randomUUID } from 'node:crypto'
import {
    AIProviderConfigError,
    AIProviderRequestError,
    assertChatRequest,
    countRequestImages,
    getMessageText,
    hasImageParts,
    toOpenAIMessage,
    type AIChatRequest,
    type AIChatResult,
    type AIProvider,
} from './provider-types'
import {
    extractOpenAICompatiblePayload,
    performFetch,
    readErrorBody,
    readJson,
    sanitizeProviderError,
} from './http'
import { resolveTokenUsage } from './usage'

/** Целевой адрес GigaChat API с миграцией 2026 года. */
export const GIGACHAT_DEFAULT_BASE_URL = 'https://api.giga.chat'
/** OAuth-эндпоинт GigaChat (токен живёт 30 минут). */
export const GIGACHAT_DEFAULT_OAUTH_URL = 'https://ngw.devices.sberbank.ru:9443/api/v2/oauth'
export const GIGACHAT_DEFAULT_SCOPE = 'GIGACHAT_API_PERS'
export const GIGACHAT_DEFAULT_MODEL = 'GigaChat'
/** Токен обновляем чуть раньше срока, чтобы не ловить 401 на границе. */
const TOKEN_EXPIRY_SAFETY_MS = 60_000

export interface GigaChatConfig {
    /** Client ID из личного кабинета GigaChat API. */
    clientId?: string
    /** Client Secret из личного кабинета GigaChat API. */
    clientSecret?: string
    /** Готовый Base64-ключ авторизации; приоритетнее пары clientId/clientSecret. */
    authKey?: string
    /** Scope OAuth: GIGACHAT_API_PERS, GIGACHAT_API_B2B или GIGACHAT_API_CORP. */
    scope?: string
    model?: string
    baseUrl?: string
    oauthUrl?: string
    temperature?: number
    maxTokens?: number
    /** Подмена fetch в тестах. */
    fetchImpl?: typeof fetch
    /** Текущее время в миллисекундах; подмена в тестах кеша токена. */
    now?: () => number
}

interface CachedAccessToken {
    accessToken: string
    expiresAtMs: number
}

function normalizeUrl(value: string, name: string): string {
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

function buildAuthKey(config: GigaChatConfig): string {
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

interface GigaChatTokenResponse {
    access_token?: unknown
    expires_at?: unknown
}

/**
 * Собственный адаптер GigaChat на `fetch`: OAuth `client_id`/`client_secret`,
 * Bearer-токен и OpenAI-совместимый `POST /v1/chat/completions`.
 *
 * Российский корневой сертификат подключается на уровне процесса:
 * `NODE_EXTRA_CA_CERTS=/path/to/russian_trusted_root_ca.pem`.
 */
export function createGigaChatProvider(config: GigaChatConfig = {}): AIProvider {
    const authKey = buildAuthKey(config)
    const scope = (config.scope?.trim() || GIGACHAT_DEFAULT_SCOPE)
    const model = (config.model?.trim() || GIGACHAT_DEFAULT_MODEL)
    const baseUrl = normalizeUrl(
        config.baseUrl?.trim() || GIGACHAT_DEFAULT_BASE_URL,
        'GIGACHAT_BASE_URL'
    )
    const oauthUrl = normalizeUrl(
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

    async function sendChat(request: AIChatRequest, accessToken: string): Promise<Response> {
        const body: Record<string, unknown> = {
            model,
            messages: request.messages.map(toOpenAIMessage),
            temperature: request.temperature ?? config.temperature ?? 0.3,
            stream: false,
        }
        const maxTokens = request.maxTokens ?? config.maxTokens
        if (maxTokens !== undefined) body.max_tokens = maxTokens

        return performFetch(
            fetchImpl,
            `${baseUrl}/v1/chat/completions`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify(body),
                signal: request.signal,
            },
            'gigachat',
            secrets
        )
    }

    return {
        name: 'gigachat',
        model,
        // GigaChat не поддерживает изображения в рамках Issue #59.
        supportsVision: false,
        async chat(request: AIChatRequest): Promise<AIChatResult> {
            assertChatRequest(request)

            if (request.messages.some(hasImageParts)) {
                throw new AIProviderConfigError(
                    'GigaChat не поддерживает изображения. Для работы с изображениями выберите провайдера RouterAI (AI_PROVIDER=routerai).'
                )
            }

            let accessToken = await getAccessToken()
            let response = await sendChat(request, accessToken)

            // Токен мог истечь между кешем и вызовом — обновляем один раз.
            if (response.status === 401) {
                accessToken = await getAccessToken(true)
                response = await sendChat(request, accessToken)
            }

            if (!response.ok) {
                const body = await readErrorBody(response, secrets)
                throw new AIProviderRequestError(
                    `GigaChat вернул ${response.status}${body ? `: ${body}` : ''}`,
                    { provider: 'gigachat', status: response.status }
                )
            }

            const payload = extractOpenAICompatiblePayload(
                await readJson(response, 'gigachat'),
                model,
                'gigachat'
            )
            const usage = resolveTokenUsage({
                promptTexts: request.messages.map(getMessageText),
                completionText: payload.text,
                usage: payload.usage,
                imageCount: countRequestImages(request.messages),
            })

            return {
                text: payload.text,
                provider: 'gigachat',
                model: payload.model,
                usage,
                tokensUsed: usage.totalTokens,
            }
        },
    }
}

/** Очищает текст ошибки от ключей; экспортируется для проверок и логов. */
export function sanitizeGigaChatError(text: string, secrets: readonly string[] = []): string {
    return sanitizeProviderError(text, secrets)
}
