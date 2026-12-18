import {
    AIProviderConfigError,
    AIProviderRequestError,
    type AIEmbedder,
} from './provider-types'
import { parseOpenAIEmbeddingsPayload } from './embeddings'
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

/**
 * Разбирает ответ `POST /v1/embeddings` GigaChat в OpenAI-совместимом формате.
 * Оставлено отдельной обёрткой для GigaChat-специфичных сообщений об ошибках.
 */
export function parseEmbeddingsPayload(payload: unknown, expectedCount: number): number[][] {
    return parseOpenAIEmbeddingsPayload(payload, expectedCount, {
        provider: 'gigachat',
        label: 'GigaChat embeddings',
    })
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
