import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, rateLimitMock, dailyMock } = vi.hoisted(() => ({
    prismaMock: {
        aIUsageLog: {
            create: vi.fn(),
        },
    },
    rateLimitMock: {
        checkRateLimit: vi.fn(),
    },
    dailyMock: {
        getDailyTokenUsage: vi.fn(),
    },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('./rate-limit', () => rateLimitMock)
vi.mock('./chat-service', () => dailyMock)

import { AIProviderRequestError, type AIProvider, type AIChatRequest } from './provider-types'
import {
    RecognitionDailyLimitError,
    RecognitionEmptyTextError,
    RecognitionProviderError,
    RecognitionRateLimitError,
    RecognitionVisionUnsupportedError,
    recognizeImageText,
} from './recognition'

const NOW = new Date('2026-12-05T10:00:00.000Z')
const BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

function createProvider(params: {
    supportsVision?: boolean
    text?: string
    tokensUsed?: number
    error?: unknown
}): { provider: AIProvider; chat: ReturnType<typeof vi.fn> } {
    const chat = vi.fn(async (_request: AIChatRequest) => {
        if (params.error) throw params.error
        return {
            text: params.text ?? 'Условие задачи',
            provider: 'routerai' as const,
            model: 'openai/gpt-4o-mini',
            usage: {
                promptTokens: 10,
                completionTokens: 5,
                totalTokens: 15,
                estimated: false,
            },
            tokensUsed: params.tokensUsed ?? 15,
        }
    })

    return {
        provider: {
            name: 'routerai',
            model: 'openai/gpt-4o-mini',
            supportsVision: params.supportsVision ?? true,
            chat,
        } as AIProvider,
        chat,
    }
}

beforeEach(() => {
    vi.clearAllMocks()
    rateLimitMock.checkRateLimit.mockResolvedValue({
        allowed: true,
        limit: 20,
        count: 1,
        remaining: 19,
        resetAt: new Date('2026-12-05T10:01:00.000Z'),
        retryAfterSeconds: 0,
    })
    dailyMock.getDailyTokenUsage.mockResolvedValue({
        used: 0,
        limit: 100_000,
        resetAt: new Date('2026-12-06T00:00:00.000Z'),
    })
    prismaMock.aIUsageLog.create.mockResolvedValue({ id: 'log-1' })
})

describe('recognizeImageText: распознавание текста (Issue #59)', () => {
    it('должен отправлять изображение провайдеру и учитывать токены в AIUsageLog', async () => {
        // Дано: RouterAI поддерживает изображения
        const { provider, chat } = createProvider({ text: '  Решить задачи 1–5  ' })

        // Когда: распознаём текст
        const result = await recognizeImageText({
            userId: 'u1',
            bytes: BYTES,
            mimeType: 'image/png',
            provider,
            taskId: 't1',
            now: NOW,
        })

        // Тогда: в запрос уходит текстовый и image-контент с base64
        const request = chat.mock.calls[0]?.[0] as AIChatRequest
        expect(request.messages.at(-1)).toEqual({
            role: 'user',
            content: [
                expect.objectContaining({ type: 'text' }),
                {
                    type: 'image',
                    mimeType: 'image/png',
                    dataBase64: Buffer.from(BYTES).toString('base64'),
                },
            ],
        })

        // Тогда: текст обрезан, токены записаны в отдельный журнал
        expect(result).toMatchObject({ text: 'Решить задачи 1–5', tokensUsed: 15 })
        expect(prismaMock.aIUsageLog.create).toHaveBeenCalledWith({
            data: {
                userId: 'u1',
                kind: 'RECOGNITION',
                taskId: 't1',
                tokensUsed: 15,
            },
        })
    })

    it('должен отклонять изображения у GigaChat с понятной ошибкой', async () => {
        // Дано: провайдер без поддержки vision
        const { provider, chat } = createProvider({ supportsVision: false })

        // Когда: пользователь запускает распознавание
        const promise = recognizeImageText({
            userId: 'u1',
            bytes: BYTES,
            mimeType: 'image/png',
            provider,
            now: NOW,
        })

        // Тогда: понятная ошибка, провайдер и лимиты не вызываются
        await expect(promise).rejects.toBeInstanceOf(RecognitionVisionUnsupportedError)
        expect(chat).not.toHaveBeenCalled()
        expect(rateLimitMock.checkRateLimit).not.toHaveBeenCalled()
    })

    it('должен отклонять распознавание сверх минутного лимита', async () => {
        // Дано: лимит запросов исчерпан
        rateLimitMock.checkRateLimit.mockResolvedValue({
            allowed: false,
            limit: 20,
            count: 21,
            remaining: 0,
            resetAt: new Date('2026-12-05T10:01:00.000Z'),
            retryAfterSeconds: 18,
        })
        const { provider, chat } = createProvider({})

        // Когда: запускается распознавание
        const promise = recognizeImageText({
            userId: 'u1',
            bytes: BYTES,
            mimeType: 'image/png',
            provider,
            now: NOW,
        })

        // Тогда: ошибка с моментом сброса, провайдер не вызывается
        await expect(promise).rejects.toBeInstanceOf(RecognitionRateLimitError)
        await expect(promise).rejects.toMatchObject({ retryAfterSeconds: 18 })
        expect(chat).not.toHaveBeenCalled()
    })

    it('должен отклонять распознавание при исчерпанном дневном лимите', async () => {
        // Дано: дневной лимит уже израсходован
        dailyMock.getDailyTokenUsage.mockResolvedValue({
            used: 100_000,
            limit: 100_000,
            resetAt: new Date('2026-12-06T00:00:00.000Z'),
        })
        const { provider, chat } = createProvider({})

        // Когда: пользователь запускает распознавание
        const promise = recognizeImageText({
            userId: 'u1',
            bytes: BYTES,
            mimeType: 'image/png',
            provider,
            now: NOW,
        })

        // Тогда: ошибка содержит момент сброса, провайдер не вызывается
        await expect(promise).rejects.toBeInstanceOf(RecognitionDailyLimitError)
        await expect(promise).rejects.toMatchObject({
            used: 100_000,
            limit: 100_000,
            resetAt: new Date('2026-12-06T00:00:00.000Z'),
        })
        expect(chat).not.toHaveBeenCalled()
    })

    it('должен сообщать, если на изображении нет текста, но сохранять расход токенов', async () => {
        // Дано: модель вернула пустой текст
        const { provider } = createProvider({ text: '   ' })

        // Когда: распознавание завершилось
        const promise = recognizeImageText({
            userId: 'u1',
            bytes: BYTES,
            mimeType: 'image/png',
            provider,
            now: NOW,
        })

        // Тогда: понятная ошибка, израсходованные токены учтены
        await expect(promise).rejects.toBeInstanceOf(RecognitionEmptyTextError)
        expect(prismaMock.aIUsageLog.create).toHaveBeenCalledTimes(1)
    })

    it('должен скрывать технические детали ошибки провайдера', async () => {
        // Дано: провайдер вернул ошибку с секретом в тексте
        const { provider } = createProvider({
            error: new AIProviderRequestError('RouterAI 500: secret-key', {
                provider: 'routerai',
                status: 500,
            }),
        })

        // Когда: распознавание падает
        const promise = recognizeImageText({
            userId: 'u1',
            bytes: BYTES,
            mimeType: 'image/png',
            provider,
            now: NOW,
        })

        // Тогда: безопасная ошибка без секретов и без записи журнала
        await expect(promise).rejects.toBeInstanceOf(RecognitionProviderError)
        await expect(promise).rejects.not.toThrow(/secret-key/)
        expect(prismaMock.aIUsageLog.create).not.toHaveBeenCalled()
    })
})
