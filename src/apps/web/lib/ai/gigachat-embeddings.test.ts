import { describe, expect, it, vi } from 'vitest'
import { AIProviderConfigError } from './provider-types'
import {
    createGigaChatEmbedder,
    GIGACHAT_DEFAULT_EMBEDDINGS_MODEL,
    parseEmbeddingsPayload,
} from './gigachat-embeddings'
import { GIGACHAT_DEFAULT_BASE_URL, GIGACHAT_DEFAULT_OAUTH_URL } from './gigachat-auth'

const NOW = 1_700_000_000_000
const EXPIRES_AT = Math.floor(NOW / 1000) + 1800

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

function credentials() {
    return { clientId: 'client-id', clientSecret: 'super-secret', now: () => NOW }
}

describe('GigaChat-эмбеддинги', () => {
    it('должен получать OAuth-токен и отправлять тексты в /v1/embeddings', async () => {
        // Дано: GigaChat отвечает токеном и векторами в обратном порядке индексов
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                jsonResponse({ access_token: 'token-1', expires_at: EXPIRES_AT })
            )
            .mockResolvedValueOnce(
                jsonResponse({
                    model: 'Embeddings',
                    data: [
                        { index: 1, embedding: [0.3, 0.4] },
                        { index: 0, embedding: [0.1, 0.2] },
                    ],
                })
            )

        const embedder = createGigaChatEmbedder({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: получаем векторы для двух текстов
        const vectors = await embedder.embed(['Первый', 'Второй'])

        // Тогда: OAuth вызван по контракту, запрос — на /v1/embeddings с моделью и input
        expect(fetchMock).toHaveBeenCalledTimes(2)
        const [oauthUrl] = fetchMock.mock.calls[0] as [string]
        expect(oauthUrl).toBe(GIGACHAT_DEFAULT_OAUTH_URL)

        const [embeddingsUrl, embeddingsInit] = fetchMock.mock.calls[1] as [
            string,
            RequestInit,
        ]
        expect(embeddingsUrl).toBe(`${GIGACHAT_DEFAULT_BASE_URL}/v1/embeddings`)
        expect((embeddingsInit.headers as Record<string, string>).Authorization).toBe(
            'Bearer token-1'
        )
        expect(JSON.parse(String(embeddingsInit.body))).toEqual({
            model: GIGACHAT_DEFAULT_EMBEDDINGS_MODEL,
            input: ['Первый', 'Второй'],
        })

        // Тогда: векторы возвращены в порядке исходных текстов
        expect(vectors).toEqual([
            [0.1, 0.2],
            [0.3, 0.4],
        ])
        expect(embedder.name).toBe('gigachat')
        expect(embedder.model).toBe(GIGACHAT_DEFAULT_EMBEDDINGS_MODEL)
    })

    it('должен требовать ключи GigaChat и не отправлять пустой запрос', () => {
        // Дано: ключей нет
        // Когда: создаём эмбеддер
        // Тогда: понятная ошибка конфигурации
        expect(() => createGigaChatEmbedder({})).toThrow(AIProviderConfigError)
    })

    it('должен возвращать пустой массив без запроса для пустого списка текстов', async () => {
        // Дано: эмбеддер с валидными ключами
        const fetchMock = vi.fn()
        const embedder = createGigaChatEmbedder({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: текстов нет
        const vectors = await embedder.embed([])

        // Тогда: сеть не вызывается
        expect(vectors).toEqual([])
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('должен очищать секреты в ошибке провайдера', async () => {
        // Дано: GigaChat отвечает ошибкой, в теле которой эхо секрета
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                jsonResponse({ access_token: 'token-1', expires_at: EXPIRES_AT })
            )
            .mockResolvedValueOnce(
                new Response('bad request for super-secret token-1', { status: 400 })
            )
        const embedder = createGigaChatEmbedder({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда/Тогда: ошибка без секретов
        const promise = embedder.embed(['Текст'])
        await expect(promise).rejects.toThrow(/GigaChat embeddings вернул 400/)
        await expect(promise).rejects.not.toThrow(/super-secret/)
        await expect(promise).rejects.not.toThrow(/token-1/)
    })

    it('должен отклонять ответ с неверным числом векторов', () => {
        // Дано: в ответе один вектор на два текста
        // Когда/Тогда: разбор ответа падает с понятной ошибкой
        expect(() =>
            parseEmbeddingsPayload({ data: [{ index: 0, embedding: [0.1] }] }, 2)
        ).toThrow(/1 векторов вместо 2/)
    })
})
