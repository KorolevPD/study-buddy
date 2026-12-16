import { AIProviderRequestError, type AIProviderName } from './provider-types'

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

export interface OpenAIEmbeddingsParseOptions {
    provider: AIProviderName
    label: string
}

/**
 * Разбирает ответ `POST /embeddings` OpenAI-совместимого формата:
 * `{ data: [{ embedding: number[], index }] }`. Возвращает векторы в порядке
 * исходных текстов, чтобы не зависеть от порядка элементов в ответе.
 */
export function parseOpenAIEmbeddingsPayload(
    payload: unknown,
    expectedCount: number,
    options: OpenAIEmbeddingsParseOptions
): number[][] {
    const { provider, label } = options

    if (!isRecord(payload) || !Array.isArray(payload.data)) {
        throw new AIProviderRequestError(`${label} вернул ответ без data`, {
            provider,
        })
    }

    if (payload.data.length !== expectedCount) {
        throw new AIProviderRequestError(
            `${label} вернул ${payload.data.length} векторов вместо ${expectedCount}`,
            { provider }
        )
    }

    const parsed = payload.data.map((item, position) => {
        if (!isRecord(item)) {
            throw new AIProviderRequestError(`${label} вернул некорректный элемент`, {
                provider,
            })
        }

        const embedding = item.embedding
        if (
            !Array.isArray(embedding) ||
            embedding.length === 0 ||
            !embedding.every((value) => typeof value === 'number' && Number.isFinite(value))
        ) {
            throw new AIProviderRequestError(`${label} вернул некорректный вектор`, {
                provider,
            })
        }

        const index = typeof item.index === 'number' ? item.index : position
        return { index, embedding: embedding as number[] }
    })

    parsed.sort((a, b) => a.index - b.index)
    return parsed.map((item) => item.embedding)
}
