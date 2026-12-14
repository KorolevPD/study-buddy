import { describe, expect, it, vi } from 'vitest'
import {
    AIProviderConfigError,
    AIProviderRequestError,
} from './provider-types'
import { createGigaChatProvider, GIGACHAT_DEFAULT_BASE_URL, GIGACHAT_DEFAULT_OAUTH_URL } from './gigachat'

const NOW = 1_700_000_000_000
const EXPIRES_AT = Math.floor(NOW / 1000) + 1800

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

function textResponse(body: string, status: number): Response {
    return new Response(body, { status })
}

function credentials() {
    return { clientId: 'client-id', clientSecret: 'super-secret', now: () => NOW }
}

function headersOf(call: unknown): Record<string, string> {
    const init = (call as [string, RequestInit | undefined])[1]
    return (init?.headers ?? {}) as Record<string, string>
}

function bodyOf(call: unknown): string {
    const init = (call as [string, RequestInit | undefined])[1]
    return String(init?.body ?? '')
}

describe('GigaChat-адаптер', () => {
    it('должен получать OAuth-токен и отправлять сообщение через GigaChat', async () => {
        // Дано: GigaChat отвечает токеном и OpenAI-совместимым ответом
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ access_token: 'token-1', expires_at: EXPIRES_AT }))
            .mockResolvedValueOnce(
                jsonResponse({
                    model: 'GigaChat',
                    choices: [{ message: { content: 'Привет!' } }],
                    usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 },
                })
            )

        const provider = createGigaChatProvider({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем сообщение
        const result = await provider.chat({
            messages: [{ role: 'user', content: 'Привет' }],
            temperature: 0.2,
        })

        // Тогда: OAuth вызван по контракту GigaChat
        expect(fetchMock).toHaveBeenCalledTimes(2)
        const [oauthUrl, oauthInit] = fetchMock.mock.calls[0] as [string, RequestInit]
        expect(oauthUrl).toBe(GIGACHAT_DEFAULT_OAUTH_URL)
        expect(oauthInit.method).toBe('POST')
        expect(headersOf(fetchMock.mock.calls[0]).Authorization).toBe(
            `Basic ${Buffer.from('client-id:super-secret').toString('base64')}`
        )
        expect(headersOf(fetchMock.mock.calls[0]).RqUID).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        )
        expect(bodyOf(fetchMock.mock.calls[0])).toBe('scope=GIGACHAT_API_PERS')

        // И запрос к модели — с Bearer-токеном и OpenAI-совместимым телом
        const [chatUrl] = fetchMock.mock.calls[1] as [string]
        expect(chatUrl).toBe(`${GIGACHAT_DEFAULT_BASE_URL}/v1/chat/completions`)
        expect(headersOf(fetchMock.mock.calls[1]).Authorization).toBe('Bearer token-1')
        expect(JSON.parse(bodyOf(fetchMock.mock.calls[1]))).toMatchObject({
            model: 'GigaChat',
            messages: [{ role: 'user', content: 'Привет' }],
            temperature: 0.2,
            stream: false,
        })

        // Тогда: ответ и usage проброшены в единый контракт
        expect(result).toMatchObject({
            text: 'Привет!',
            provider: 'gigachat',
            model: 'GigaChat',
            tokensUsed: 10,
        })
        expect(result.usage).toEqual({
            promptTokens: 7,
            completionTokens: 3,
            totalTokens: 10,
            estimated: false,
        })
    })

    it('должен отклонять изображения с понятной ошибкой (Issue #59)', async () => {
        // Дано: выбран GigaChat, поддерживающий только текст
        const fetchMock = vi.fn()
        const provider = createGigaChatProvider({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: в сообщении есть изображение
        const promise = provider.chat({
            messages: [
                {
                    role: 'user',
                    content: [
                        {
                            type: 'image',
                            mimeType: 'image/png',
                            dataBase64: 'AQID',
                        },
                    ],
                },
            ],
        })

        // Тогда: изображение отклоняется до сети, текстовый режим не затронут
        expect(provider.supportsVision).toBe(false)
        await expect(promise).rejects.toBeInstanceOf(AIProviderConfigError)
        await expect(promise).rejects.toThrow(/RouterAI/)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('должен переиспользовать OAuth-токен до истечения срока', async () => {
        // Дано: два сообщения подряд в пределах жизни токена
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ access_token: 'token-1', expires_at: EXPIRES_AT }))
            .mockImplementation(() =>
                Promise.resolve(
                    jsonResponse({
                        choices: [{ message: { content: 'ok' } }],
                        usage: { total_tokens: 1 },
                    })
                )
            )

        const provider = createGigaChatProvider({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем два сообщения
        await provider.chat({ messages: [{ role: 'user', content: '1' }] })
        await provider.chat({ messages: [{ role: 'user', content: '2' }] })

        // Тогда: OAuth вызван один раз, чат — дважды
        expect(fetchMock).toHaveBeenCalledTimes(3)
        const oauthCalls = fetchMock.mock.calls.filter(
            ([url]) => url === GIGACHAT_DEFAULT_OAUTH_URL
        )
        expect(oauthCalls).toHaveLength(1)
    })

    it('должен обновлять токен и повторять запрос при 401', async () => {
        // Дано: первый chat-запрос получает 401
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ access_token: 'token-1', expires_at: EXPIRES_AT }))
            .mockResolvedValueOnce(textResponse('unauthorized', 401))
            .mockResolvedValueOnce(jsonResponse({ access_token: 'token-2', expires_at: EXPIRES_AT }))
            .mockResolvedValueOnce(
                jsonResponse({ choices: [{ message: { content: 'ok' } }], usage: { total_tokens: 1 } })
            )

        const provider = createGigaChatProvider({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем сообщение
        const result = await provider.chat({ messages: [{ role: 'user', content: 'Привет' }] })

        // Тогда: токен обновлён, повторный запрос успешен
        expect(result.text).toBe('ok')
        expect(fetchMock).toHaveBeenCalledTimes(4)
        expect(headersOf(fetchMock.mock.calls[3]).Authorization).toBe('Bearer token-2')
    })

    it('должен применять fallback, если GigaChat не вернул usage', async () => {
        // Дано: ответ без usage
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ access_token: 'token', expires_at: EXPIRES_AT }))
            .mockResolvedValueOnce(
                jsonResponse({ choices: [{ message: { content: 'efg' } }] })
            )

        const provider = createGigaChatProvider({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем запрос из 4 символов
        const result = await provider.chat({ messages: [{ role: 'user', content: 'abcd' }] })

        // Тогда: ceil((4 + 3) / 3.5) = 2
        expect(result.tokensUsed).toBe(2)
        expect(result.usage.estimated).toBe(true)
    })

    it('должен возвращать понятную ошибку без секретов при блоке или сбое', async () => {
        // Дано: GigaChat отвечает 403 с телом ошибки
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ access_token: 'token', expires_at: EXPIRES_AT }))
            .mockResolvedValueOnce(
                textResponse('{"error":"geo blocked","key":"super-secret"}', 403)
            )

        const provider = createGigaChatProvider({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем сообщение
        // Тогда: ошибка содержит статус и тело, но не секрет
        const error = await provider
            .chat({ messages: [{ role: 'user', content: 'Привет' }] })
            .catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(AIProviderRequestError)
        expect(error).toMatchObject({ status: 403 })
        const message = (error as Error).message
        expect(message).toContain('403')
        expect(message).toContain('geo blocked')
        expect(message).not.toContain('super-secret')
    })

    it('должен отклонять отсутствие ключей и некорректный URL', () => {
        // Дано: нет ключей или битый base URL
        // Когда: создаём адаптер
        // Тогда: ошибка конфигурации
        expect(() => createGigaChatProvider({})).toThrow(AIProviderConfigError)
        expect(() =>
            createGigaChatProvider({ authKey: 'auth', baseUrl: 'not-a-url' })
        ).toThrow(AIProviderConfigError)
    })

    it('должен отклонять пустой запрос без обращения к сети', async () => {
        // Дано: провайдер и пустой список сообщений
        const fetchMock = vi.fn()
        const provider = createGigaChatProvider({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем пустой запрос
        // Тогда: ошибка конфигурации, сеть не вызывается
        await expect(provider.chat({ messages: [] })).rejects.toBeInstanceOf(AIProviderConfigError)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('должен обновлять токен, если он истёк между вызовами', async () => {
        // Дано: токен с истечением раньше текущего момента
        let currentTime = NOW
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                jsonResponse({ access_token: 'token-1', expires_at: Math.floor(NOW / 1000) })
            )
            .mockResolvedValueOnce(
                jsonResponse({ choices: [{ message: { content: 'ok' } }], usage: { total_tokens: 1 } })
            )
            .mockResolvedValueOnce(jsonResponse({ access_token: 'token-2', expires_at: EXPIRES_AT + 100 }))
            .mockResolvedValueOnce(
                jsonResponse({ choices: [{ message: { content: 'ok' } }], usage: { total_tokens: 1 } })
            )

        const provider = createGigaChatProvider({
            ...credentials(),
            now: () => currentTime,
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: дважды отправляем сообщение, сдвигая время вперёд
        await provider.chat({ messages: [{ role: 'user', content: '1' }] })
        currentTime = NOW + 60_000
        await provider.chat({ messages: [{ role: 'user', content: '2' }] })

        // Тогда: второй запрос получил новый токен
        expect(fetchMock).toHaveBeenCalledTimes(4)
        expect(headersOf(fetchMock.mock.calls[3]).Authorization).toBe('Bearer token-2')
    })

    it('должен оборачивать сетевую ошибку в AIProviderRequestError', async () => {
        // Дано: fetch падает при получении токена
        const fetchMock = vi.fn().mockRejectedValue(new Error('network down'))
        const provider = createGigaChatProvider({
            ...credentials(),
            fetchImpl: fetchMock as unknown as typeof fetch,
        })

        // Когда: отправляем сообщение
        // Тогда: наружу выходит ошибка провайдера, но не сырой stack/секрет
        await expect(
            provider.chat({ messages: [{ role: 'user', content: 'Привет' }] })
        ).rejects.toBeInstanceOf(AIProviderRequestError)
    })
})
