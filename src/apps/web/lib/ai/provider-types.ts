import type { TokenUsage } from './usage'

/** Поддерживаемые провайдеры ИИ. */
export const AI_PROVIDER_NAMES = ['gigachat', 'routerai'] as const

export type AIProviderName = (typeof AI_PROVIDER_NAMES)[number]

/** Провайдер по умолчанию — GigaChat (стартовый провайдер проекта). */
export const DEFAULT_AI_PROVIDER: AIProviderName = 'gigachat'

export type AIRole = 'system' | 'user' | 'assistant'

/** Текстовая часть сообщения для провайдера. */
export interface AITextPart {
    type: 'text'
    text: string
}

/**
 * Изображение в сообщении (Issue #59). Байты передаются в base64: так их
 * ожидают OpenAI-совместимые vision-модели RouterAI.
 */
export interface AIImagePart {
    type: 'image'
    mimeType: string
    dataBase64: string
}

/** Части контента сообщения «текст/изображение». */
export type AIContentPart = AITextPart | AIImagePart

/**
 * Сообщение провайдеру. Строка — обычный текст (совместимо со старыми
 * вызовами), массив — сообщение с изображениями (vision).
 */
export interface AIMessage {
    role: AIRole
    content: string | readonly AIContentPart[]
}

/** Есть ли в сообщении хотя бы одно изображение. */
export function hasImageParts(message: AIMessage): boolean {
    return (
        Array.isArray(message.content) &&
        message.content.some((part) => part.type === 'image')
    )
}

/** Количество изображений в сообщении. */
export function countImageParts(message: AIMessage): number {
    if (!Array.isArray(message.content)) return 0
    return message.content.filter((part) => part.type === 'image').length
}

/** Текстовое содержимое сообщения без изображений. */
export function getMessageText(message: AIMessage): string {
    if (typeof message.content === 'string') return message.content
    return message.content
        .filter((part): part is AITextPart => part.type === 'text')
        .map((part) => part.text)
        .join('\n')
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
    /**
     * Поддерживает ли провайдер изображения (Issue #59).
     * GigaChat объявляет `false`: распознавание и чат с картинкой отклоняются
     * понятной ошибкой, текстовый режим продолжает работать.
     */
    readonly supportsVision: boolean
    chat(request: AIChatRequest): Promise<AIChatResult>
}

/**
 * Интерфейс эмбеддингов для RAG (Issue #69). Отдельный от `AIProvider`, потому
 * что векторный поиск использует GigaChat независимо от выбранного чат-провайдера.
 */
export interface AIEmbedder {
    readonly name: AIProviderName
    readonly model: string
    /** Возвращает векторы в порядке переданных текстов. */
    embed(texts: readonly string[], options?: { signal?: AbortSignal }): Promise<number[][]>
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

function isValidContentPart(part: AIContentPart): boolean {
    if (part.type === 'text') {
        return typeof part.text === 'string'
    }

    return (
        part.type === 'image' &&
        typeof part.mimeType === 'string' &&
        part.mimeType.length > 0 &&
        typeof part.dataBase64 === 'string' &&
        part.dataBase64.length > 0
    )
}

/**
 * Проверяет, что в запросе есть хотя бы одно сообщение с непустым текстом
 * или изображением. Сообщение «только изображение» допустимо (Issue #59).
 */
export function assertChatRequest(request: AIChatRequest): void {
    if (!Array.isArray(request.messages) || request.messages.length === 0) {
        throw new AIProviderConfigError('Запрос к ИИ должен содержать хотя бы одно сообщение')
    }

    for (const message of request.messages) {
        if (!message) {
            throw new AIProviderConfigError('Сообщение для ИИ не может быть пустым')
        }

        if (typeof message.content === 'string') {
            if (message.content.trim().length === 0) {
                throw new AIProviderConfigError('Сообщение для ИИ не может быть пустым')
            }
            continue
        }

        // После проверки строки выше TypeScript сужает тип до массива частей.
        const parts: readonly AIContentPart[] = message.content
        if (parts.length === 0) {
            throw new AIProviderConfigError('Сообщение для ИИ не может быть пустым')
        }

        if (!parts.every(isValidContentPart)) {
            throw new AIProviderConfigError('Некорректная часть сообщения для ИИ')
        }

        const hasText = parts.some(
            (part) => part.type === 'text' && part.text.trim().length > 0
        )
        const hasImage = parts.some((part) => part.type === 'image')
        if (!hasText && !hasImage) {
            throw new AIProviderConfigError('Сообщение для ИИ не может быть пустым')
        }
    }
}

/**
 * Сообщение в формате OpenAI-совместимых провайдеров: строка остаётся
 * строкой, части контента преобразуются в `text` и `image_url` с data-URL.
 */
export function toOpenAIMessage(message: AIMessage): {
    role: AIRole
    content: string | Array<Record<string, unknown>>
} {
    if (typeof message.content === 'string') {
        return { role: message.role, content: message.content }
    }

    return {
        role: message.role,
        content: message.content.map((part) =>
            part.type === 'text'
                ? { type: 'text', text: part.text }
                : {
                      type: 'image_url',
                      image_url: {
                          url: `data:${part.mimeType};base64,${part.dataBase64}`,
                      },
                  }
        ),
    }
}

/** Количество изображений во всём запросе — для учёта токенов vision. */
export function countRequestImages(messages: readonly AIMessage[]): number {
    return messages.reduce((total, message) => total + countImageParts(message), 0)
}
