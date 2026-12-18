import { describe, expect, it, vi } from 'vitest'
import {
    AIProviderConfigError,
    createGigaChatProvider,
    createRouterAIProvider,
    parseAIProvider,
    resolveAIEmbedder,
    resolveAIProvider,
    resolveEmbeddingsProvider,
    ROUTERAI_DEFAULT_EMBEDDINGS_MODEL,
} from './provider'

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

describe('Выбор провайдера по AI_PROVIDER', () => {
    it('должен использовать GigaChat по умолчанию, если AI_PROVIDER не задан', () => {
        // Дано: AI_PROVIDER отсутствует
        // Когда: разбираем значение
        // Тогда: выбран GigaChat
        expect(parseAIProvider(undefined)).toBe('gigachat')
        expect(parseAIProvider('')).toBe('gigachat')
    })

    it('должен выбирать GigaChat и учитывать регистр и пробелы', () => {
        // Дано: AI_PROVIDER = " GiGaChat "
        // Когда: разбираем значение
        // Тогда: выбран GigaChat
        expect(parseAIProvider(' GiGaChat ')).toBe('gigachat')
    })

    it('должен выбирать RouterAI по AI_PROVIDER=routerai', () => {
        // Дано: валидные ключи RouterAI
        // Когда: создаём провайдера из окружения
        // Тогда: это RouterAI, а не GigaChat
        const provider = resolveAIProvider({
            AI_PROVIDER: 'routerai',
            ROUTERAI_API_KEY: 'router-key',
        })

        expect(provider.name).toBe('routerai')
        expect(provider.model).toBe('openai/gpt-4o-mini')
    })

    it('должен выбирать GigaChat по AI_PROVIDER=gigachat', () => {
        // Дано: готовый Base64-ключ GigaChat
        // Когда: создаём провайдера из окружения
        // Тогда: это GigaChat
        const provider = resolveAIProvider({
            AI_PROVIDER: 'gigachat',
            GIGACHAT_AUTH_KEY: 'base64-key',
        })

        expect(provider.name).toBe('gigachat')
        expect(provider.model).toBe('GigaChat')
    })

    it('должен выбрасывать понятную ошибку при неизвестном AI_PROVIDER', () => {
        // Дано: AI_PROVIDER = "openai"
        // Когда: создаём провайдера
        // Тогда: ошибка конфигурации с допустимыми значениями
        expect(() => resolveAIProvider({ AI_PROVIDER: 'openai' })).toThrowError(
            /Неизвестный AI_PROVIDER: "openai"/
        )
        expect(() => resolveAIProvider({ AI_PROVIDER: 'openai' })).toThrow(
            AIProviderConfigError
        )
        expect(() => resolveAIProvider({ AI_PROVIDER: 'openai' })).toThrow(/gigachat, routerai/)
    })

    it('должен требовать ключи для выбранного провайдера', () => {
        // Дано: провайдер выбран, но ключей нет
        // Когда: создаём провайдера
        // Тогда: ошибка конфигурации, а не запрос с пустым токеном
        expect(() => resolveAIProvider({ AI_PROVIDER: 'gigachat' })).toThrow(
            AIProviderConfigError
        )
        expect(() => resolveAIProvider({ AI_PROVIDER: 'routerai' })).toThrow(
            AIProviderConfigError
        )
    })
})

describe('Выбор провайдера эмбеддингов по AI_EMBEDDINGS_PROVIDER', () => {
    it('должен использовать GigaChat по умолчанию', () => {
        // Дано: переменные выбора не заданы
        // Когда: выбираем провайдера и создаём эмбеддер
        const embedder = resolveAIEmbedder({ GIGACHAT_AUTH_KEY: 'base64-key' })

        // Тогда: эмбеддинги GigaChat, как до появления RouterAI
        expect(resolveEmbeddingsProvider({})).toBe('gigachat')
        expect(embedder.name).toBe('gigachat')
        expect(embedder.model).toBe('Embeddings')
    })

    it('должен выбирать RouterAI для эмбеддингов независимо от чат-провайдера', () => {
        // Дано: чат через GigaChat, эмбеддинги через RouterAI
        const env = {
            AI_PROVIDER: 'gigachat',
            AI_EMBEDDINGS_PROVIDER: 'routerai',
            GIGACHAT_AUTH_KEY: 'base64-key',
            ROUTERAI_API_KEY: 'router-key',
        }

        // Когда: создаём эмбеддер из окружения
        const embedder = resolveAIEmbedder(env)

        // Тогда: выбран RouterAI с недорогой мультиязычной моделью по умолчанию
        expect(resolveEmbeddingsProvider(env)).toBe('routerai')
        expect(embedder.name).toBe('routerai')
        expect(embedder.model).toBe(ROUTERAI_DEFAULT_EMBEDDINGS_MODEL)
        expect(embedder.model).toBe('baai/bge-m3')
    })

    it('должен учитывать ROUTERAI_EMBEDDINGS_MODEL для RouterAI', () => {
        // Дано: явно задана другая модель эмбеддингов RouterAI
        const embedder = resolveAIEmbedder({
            AI_EMBEDDINGS_PROVIDER: 'routerai',
            ROUTERAI_API_KEY: 'router-key',
            ROUTERAI_EMBEDDINGS_MODEL: 'qwen/qwen3-embedding-8b',
        })

        // Когда/Тогда: модель берётся из окружения
        expect(embedder.name).toBe('routerai')
        expect(embedder.model).toBe('qwen/qwen3-embedding-8b')
    })

    it('должен наследовать AI_PROVIDER, если AI_EMBEDDINGS_PROVIDER не задан', () => {
        // Дано: AI_PROVIDER=routerai, отдельная переменная для эмбеддингов пуста
        const env = {
            AI_PROVIDER: 'routerai',
            AI_EMBEDDINGS_PROVIDER: '  ',
            ROUTERAI_API_KEY: 'router-key',
        }

        // Когда/Тогда: эмбеддинги тоже идут через RouterAI
        expect(resolveEmbeddingsProvider(env)).toBe('routerai')
        expect(resolveAIEmbedder(env).name).toBe('routerai')
    })

    it('должен позволять явно оставить GigaChat при AI_PROVIDER=routerai', () => {
        // Дано: чат через RouterAI, эмбеддинги явно через GigaChat
        const env = {
            AI_PROVIDER: 'routerai',
            AI_EMBEDDINGS_PROVIDER: 'gigachat',
            GIGACHAT_AUTH_KEY: 'base64-key',
            ROUTERAI_API_KEY: 'router-key',
        }

        // Когда/Тогда: эмбеддинги GigaChat
        expect(resolveEmbeddingsProvider(env)).toBe('gigachat')
        expect(resolveAIEmbedder(env).name).toBe('gigachat')
    })

    it('должен выбрасывать понятную ошибку при неизвестном AI_EMBEDDINGS_PROVIDER', () => {
        // Дано: AI_EMBEDDINGS_PROVIDER = "openai"
        // Когда: создаём эмбеддер
        // Тогда: ошибка конфигурации с именем переменной и допустимыми значениями
        expect(() =>
            resolveAIEmbedder({ AI_EMBEDDINGS_PROVIDER: 'openai' })
        ).toThrowError(/Неизвестный AI_EMBEDDINGS_PROVIDER: "openai"/)
        expect(() =>
            resolveAIEmbedder({ AI_EMBEDDINGS_PROVIDER: 'openai' })
        ).toThrow(/gigachat, routerai/)
    })

    it('должен требовать ROUTERAI_API_KEY для RouterAI-эмбеддингов', () => {
        // Дано: выбран RouterAI, но ключа нет
        // Когда/Тогда: ошибка конфигурации с подсказкой про ключ
        expect(() =>
            resolveAIEmbedder({ AI_EMBEDDINGS_PROVIDER: 'routerai' })
        ).toThrow(AIProviderConfigError)
        expect(() =>
            resolveAIEmbedder({ AI_EMBEDDINGS_PROVIDER: 'routerai' })
        ).toThrow(/ROUTERAI_API_KEY/)
    })
})

describe('Единый контракт провайдеров', () => {
    it('должен возвращать одинаковую форму ответа для GigaChat и RouterAI', async () => {
        // Дано: оба провайдера с одинаковым ответом провайдера
        const payload = {
            model: 'test-model',
            choices: [{ message: { content: 'Ответ' } }],
            usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
        }

        const gigachatFetch = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ access_token: 'token', expires_at: 4_102_444_800 }))
            .mockResolvedValueOnce(jsonResponse(payload))
        const routerFetch = vi.fn().mockResolvedValueOnce(jsonResponse(payload))

        const gigachat = createGigaChatProvider({
            authKey: 'auth',
            fetchImpl: gigachatFetch as unknown as typeof fetch,
            now: () => 1_000_000,
        })
        const routerai = createRouterAIProvider({
            apiKey: 'key',
            fetchImpl: routerFetch as unknown as typeof fetch,
        })

        // Когда: отправляем одинаковый запрос
        const request = { messages: [{ role: 'user' as const, content: 'Привет' }] }
        const [gigaResult, routerResult] = await Promise.all([
            gigachat.chat(request),
            routerai.chat(request),
        ])

        // Тогда: контракт одинаков, отличается только имя провайдера
        expect(Object.keys(gigaResult).sort()).toEqual(Object.keys(routerResult).sort())
        expect(gigaResult).toMatchObject({ text: 'Ответ', provider: 'gigachat', tokensUsed: 5 })
        expect(routerResult).toMatchObject({ text: 'Ответ', provider: 'routerai', tokensUsed: 5 })
        expect(gigaResult.usage).toEqual(routerResult.usage)
    })
})
