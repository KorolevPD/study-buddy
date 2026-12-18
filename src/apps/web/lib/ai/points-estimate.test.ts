import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, checkRateLimitMock, getDailyTokenUsageMock } = vi.hoisted(() => ({
    prismaMock: {
        aIUsageLog: { create: vi.fn() },
    },
    checkRateLimitMock: vi.fn(),
    getDailyTokenUsageMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('./rate-limit', () => ({ checkRateLimit: checkRateLimitMock }))
vi.mock('./chat-service', () => ({ getDailyTokenUsage: getDailyTokenUsageMock }))

import {
    AI_POINTS_ESTIMATE_ACTION,
    buildPointsEstimatePrompt,
    estimateTaskPoints,
    parsePointsEstimate,
    pointsEstimateErrorKind,
} from './points-estimate'
import type { AIProvider } from './provider-types'

const PRODUCTS = [{ name: 'Термокружка', points: 500 }]
const EXISTING = [{ title: 'Контрольная', points: 200 }]

const PROVIDER = {
    name: 'routerai' as const,
    model: 'test-model',
    supportsVision: false,
    chat: vi.fn(),
} satisfies AIProvider

beforeEach(() => {
    vi.clearAllMocks()
    checkRateLimitMock.mockResolvedValue({
        allowed: true,
        limit: 20,
        count: 1,
        remaining: 19,
        resetAt: new Date('2026-12-18T00:01:00.000Z'),
        retryAfterSeconds: 0,
    })
    getDailyTokenUsageMock.mockResolvedValue({
        used: 0,
        limit: 100000,
        resetAt: new Date('2026-12-19T00:00:00.000Z'),
    })
    PROVIDER.chat.mockResolvedValue({
        text: '{"points": 250, "reasoning": "Сопоставимо с контрольной."}',
        provider: 'routerai',
        model: 'test-model',
        usage: { promptTokens: 100, completionTokens: 20, totalTokens: 120, estimated: false },
        tokensUsed: 120,
    })
})

describe('ИИ-оценка поинтов (Issue #81)', () => {
    it('должен разбирать JSON-ответ модели и Markdown-обёртку', () => {
        expect(parsePointsEstimate('{"points": 250, "reasoning": "Обоснование"}')).toEqual({
            points: 250,
            reasoning: 'Обоснование',
        })
        expect(
            parsePointsEstimate('```json\n{"points": 80, "reasoning": "Короткое задание"}\n```')
        ).toEqual({ points: 80, reasoning: 'Короткое задание' })
    })

    it('не должен принимать некорректное или неполное предложение ИИ', () => {
        expect(parsePointsEstimate('не JSON')).toBeNull()
        expect(parsePointsEstimate('{"points": 0, "reasoning": "Плохо"}')).toBeNull()
        expect(parsePointsEstimate('{"points": 10.5, "reasoning": "Дробное"}')).toBeNull()
        expect(parsePointsEstimate('{"points": 100}')).toBeNull()
        expect(parsePointsEstimate('{"points": 100, "reasoning": "  "}')).toBeNull()
    })

    it('должен включать в промпт название, описание, цены магазина и существующие задания', () => {
        const prompt = buildPointsEstimatePrompt({
            title: 'Лабораторная работа',
            description: 'Написать отчёт',
            storeProducts: PRODUCTS,
            existingTasks: EXISTING,
        })

        expect(prompt).toContain('Лабораторная работа')
        expect(prompt).toContain('Написать отчёт')
        expect(prompt).toContain('Термокружка: 500 поинтов')
        expect(prompt).toContain('Контрольная: 200 поинтов')
    })

    it('должен возвращать оценку и учитывать токены в AIUsageLog', async () => {
        // Дано: провайдер вернул корректную оценку
        // Когда: преподаватель запрашивает оценку
        const result = await estimateTaskPoints({
            userId: 't1',
            title: 'Лабораторная',
            description: 'Написать отчёт',
            storeProducts: PRODUCTS,
            existingTasks: EXISTING,
            provider: PROVIDER,
        })

        // Тогда: результат содержит число и обоснование, токены записаны
        expect(result).toMatchObject({
            points: 250,
            reasoning: 'Сопоставимо с контрольной.',
            tokensUsed: 120,
            estimated: false,
        })
        expect(checkRateLimitMock).toHaveBeenCalledWith(
            expect.objectContaining({ subject: 't1', action: AI_POINTS_ESTIMATE_ACTION })
        )
        expect(prismaMock.aIUsageLog.create).toHaveBeenCalledWith({
            data: { userId: 't1', kind: 'POINTS_ESTIMATE', tokensUsed: 120 },
        })
        const request = PROVIDER.chat.mock.calls[0]?.[0] as {
            messages: Array<{ content: string }>
        }
        expect(request.messages[1]?.content).toContain('Лабораторная')
    })

    it('должен отклонять запрос при исчерпанном дневном лимите без вызова провайдера', async () => {
        // Дано: дневной лимит токенов исчерпан
        getDailyTokenUsageMock.mockResolvedValue({
            used: 100000,
            limit: 100000,
            resetAt: new Date('2026-12-19T00:00:00.000Z'),
        })

        // Когда: преподаватель запрашивает оценку
        let error: unknown
        try {
            await estimateTaskPoints({
                userId: 't1',
                title: 'Лабораторная',
                description: '',
                storeProducts: PRODUCTS,
                existingTasks: EXISTING,
                provider: PROVIDER,
            })
        } catch (caught) {
            error = caught
        }

        // Тогда: понятная ошибка лимита, провайдер не вызывается
        expect(pointsEstimateErrorKind(error)).toBe('daily_limit')
        expect(PROVIDER.chat).not.toHaveBeenCalled()
    })

    it('должен отклонять запрос при превышении минутного rate limit', async () => {
        // Дано: rate limit не пропускает запрос
        checkRateLimitMock.mockResolvedValue({
            allowed: false,
            limit: 20,
            count: 21,
            remaining: 0,
            resetAt: new Date('2026-12-18T00:01:00.000Z'),
            retryAfterSeconds: 30,
        })

        // Когда/Тогда: ошибка rate_limit, провайдер не вызывается
        await expect(
            estimateTaskPoints({
                userId: 't1',
                title: 'Лабораторная',
                description: '',
                storeProducts: PRODUCTS,
                existingTasks: EXISTING,
                provider: PROVIDER,
            })
        ).rejects.toMatchObject({ kind: 'rate_limit' })
        expect(PROVIDER.chat).not.toHaveBeenCalled()
    })

    it('должен возвращать ошибку провайдера при сбое запроса к ИИ', async () => {
        // Дано: провайдер падает
        PROVIDER.chat.mockRejectedValue(new Error('timeout'))

        // Когда/Тогда: доменная ошибка provider_error без деталей провайдера
        await expect(
            estimateTaskPoints({
                userId: 't1',
                title: 'Лабораторная',
                description: '',
                storeProducts: PRODUCTS,
                existingTasks: EXISTING,
                provider: PROVIDER,
            })
        ).rejects.toMatchObject({ kind: 'provider_error' })
    })
})
