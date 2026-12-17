import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
    prismaMock,
    authMock,
    providerMock,
    estimateTaskPointsMock,
    pointsEstimateErrorKindMock,
} = vi.hoisted(() => ({
    prismaMock: {
        task: {
            findMany: vi.fn(),
        },
    },
    authMock: {
        getCurrentUser: vi.fn(),
    },
    providerMock: { chat: vi.fn() },
    estimateTaskPointsMock: vi.fn(),
    pointsEstimateErrorKindMock: vi.fn(() => 'provider_error'),
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/auth', () => authMock)
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/ai/provider', () => ({
    getAIProvider: vi.fn(() => providerMock),
}))
vi.mock('@/lib/ai/points-estimate', () => ({
    estimateTaskPoints: estimateTaskPointsMock,
    pointsEstimateErrorKind: pointsEstimateErrorKindMock,
}))

import { STORE_PRODUCTS } from '@/lib/store-products'
import { estimateTaskPointsAction } from './task'

const TEACHER = {
    id: 't1',
    email: 't@example.ru',
    name: 'Пётр',
    role: 'TEACHER' as const,
    groupId: null,
    pointsBalance: 0,
}

const STUDENT = {
    ...TEACHER,
    id: 's1',
    role: 'STUDENT' as const,
}

beforeEach(() => {
    vi.clearAllMocks()
    authMock.getCurrentUser.mockResolvedValue(TEACHER)
    prismaMock.task.findMany.mockResolvedValue([
        { title: 'Контрольная', points: 200 },
        { title: 'Реферат', points: 100 },
    ])
    estimateTaskPointsMock.mockResolvedValue({
        points: 250,
        reasoning: 'Сопоставимо с контрольной работой и стоимостью термокружки.',
        tokensUsed: 120,
        estimated: false,
    })
})

describe('ИИ-оценка поинтов (Issue #81)', () => {
    it('должен возвращать предложенное число и обоснование для TEACHER', async () => {
        // Дано: преподаватель заполнил название и описание
        // Когда: он нажимает кнопку ИИ-оценки
        const result = await estimateTaskPointsAction({
            title: 'Контрольная работа',
            description: 'Решить 5 задач по алгоритмам',
        })

        // Тогда: ИИ получает товары магазина и поинты существующих заданий
        expect(result).toEqual({
            ok: true,
            points: 250,
            reasoning: 'Сопоставимо с контрольной работой и стоимостью термокружки.',
        })
        expect(prismaMock.task.findMany).toHaveBeenCalledWith({
            where: { points: { gt: 0 } },
            select: { title: true, points: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
        })
        expect(estimateTaskPointsMock).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: 't1',
                title: 'Контрольная работа',
                description: 'Решить 5 задач по алгоритмам',
                storeProducts: STORE_PRODUCTS,
                existingTasks: [
                    { title: 'Контрольная', points: 200 },
                    { title: 'Реферат', points: 100 },
                ],
                provider: providerMock,
            })
        )
    })

    it('не должен вызывать ИИ для студента или старосты', async () => {
        // Дано: студент вызывает действие напрямую
        authMock.getCurrentUser.mockResolvedValue(STUDENT)

        // Когда: он передаёт название и описание
        const result = await estimateTaskPointsAction({
            title: 'Контрольная работа',
            description: 'Описание',
        })

        // Тогда: сервер отклоняет действие без обращения к ИИ
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe(
            'Только преподаватель или администратор может оценивать поинты'
        )
        expect(estimateTaskPointsMock).not.toHaveBeenCalled()
    })

    it('должен возвращать понятную ошибку при недоступности провайдера', async () => {
        // Дано: провайдер ИИ недоступен
        estimateTaskPointsMock.mockRejectedValue(new Error('provider down'))
        pointsEstimateErrorKindMock.mockReturnValue('provider_error')

        // Когда: преподаватель нажимает кнопку ИИ-оценки
        const result = await estimateTaskPointsAction({
            title: 'Контрольная работа',
            description: 'Описание',
        })

        // Тогда: понятное сообщение, поле поинтов остаётся ручным
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toContain('Не удалось получить оценку поинтов')
    })

    it('должен возвращать сообщение о лимите, если превышен дневной лимит', async () => {
        // Дано: доменная ошибка дневного лимита
        estimateTaskPointsMock.mockRejectedValue(
            new Error(
                'Дневной лимит токенов исчерпан (100000/100000). Попробуйте завтра (сброс в 00:00 UTC).'
            )
        )
        pointsEstimateErrorKindMock.mockReturnValue('daily_limit')

        // Когда: преподаватель запрашивает оценку
        const result = await estimateTaskPointsAction({
            title: 'Контрольная работа',
            description: 'Описание',
        })

        // Тогда: показывается сообщение о лимите
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toContain('Дневной лимит токенов исчерпан')
    })
})
