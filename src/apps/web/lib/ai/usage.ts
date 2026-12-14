/**
 * Учёт токенов ИИ-помощника.
 *
 * Провайдеры возвращают usage в OpenAI-совместимом формате, но GigaChat может
 * не прислать его в ответе (например, при потоковой генерации). В этом случае
 * используем детерминированную оценку: `ceil(количество символов / 3.5)`.
 */

/** Сколько символов в среднем приходится на один токен при fallback-оценке. */
export const TOKEN_FALLBACK_CHARS_PER_TOKEN = 3.5

/**
 * Грубая оценка токенов одного изображения, если провайдер не вернул `usage`.
 * Для vision-запросов основной источник — `usage` провайдера; эта константа
 * не даёт дневному лимиту занизиться до нуля при сбое учёта.
 */
export const VISION_IMAGE_FALLBACK_TOKENS = 765

export interface TokenUsage {
    /** Токены системного промпта и истории, если провайдер их вернул. */
    promptTokens: number
    /** Токены ответа модели. */
    completionTokens: number
    /** Итог, который пишется в `AIMessage.tokensUsed`. */
    totalTokens: number
    /** `true`, если провайдер не отдал usage и сработала оценка по символам. */
    estimated: boolean
}

/** Запись usage из ответа провайдера; поля необязательные и недоверенные. */
export type RawProviderUsage = Record<string, unknown> | null | undefined

/** Количество символов в тексте. */
export function countCharacters(text: string): number {
    return text.length
}

/** Fallback-оценка токенов одного текста: `ceil(chars / 3.5)`. */
export function estimateTokens(text: string): number {
    return Math.ceil(countCharacters(text) / TOKEN_FALLBACK_CHARS_PER_TOKEN)
}

/** Fallback-оценка токенов набора текстов: считаем суммарные символы, затем делим. */
export function estimateTokensForTexts(texts: Iterable<string>): number {
    let characters = 0
    for (const text of texts) {
        characters += countCharacters(text)
    }
    return Math.ceil(characters / TOKEN_FALLBACK_CHARS_PER_TOKEN)
}

function toNonNegativeNumber(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

/**
 * Приводит usage провайдера к единому виду. Если провайдер не отдал ни одного
 * положительного значения, считает токены по символам запроса и ответа.
 */
export function resolveTokenUsage(params: {
    /** Тексты, ушедшие в провайдер: системный промпт, история, сообщение пользователя. */
    promptTexts: readonly string[]
    /** Текст ответа модели. */
    completionText: string
    /** Сырой usage из ответа провайдера. */
    usage?: RawProviderUsage
    /** Количество изображений в запросе: учитывается только в fallback-оценке. */
    imageCount?: number
}): TokenUsage {
    const { promptTexts, completionText, usage, imageCount = 0 } = params

    const promptTokens = toNonNegativeNumber(usage?.prompt_tokens)
    const completionTokens = toNonNegativeNumber(usage?.completion_tokens)
    const totalTokens = toNonNegativeNumber(usage?.total_tokens)

    const providerTotal =
        totalTokens ?? (promptTokens !== undefined || completionTokens !== undefined
            ? (promptTokens ?? 0) + (completionTokens ?? 0)
            : undefined)

    if (providerTotal !== undefined && providerTotal > 0) {
        return {
            promptTokens: promptTokens ?? 0,
            completionTokens: completionTokens ?? 0,
            totalTokens: providerTotal,
            estimated: false,
        }
    }

    const imageTokens = imageCount * VISION_IMAGE_FALLBACK_TOKENS

    return {
        promptTokens: estimateTokensForTexts(promptTexts) + imageTokens,
        completionTokens: estimateTokens(completionText),
        totalTokens: estimateTokensForTexts([...promptTexts, completionText]) + imageTokens,
        estimated: true,
    }
}
