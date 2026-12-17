import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, authMock, revalidatePathMock, qrMock } = vi.hoisted(() => ({
    prismaMock: {
        redemption: { findUnique: vi.fn(), create: vi.fn() },
        marketplaceItem: { findUnique: vi.fn() },
        user: { updateMany: vi.fn() },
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

import { redeemItemAction } from './store'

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
    prismaMock.redemption.create.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => ({
            id: 'r-new',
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

        // Тогда: награда создана, результат успешен
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.redemption.promocode).toMatch(/^[A-Z0-9]{8}$/)
        expect(result.redemption.qrDataUrl).toBe('data:image/png;base64,QR')
        expect(result.redemption.cost).toBe(500)
        expect(result.redemption.itemTitle).toBe('Термокружка')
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

    it('должен возвращать «Недостаточно поинтов», если баланса меньше стоимости', async () => {
        // Дано: у студента 100 поинтов, товар стоит 500
        authMock.getCurrentUser.mockResolvedValue({ ...USER, pointsBalance: 100 })

        // Когда: он пытается получить товар
        const result = await redeemItemAction(REQUEST)

        // Тогда: понятная ошибка, награда не создаётся
        expect(result).toEqual({ ok: false, formError: 'Недостаточно поинтов' })
        expect(prismaMock.$transaction).not.toHaveBeenCalled()
    })

    it('должен возвращать «Недостаточно поинтов», если баланс изменился до подтверждения', async () => {
        // Дано: по данным сессии поинтов хватает, но в момент списания их уже нет
        prismaMock.user.updateMany.mockResolvedValue({ count: 0 })

        // Когда: сервер обрабатывает подтверждение
        const result = await redeemItemAction(REQUEST)

        // Тогда: списания и записи нет, показана ошибка
        expect(result).toEqual({ ok: false, formError: 'Недостаточно поинтов' })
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
