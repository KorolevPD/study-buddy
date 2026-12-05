import type { TokenUsage } from './usage'

/** Поддерживаемые провайдеры ИИ. */
export const AI_PROVIDER_NAMES = ['gigachat', 'routerai'] as const

export type AIProviderName = (typeof AI_PROVIDER_NAMES)[number]

/** Провайдер по умолчанию — GigaChat (стартовый провайдер проекта). */
export const DEFAULT_AI_PROVIDER: AIProviderName = 'gigachat'

export type AIRole = 'system' | 'user' | 'assistant'

export interface AIMessage {
    role: AIRole
    content: string
}

export interface AIChatRequest {
    messages: readonly AIMessage[]
    /** Переопределяет температуру провайдера по умолчанию. */
    temperature?: number
    /** Максимум токенов ответа. */
    maxTokens?: number
    /** Отмена запроса вызывающим кодом. */
    signal?: AbortSignal
}

export interface AIChatResult {
    /** Текст ответа модели. */
    text: string
    /** Провайдер, который фактически выполнил запрос. */
    provider: AIProviderName
    /** Модель, использованная провайдером. */
    model: string
    /** Токены запроса и ответа; `estimated`, если провайдер не отдал usage. */
    usage: TokenUsage
    /** Итог для записи в `AIMessage.tokensUsed`. */
    tokensUsed: number
}

/**
 * Единый интерфейс провайдера. UI, Server Actions и БД работают только с ним
 * и не знают, GigaChat или RouterAI выбран в `AI_PROVIDER`.
 */
export interface AIProvider {
    readonly name: AIProviderName
    readonly model: string
    chat(request: AIChatRequest): Promise<AIChatResult>
}

/** Ошибка конфигурации: неизвестный провайдер, отсутствие ключей, битый URL. */
export class AIProviderConfigError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'AIProviderConfigError'
    }
}

/** Ошибка внешнего запроса к провайдеру без ключей, заголовков и stack trace. */
export class AIProviderRequestError extends Error {
    readonly provider: AIProviderName
    readonly status?: number

    constructor(
        message: string,
        params: { provider: AIProviderName; status?: number; cause?: unknown }
    ) {
        super(message, params.cause === undefined ? undefined : { cause: params.cause })
        this.name = 'AIProviderRequestError'
        this.provider = params.provider
        this.status = params.status
    }
}

/** Проверяет, что в запросе есть хотя бы одно сообщение с непустым текстом. */
export function assertChatRequest(request: AIChatRequest): void {
    if (!Array.isArray(request.messages) || request.messages.length === 0) {
        throw new AIProviderConfigError('Запрос к ИИ должен содержать хотя бы одно сообщение')
    }

    for (const message of request.messages) {
        if (!message || typeof message.content !== 'string' || message.content.trim().length === 0) {
            throw new AIProviderConfigError('Сообщение для ИИ не может быть пустым')
        }
    }
}
