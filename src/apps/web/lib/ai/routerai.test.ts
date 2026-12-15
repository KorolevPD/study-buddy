import { describe, expect, it, vi } from 'vitest'
import {
    AIProviderConfigError,
    AIProviderRequestError,
} from './provider-types'
import { createRouterAIProvider, ROUTERAI_DEFAULT_BASE_URL } from './routerai'

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

function textResponse(body: string, status: number): Response {
    return new Response(body, { status })
}

function headersOf(call: unknown): Record<string, string> {
    const init = (call as [string, RequestInit | undefined])[1]
    return (init?.headers ?? {}) as Record<string, string>
}

function bodyOf(call: unknown): string {
    const init = (call as [string, RequestInit | undefined])[1]
    return String(init?.body ?? '')
}

describe('RouterAI-адаптер', () => {
    it('должен отправлять OpenAI-совместимый запрос с Bearer-ключом', async () => {
        // Дано: RouterAI возвращает ответ и usage
        const fetchMock = vi.fn().mockResolvedValueOnce(
            jsonResponse({
                model: 'openai/gpt-4o-mini',
                choices: [{ message: { content: 'Ответ RouterAI' } }],
                usage: { prompt_tokens: 6, completion_tokens: 4, total_tokens: 10 },
            })
        )

        const provider = createRouterAIProvider({
            apiKey: 'router-key',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем сообщение
        const result = await provider.chat({
            messages: [{ role: 'system', content: 'Ты помощник' }, { role: 'user', content: 'Привет' }],
            maxTokens: 100,
        })

        // Тогда: запрос ушёл на OpenAI-совместимый endpoint RouterAI
        expect(fetchMock).toHaveBeenCalledTimes(1)
        const [url] = fetchMock.mock.calls[0] as [string]
        expect(url).toBe(`${ROUTERAI_DEFAULT_BASE_URL}/chat/completions`)
        expect(headersOf(fetchMock.mock.calls[0]).Authorization).toBe('Bearer router-key')
        expect(JSON.parse(bodyOf(fetchMock.mock.calls[0]))).toMatchObject({
            model: 'openai/gpt-4o-mini',
            messages: [
                { role: 'system', content: 'Ты помощник' },
                { role: 'user', content: 'Привет' },
            ],
            max_tokens: 100,
            stream: false,
        })

        // Тогда: контракт ответа совпадает с GigaChat
        expect(result).toMatchObject({
            text: 'Ответ RouterAI',
            provider: 'routerai',
            model: 'openai/gpt-4o-mini',
            tokensUsed: 10,
        })
        expect(result.usage).toEqual({
            promptTokens: 6,
            completionTokens: 4,
            totalTokens: 10,
            estimated: false,
        })
    })

    it('должен применять fallback, если RouterAI не вернул usage', async () => {
        // Дано: ответ без usage
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { content: 'efg' } }] }))

        const provider = createRouterAIProvider({
            apiKey: 'router-key',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем запрос из 4 символов
        const result = await provider.chat({ messages: [{ role: 'user', content: 'abcd' }] })

        // Тогда: ceil((4 + 3) / 3.5) = 2
        expect(result.tokensUsed).toBe(2)
        expect(result.usage.estimated).toBe(true)
    })

    it('должен отправлять изображение как image_url с data-URL (vision, Issue #59)', async () => {
        // Дано: RouterAI возвращает ответ на запрос с картинкой
        const fetchMock = vi.fn().mockResolvedValueOnce(
            jsonResponse({
                choices: [{ message: { content: 'На фото условие задачи' } }],
                usage: { prompt_tokens: 100, completion_tokens: 5, total_tokens: 105 },
            })
        )
        const provider = createRouterAIProvider({
            apiKey: 'router-key',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем текст и изображение
        const result = await provider.chat({
            messages: [
                {
                    role: 'user',
                    content: [
                        { type: 'text', text: 'Что на фото?' },
                        {
                            type: 'image',
                            mimeType: 'image/png',
                            dataBase64: 'AQID',
                        },
                    ],
                },
            ],
        })

        // Тогда: изображение уходит в OpenAI-совместимом формате
        expect(provider.supportsVision).toBe(true)
        expect(JSON.parse(bodyOf(fetchMock.mock.calls[0]))).toMatchObject({
            messages: [
                {
                    role: 'user',
                    content: [
                        { type: 'text', text: 'Что на фото?' },
                        {
                            type: 'image_url',
                            image_url: { url: 'data:image/png;base64,AQID' },
                        },
                    ],
                },
            ],
        })
        expect(result).toMatchObject({
            text: 'На фото условие задачи',
            tokensUsed: 105,
        })
    })

    it('должен отклонять отсутствие API-ключа и некорректный base URL', () => {
        // Дано: нет ключа или битый base URL
        // Когда: создаём адаптер
        // Тогда: ошибка конфигурации
        expect(() => createRouterAIProvider({})).toThrow(AIProviderConfigError)
        expect(() =>
            createRouterAIProvider({ apiKey: 'key', baseUrl: 'not-a-url' })
        ).toThrow(AIProviderConfigError)
    })

    it('должен отдавать понятную ошибку 429 без API-ключа', async () => {
        // Дано: RouterAI отвечает 429 и эхом повторяет ключ
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(textResponse('{"error":"rate limit","key":"sk-secret"}', 429))

        const provider = createRouterAIProvider({
            apiKey: 'sk-secret',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем сообщение
        // Тогда: статус сохранён, ключ вырезан
        const error = await provider
            .chat({ messages: [{ role: 'user', content: 'Привет' }] })
            .catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(AIProviderRequestError)
        expect(error).toMatchObject({ status: 429 })
        expect((error as Error).message).toContain('429')
        expect((error as Error).message).toContain('[redacted]')
        expect((error as Error).message).not.toContain('sk-secret')
    })

    it('должен оборачивать сетевую ошибку в AIProviderRequestError', async () => {
        // Дано: fetch падает
        const fetchMock = vi.fn().mockRejectedValue(new Error('network down'))
        const provider = createRouterAIProvider({
            apiKey: 'router-key',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем сообщение
        // Тогда: ошибка провайдера без сырого исключения
        const error = await provider
            .chat({ messages: [{ role: 'user', content: 'Привет' }] })
            .catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(AIProviderRequestError)
        expect((error as Error).message).toContain('network down')
    })

    it('должен отклонять пустой запрос без обращения к сети', async () => {
        // Дано: пустой список сообщений
        const fetchMock = vi.fn()
        const provider = createRouterAIProvider({
            apiKey: 'router-key',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем пустой запрос
        // Тогда: ошибка, сеть не вызывается
        await expect(provider.chat({ messages: [] })).rejects.toBeInstanceOf(AIProviderConfigError)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('должен выбрасывать ошибку на некорректный JSON ответа', async () => {
        // Дано: провайдер вернул не-JSON
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(new Response('not json', { status: 200 }))

        const provider = createRouterAIProvider({
            apiKey: 'router-key',
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем сообщение
        // Тогда: ошибка провайдера, а не SyntaxError
        await expect(
            provider.chat({ messages: [{ role: 'user', content: 'Привет' }] })
        ).rejects.toBeInstanceOf(AIProviderRequestError)
    })
})
