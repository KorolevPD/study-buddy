import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, authMock, revalidatePathMock, qrMock } = vi.hoisted(() => ({
    prismaMock: {
        redemption: {
            findUnique: vi.fn(),
            create: vi.fn(),
            updateMany: vi.fn(),
        },
        marketplaceItem: { findUnique: vi.fn() },
        user: { updateMany: vi.fn(), findUnique: vi.fn() },
        $transaction: vi.fn(),
    },
    authMock: { getCurrentUser: vi.fn() },
    revalidatePathMock: vi.fn(),
    qrMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/auth', () => authMock)
vi.mock('next/cache', () => ({ revalidatePath: revalidatePathMock }))
vi.mock('@/lib/store/promo-qr', () => ({ generatePromoQrDataUrl: qrMock }))

import { markRedemptionReceivedAction, redeemItemAction } from './store'

const USER = {
    id: 'u1',
    email: 'student@urfu.ru',
    name: 'Студент',
    role: 'STUDENT' as const,
    avatarUrl: null,
    groupId: null,
    programId: null,
    mustChangePassword: false,
    pointsBalance: 1000,
}

const ITEM = {
    id: 'mug',
    title: 'Термокружка',
    description: null,
    cost: 500,
    image: 'termalmug.png',
    isActive: true,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
}

const REDEMPTION = {
    id: 'r1',
    userId: 'u1',
    itemId: 'mug',
    itemTitle: 'Термокружка',
    cost: 500,
    promocode: 'ABCD1234',
    requestId: 'req-1',
    status: 'PENDING' as const,
    receivedAt: null,
    createdAt: new Date('2026-12-17T10:00:00Z'),
}

const REQUEST = { itemId: 'mug', requestId: 'req-1' }

beforeEach(() => {
    vi.clearAllMocks()
    authMock.getCurrentUser.mockResolvedValue(USER)
    qrMock.mockResolvedValue('data:image/png;base64,QR')
    prismaMock.$transaction.mockImplementation(
        async (callback: (tx: typeof prismaMock) => unknown) => callback(prismaMock)
    )
    prismaMock.redemption.findUnique.mockResolvedValue(null)
    prismaMock.marketplaceItem.findUnique.mockResolvedValue(ITEM)
    prismaMock.user.updateMany.mockResolvedValue({ count: 1 })
    prismaMock.user.findUnique.mockResolvedValue({ pointsBalance: 1000 })
    prismaMock.redemption.updateMany.mockResolvedValue({ count: 1 })
    prismaMock.redemption.create.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => ({
            id: 'r-new',
            status: 'PENDING',
            receivedAt: null,
            createdAt: new Date('2026-12-17T10:00:00Z'),
            ...data,
        })
    )
})

describe('Получение товара из магазина', () => {
    it('не должен получать товар без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: клиент вызывает действие напрямую
        const result = await redeemItemAction(REQUEST)

        // Тогда: действие отклонено, транзакции и записи нет
        expect(result).toEqual({ ok: false, formError: 'Требуется авторизация' })
        expect(prismaMock.$transaction).not.toHaveBeenCalled()
        expect(prismaMock.redemption.create).not.toHaveBeenCalled()
    })

    it('должен отклонять запрос без идентификатора товара', async () => {
        // Дано/Когда: приходит запрос без itemId
        const result = await redeemItemAction({ itemId: '', requestId: 'req-1' })

        // Тогда: ошибка валидации, награда не создаётся
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Некорректный запрос')
        expect(result.fieldErrors?.itemId).toBeTruthy()
        expect(prismaMock.$transaction).not.toHaveBeenCalled()
    })

    it('должен списывать стоимость товара и создавать награду с промокодом A-Z0-9', async () => {
        // Дано: у студента 1000 поинтов, товар стоит 500
        // Когда: он подтверждает получение
        const result = await redeemItemAction(REQUEST)

        // Тогда: награда создана со статусом «Ожидает получения», результат успешен
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.redemption.promocode).toMatch(/^[A-Z0-9]{8}$/)
        expect(result.redemption.qrDataUrl).toBe('data:image/png;base64,QR')
        expect(result.redemption.cost).toBe(500)
        expect(result.redemption.itemTitle).toBe('Термокружка')
        expect(result.redemption.status).toBe('PENDING')
        expect(result.redemption.createdAt).toBe('2026-12-17T10:00:00.000Z')

        // Тогда: поинты списаны атомарно с условием «баланса хватает»
        expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
            where: { id: 'u1', pointsBalance: { gte: 500 } },
            data: { pointsBalance: { decrement: 500 } },
        })

        // Тогда: запись создана со снимком названия/стоимости и ключом идемпотентности
        const createArg = prismaMock.redemption.create.mock.calls[0]?.[0]
        expect(createArg?.data).toMatchObject({
            userId: 'u1',
            itemId: 'mug',
            itemTitle: 'Термокружка',
            cost: 500,
            requestId: 'req-1',
        })
        expect(revalidatePathMock).toHaveBeenCalledWith('/store')
    })

    it('должен возвращать недостающую сумму, если баланса меньше стоимости', async () => {
        // Дано: у студента 100 поинтов, товар стоит 500
        authMock.getCurrentUser.mockResolvedValue({ ...USER, pointsBalance: 100 })

        // Когда: он пытается получить товар
        const result = await redeemItemAction(REQUEST)

        // Тогда: понятная ошибка с точной недостающей суммой, награда не создаётся
        expect(result).toEqual({
            ok: false,
            formError: 'Недостаточно поинтов: не хватает 400 поинтов',
            missingPoints: 400,
        })
        expect(prismaMock.$transaction).not.toHaveBeenCalled()
    })

    it('должен возвращать недостающую сумму, если баланс изменился до подтверждения', async () => {
        // Дано: по данным сессии поинтов хватает, но в момент списания их уже нет
        prismaMock.user.updateMany.mockResolvedValue({ count: 0 })
        prismaMock.user.findUnique.mockResolvedValue({ pointsBalance: 450 })

        // Когда: сервер обрабатывает подтверждение
        const result = await redeemItemAction(REQUEST)

        // Тогда: списания и записи нет, показана недостающая сумма
        expect(result).toEqual({
            ok: false,
            formError: 'Недостаточно поинтов: не хватает 50 поинтов',
            missingPoints: 50,
        })
        expect(prismaMock.redemption.create).not.toHaveBeenCalled()
    })

    it('должен возвращать уже созданную награду при повторной отправке того же запроса', async () => {
        // Дано: награда с таким requestId уже создана (двойное нажатие)
        prismaMock.redemption.findUnique.mockResolvedValue(REDEMPTION)

        // Когда: приходит повторный запрос с тем же requestId
        const result = await redeemItemAction(REQUEST)

        // Тогда: возвращается та же награда, повторного списания нет
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.redemption.promocode).toBe('ABCD1234')
        expect(prismaMock.$transaction).not.toHaveBeenCalled()
    })

    it('должен повторять генерацию промокода при коллизии unique', async () => {
        // Дано: первый create падает с P2002 (совпадение промокода)
        prismaMock.redemption.create
            .mockRejectedValueOnce({ code: 'P2002' })
            .mockImplementationOnce(
                async ({ data }: { data: Record<string, unknown> }) => ({
                    id: 'r-ok',
                    status: 'PENDING',
                    receivedAt: null,
                    createdAt: new Date('2026-12-17T10:00:00Z'),
                    ...data,
                })
            )

        // Когда: студент получает товар
        const result = await redeemItemAction(REQUEST)

        // Тогда: награда всё равно создана
        expect(result.ok).toBe(true)
        expect(prismaMock.redemption.create).toHaveBeenCalledTimes(2)
    })

    it('должен возвращать ошибку, если товар не найден или неактивен', async () => {
        // Дано: товар отключён
        prismaMock.marketplaceItem.findUnique.mockResolvedValue({ ...ITEM, isActive: false })

        // Когда: студент пытается его получить
        const result = await redeemItemAction(REQUEST)

        // Тогда: товар не выдаётся
        expect(result).toEqual({ ok: false, formError: 'Товар не найден' })
        expect(prismaMock.$transaction).not.toHaveBeenCalled()
    })
})

describe('Отметка награды полученной', () => {
    it('не должен отмечать награду без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: клиент вызывает действие напрямую
        const result = await markRedemptionReceivedAction({ redemptionId: 'r1' })

        // Тогда: действие отклонено, статус не меняется
        expect(result).toEqual({ ok: false, formError: 'Требуется авторизация' })
        expect(prismaMock.redemption.updateMany).not.toHaveBeenCalled()
    })

    it('должен отклонять запрос без идентификатора награды', async () => {
        // Дано/Когда: приходит пустой redemptionId
        const result = await markRedemptionReceivedAction({ redemptionId: '' })

        // Тогда: ошибка валидации, статус не меняется
        expect(result).toEqual({ ok: false, formError: 'Некорректный запрос' })
        expect(prismaMock.redemption.updateMany).not.toHaveBeenCalled()
    })

    it('не должен отмечать чужую награду', async () => {
        // Дано: награда принадлежит другому пользователю
        prismaMock.redemption.findUnique.mockResolvedValue({ ...REDEMPTION, userId: 'other' })

        // Когда: студент пытается отметить её полученной
        const result = await markRedemptionReceivedAction({ redemptionId: 'r1' })

        // Тогда: операция отклонена
        expect(result).toEqual({ ok: false, formError: 'Награда не найдена' })
        expect(prismaMock.redemption.updateMany).not.toHaveBeenCalled()
    })

    it('должен переводить награду «Ожидает получения» в «Получен»', async () => {
        // Дано: награда текущего пользователя в статусе PENDING
        prismaMock.redemption.findUnique.mockResolvedValue(REDEMPTION)

        // Когда: статус меняется простым механизмом
        const result = await markRedemptionReceivedAction({ redemptionId: 'r1' })

        // Тогда: статус обновлён только при условии PENDING
        expect(result).toEqual({ ok: true, id: 'r1', status: 'RECEIVED' })
        expect(prismaMock.redemption.updateMany).toHaveBeenCalledWith({
            where: { id: 'r1', userId: 'u1', status: 'PENDING' },
            data: { status: 'RECEIVED', receivedAt: expect.any(Date) },
        })
        expect(revalidatePathMock).toHaveBeenCalledWith('/store')
    })

    it('должен блокировать повторную отметку уже полученной награды', async () => {
        // Дано: награда уже имеет статус «Получен»
        prismaMock.redemption.findUnique.mockResolvedValue({
            ...REDEMPTION,
            status: 'RECEIVED',
        })

        // Когда: предпринимается повторная отметка
        const result = await markRedemptionReceivedAction({ redemptionId: 'r1' })

        // Тогда: статус не меняется, новая запись не создаётся
        expect(result).toEqual({ ok: false, formError: 'Товар уже получен' })
        expect(prismaMock.redemption.updateMany).not.toHaveBeenCalled()
    })

    it('должен блокировать повторную отметку при гонке условий', async () => {
        // Дано: статус стал RECEIVED параллельно (условие PENDING не сработало)
        prismaMock.redemption.findUnique.mockResolvedValue(REDEMPTION)
        prismaMock.redemption.updateMany.mockResolvedValue({ count: 0 })

        // Когда: сервер обрабатывает повторную отметку
        const result = await markRedemptionReceivedAction({ redemptionId: 'r1' })

        // Тогда: операция блокируется на уровне серверной логики
        expect(result).toEqual({ ok: false, formError: 'Товар уже получен' })
    })
})
