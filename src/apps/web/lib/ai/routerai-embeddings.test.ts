import { describe, expect, it, vi } from 'vitest'
import { AIProviderConfigError, AIProviderRequestError } from './provider-types'
import { ROUTERAI_DEFAULT_BASE_URL } from './routerai'
import {
    createRouterAIEmbedder,
    ROUTERAI_DEFAULT_EMBEDDINGS_MODEL,
} from './routerai-embeddings'

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

describe('RouterAI-эмбеддинги', () => {
    it('должен отправлять POST /embeddings с Bearer-ключом и возвращать векторы по порядку', async () => {
        // Дано: RouterAI отвечает векторами в обратном порядке индексов
        const fetchMock = vi.fn().mockResolvedValueOnce(
            jsonResponse({
                data: [
                    { index: 1, embedding: [0.3, 0.4] },
                    { index: 0, embedding: [0.1, 0.2] },
                ],
            })
        )
        const embedder = createRouterAIEmbedder({
            apiKey: 'router-secret',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: получаем векторы для двух текстов
        const vectors = await embedder.embed(['Первый', 'Второй'])

        // Тогда: запрос ушёл на OpenAI-совместимый endpoint с ключом и моделью
        expect(fetchMock).toHaveBeenCalledTimes(1)
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
        expect(url).toBe(`${ROUTERAI_DEFAULT_BASE_URL}/embeddings`)
        expect((init.headers as Record<string, string>).Authorization).toBe(
            'Bearer router-secret'
        )
        expect(JSON.parse(String(init.body))).toEqual({
            model: ROUTERAI_DEFAULT_EMBEDDINGS_MODEL,
            input: ['Первый', 'Второй'],
        })

        // Тогда: векторы возвращены в порядке исходных текстов
        expect(vectors).toEqual([
            [0.1, 0.2],
            [0.3, 0.4],
        ])
        expect(embedder.name).toBe('routerai')
        expect(embedder.model).toBe('baai/bge-m3')
    })

    it('должен использовать заданные baseUrl и модель, убирая слеш в конце baseUrl', async () => {
        // Дано: переопределённые URL и модель эмбеддингов
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ data: [{ index: 0, embedding: [1] }] }))
        const embedder = createRouterAIEmbedder({
            apiKey: 'router-key',
            baseUrl: 'https://example.test/api/v1/',
            model: 'qwen/qwen3-embedding-8b',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем текст
        await embedder.embed(['Текст'])

        // Тогда: запрос ушёл по нормализованному адресу с выбранной моделью
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
        expect(url).toBe('https://example.test/api/v1/embeddings')
        expect(JSON.parse(String(init.body))).toEqual({
            model: 'qwen/qwen3-embedding-8b',
            input: ['Текст'],
        })
    })

    it('должен требовать ключ RouterAI и корректный URL', () => {
        // Дано: ключа нет или URL недопустимой схемы
        // Когда/Тогда: понятная ошибка конфигурации
        expect(() => createRouterAIEmbedder({})).toThrow(AIProviderConfigError)
        expect(() => createRouterAIEmbedder({})).toThrow(/ROUTERAI_API_KEY/)
        expect(() =>
            createRouterAIEmbedder({ apiKey: 'key', baseUrl: 'ftp://example.test' })
        ).toThrow(/ROUTERAI_BASE_URL/)
    })

    it('должен возвращать пустой массив без запроса для пустого списка текстов', async () => {
        // Дано: валидный эмбеддер
        const fetchMock = vi.fn()
        const embedder = createRouterAIEmbedder({
            apiKey: 'router-key',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: текстов нет
        const vectors = await embedder.embed([])

        // Тогда: сеть не вызывается
        expect(vectors).toEqual([])
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('должен очищать ключ в ошибке провайдера и сохранять статус', async () => {
        // Дано: RouterAI отвечает 402 и эхом повторяет ключ
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                new Response('Payment Required for router-secret', { status: 402 })
            )
        const embedder = createRouterAIEmbedder({
            apiKey: 'router-secret',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда/Тогда: ошибка без секрета, с HTTP-статусом
        const promise = embedder.embed(['Текст'])
        await expect(promise).rejects.toThrow(/RouterAI embeddings вернул 402/)
        await expect(promise).rejects.not.toThrow(/router-secret/)
        await expect(promise).rejects.toMatchObject<Partial<AIProviderRequestError>>({
            provider: 'routerai',
            status: 402,
        })
    })

    it('должен отклонять ответ с неверным числом векторов', async () => {
        // Дано: в ответе один вектор на два текста
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ data: [{ index: 0, embedding: [0.1] }] }))
        const embedder = createRouterAIEmbedder({
            apiKey: 'router-key',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда/Тогда: разбор ответа падает с понятной ошибкой
        await expect(embedder.embed(['Первый', 'Второй'])).rejects.toThrow(
            /RouterAI embeddings вернул 1 векторов вместо 2/
        )
    })
})
