import { AIProviderRequestError, type AIProviderName } from './provider-types'
import type { RawProviderUsage } from './usage'

/**
 * Выполняет внешний запрос и превращает сетевые сбои в ошибку провайдера,
 * чтобы наружу не уходили сырые исключения `fetch` со stack trace.
 */
export async function performFetch(
    fetchImpl: typeof fetch,
    input: string,
    init: RequestInit,
    provider: AIProviderName,
    secrets: readonly string[] = []
): Promise<Response> {
    try {
        return await fetchImpl(input, init)
    } catch (cause) {
        const reason = cause instanceof Error ? cause.message : 'неизвестная ошибка'
        throw new AIProviderRequestError(
            `${provider}: не удалось выполнить запрос — ${sanitizeProviderError(reason, secrets)}`,
            { provider, cause }
        )
    }
}

/** Предел длины тела ошибки провайдера в сообщении — без stack trace и лишнего шума. */
const MAX_ERROR_BODY_LENGTH = 300

/**
 * Убирает из текста ошибки секреты и заголовки авторизации, чтобы они не попали
 * в логи, ответ пользователю или сообщение исключения.
 */
export function sanitizeProviderError(text: string, secrets: readonly string[] = []): string {
    let sanitized = text
    for (const secret of secrets) {
        if (secret) sanitized = sanitized.split(secret).join('[redacted]')
    }

    sanitized = sanitized
        .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
        .replace(/Basic\s+[A-Za-z0-9+/=]+/gi, 'Basic [redacted]')
        .replace(/\s+/g, ' ')
        .trim()

    return sanitized.length > MAX_ERROR_BODY_LENGTH
        ? `${sanitized.slice(0, MAX_ERROR_BODY_LENGTH)}…`
        : sanitized
}

/** Читает тело ответа и нормализует его для сообщения об ошибке. */
export async function readErrorBody(response: Response, secrets: readonly string[] = []): Promise<string> {
    try {
        return sanitizeProviderError(await response.text(), secrets)
    } catch {
        return ''
    }
}

/**
 * Разбирает JSON-ответ провайдера. Невалидный JSON не должен превращаться в
 * необработанное исключение и не должен раскрывать тело ответа целиком.
 */
export async function readJson(response: Response, provider: AIProviderName): Promise<unknown> {
    try {
        return await response.json()
    } catch (cause) {
        throw new AIProviderRequestError('Провайдер вернул некорректный JSON', {
            provider,
            cause,
        })
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

export interface OpenAICompatiblePayload {
    text: string
    model: string
    usage: RawProviderUsage
}

/**
 * Извлекает текст ответа и usage из OpenAI-совместимого ответа
 * `POST /chat/completions`, который используют и RouterAI, и GigaChat.
 */
export function extractOpenAICompatiblePayload(
    payload: unknown,
    fallbackModel: string,
    provider: AIProviderName
): OpenAICompatiblePayload {
    if (!isRecord(payload)) {
        throw new AIProviderRequestError('Провайдер вернул пустой ответ', { provider })
    }

    const choices = payload.choices
    if (!Array.isArray(choices) || choices.length === 0) {
        throw new AIProviderRequestError('Провайдер вернул ответ без choices', { provider })
    }

    const firstChoice: unknown = choices[0]
    if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) {
        throw new AIProviderRequestError('Провайдер вернул ответ без message', { provider })
    }

    const content = firstChoice.message.content
    if (typeof content !== 'string') {
        throw new AIProviderRequestError('Провайдер вернул ответ без текста', { provider })
    }

    const model = typeof payload.model === 'string' && payload.model.length > 0
        ? payload.model
        : fallbackModel

    return {
        text: content,
        model,
        usage: isRecord(payload.usage) ? payload.usage : undefined,
    }
}
