import {
    AIProviderConfigError,
    AIProviderRequestError,
    type AIEmbedder,
} from './provider-types'
import { parseOpenAIEmbeddingsPayload } from './embeddings'
import { performFetch, readErrorBody, readJson } from './http'
import { ROUTERAI_DEFAULT_BASE_URL } from './routerai'

/**
 * Недорогая мультиязычная модель эмбеддингов RouterAI (русский язык,
 * контекст 8192 токена, 1024 измерения) — подходит для фрагментов RAG.
 */
export const ROUTERAI_DEFAULT_EMBEDDINGS_MODEL = 'baai/bge-m3'

export interface RouterAIEmbedderConfig {
    apiKey?: string
    baseUrl?: string
    model?: string
    /** Подмена fetch в тестах. */
    fetchImpl?: typeof fetch
}

function normalizeUrl(value: string): string {
    try {
        const url = new URL(value)
        if (url.protocol !== 'https:' && url.protocol !== 'http:') {
            throw new Error('unsupported protocol')
        }
        return url.toString().replace(/\/$/, '')
    } catch {
        throw new AIProviderConfigError('ROUTERAI_BASE_URL должен быть корректным URL')
    }
}

/**
 * Адаптер эмбеддингов RouterAI: OpenAI-совместимый `POST /embeddings` с
 * Bearer-ключом. Ключ и заголовок авторизации не попадают в сообщения об
 * ошибках (очистка в `performFetch`/`readErrorBody`).
 */
export function createRouterAIEmbedder(config: RouterAIEmbedderConfig = {}): AIEmbedder {
    const apiKey = config.apiKey?.trim()
    if (!apiKey) {
        throw new AIProviderConfigError('Для RouterAI задайте ROUTERAI_API_KEY')
    }

    const baseUrl = normalizeUrl(config.baseUrl?.trim() || ROUTERAI_DEFAULT_BASE_URL)
    const model = config.model?.trim() || ROUTERAI_DEFAULT_EMBEDDINGS_MODEL
    const fetchImpl = config.fetchImpl ?? fetch
    const secrets = [apiKey]

    return {
        name: 'routerai',
        model,
        async embed(texts: readonly string[], options = {}): Promise<number[][]> {
            if (texts.length === 0) return []

            if (texts.some((text) => typeof text !== 'string' || text.trim().length === 0)) {
                throw new AIProviderConfigError(
                    'Текст для эмбеддингов не может быть пустым'
                )
            }

            const response = await performFetch(
                fetchImpl,
                `${baseUrl}/embeddings`,
                {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                    },
                    body: JSON.stringify({ model, input: texts }),
                    signal: options.signal,
                },
                'routerai',
                secrets
            )

            if (!response.ok) {
                const body = await readErrorBody(response, secrets)
                throw new AIProviderRequestError(
                    `RouterAI embeddings вернул ${response.status}${body ? `: ${body}` : ''}`,
                    { provider: 'routerai', status: response.status }
                )
            }

            return parseOpenAIEmbeddingsPayload(
                await readJson(response, 'routerai'),
                texts.length,
                { provider: 'routerai', label: 'RouterAI embeddings' }
            )
        },
    }
}
