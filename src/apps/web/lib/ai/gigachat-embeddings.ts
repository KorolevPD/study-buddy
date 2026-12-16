import {
    AIProviderConfigError,
    AIProviderRequestError,
    type AIEmbedder,
} from './provider-types'
import {
    createGigaChatConnection,
    type GigaChatAuthConfig,
} from './gigachat-auth'
import { performFetch, readErrorBody, readJson } from './http'

/** Модель эмбеддингов GigaChat по умолчанию. */
export const GIGACHAT_DEFAULT_EMBEDDINGS_MODEL = 'Embeddings'

export interface GigaChatEmbedderConfig extends GigaChatAuthConfig {
    model?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

/**
 * Разбирает ответ `POST /v1/embeddings` GigaChat/OpenAI-совместимого формата:
 * `{ data: [{ embedding: number[], index }] }`. Возвращает векторы в порядке
 * исходных текстов, чтобы не зависеть от порядка элементов в ответе.
 */
export function parseEmbeddingsPayload(payload: unknown, expectedCount: number): number[][] {
    if (!isRecord(payload) || !Array.isArray(payload.data)) {
        throw new AIProviderRequestError('GigaChat embeddings вернул ответ без data', {
            provider: 'gigachat',
        })
    }

    if (payload.data.length !== expectedCount) {
        throw new AIProviderRequestError(
            `GigaChat embeddings вернул ${payload.data.length} векторов вместо ${expectedCount}`,
            { provider: 'gigachat' }
        )
    }

    const parsed = payload.data.map((item, position) => {
        if (!isRecord(item)) {
            throw new AIProviderRequestError('GigaChat embeddings вернул некорректный элемент', {
                provider: 'gigachat',
            })
        }

        const embedding = item.embedding
        if (
            !Array.isArray(embedding) ||
            embedding.length === 0 ||
            !embedding.every((value) => typeof value === 'number' && Number.isFinite(value))
        ) {
            throw new AIProviderRequestError('GigaChat embeddings вернул некорректный вектор', {
                provider: 'gigachat',
            })
        }

        const index = typeof item.index === 'number' ? item.index : position
        return { index, embedding: embedding as number[] }
    })

    parsed.sort((a, b) => a.index - b.index)
    return parsed.map((item) => item.embedding)
}

/**
 * Адаптер эмбеддингов GigaChat на `fetch`: тот же OAuth, что у чата, и
 * OpenAI-совместимый `POST /v1/embeddings`. Ключи и токены не попадают в
 * сообщения об ошибках (очистка в `performFetch`/`readErrorBody`).
 */
export function createGigaChatEmbedder(config: GigaChatEmbedderConfig = {}): AIEmbedder {
    const { baseUrl, fetchImpl, secrets, getAccessToken } = createGigaChatConnection(config)
    const model = config.model?.trim() || GIGACHAT_DEFAULT_EMBEDDINGS_MODEL

    async function sendEmbeddings(
        texts: readonly string[],
        accessToken: string,
        signal?: AbortSignal
    ): Promise<Response> {
        return performFetch(
            fetchImpl,
            `${baseUrl}/v1/embeddings`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify({ model, input: texts }),
                signal,
            },
            'gigachat',
            [...secrets, accessToken]
        )
    }

    return {
        name: 'gigachat',
        model,
        async embed(texts: readonly string[], options = {}): Promise<number[][]> {
            if (texts.length === 0) return []

            if (texts.some((text) => typeof text !== 'string' || text.trim().length === 0)) {
                throw new AIProviderConfigError(
                    'Текст для эмбеддингов не может быть пустым'
                )
            }

            let accessToken = await getAccessToken()
            let response = await sendEmbeddings(texts, accessToken, options.signal)

            // Токен мог истечь между кешем и вызовом — обновляем один раз.
            if (response.status === 401) {
                accessToken = await getAccessToken(true)
                response = await sendEmbeddings(texts, accessToken, options.signal)
            }

            if (!response.ok) {
                const body = await readErrorBody(response, [...secrets, accessToken])
                throw new AIProviderRequestError(
                    `GigaChat embeddings вернул ${response.status}${body ? `: ${body}` : ''}`,
                    { provider: 'gigachat', status: response.status }
                )
            }

            return parseEmbeddingsPayload(await readJson(response, 'gigachat'), texts.length)
        },
    }
}
