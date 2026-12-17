import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'

const { requireUserMock, prismaMock, qrMock } = vi.hoisted(() => ({
    requireUserMock: vi.fn(),
    prismaMock: {
        marketplaceItem: { findMany: vi.fn() },
        redemption: { findMany: vi.fn() },
    },
    qrMock: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ requireUser: requireUserMock }))
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/store/promo-qr', () => ({ generatePromoQrDataUrl: qrMock }))
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('@/actions/store', () => ({ redeemItemAction: vi.fn() }))

import StorePage from './page'

const ITEMS = [
    { id: 'stickers', title: 'Стикерпак Study-Buddy', description: null, cost: 150 },
    { id: 'mug', title: 'Термокружка', description: null, cost: 500 },
]

const REDEMPTIONS = [
    {
        id: 'r1',
        itemTitle: 'Стикерпак Study-Buddy',
        cost: 150,
        promocode: 'ABCD1234',
        createdAt: new Date('2026-12-10T00:00:00Z'),
    },
]

const USER = {
    id: 'u1',
    email: 'anna@example.ru',
    name: 'Анна',
    role: 'STUDENT' as const,
    avatarUrl: null as string | null,
    groupId: null,
    programId: null,
    mustChangePassword: false,
    pointsBalance: 0,
}

async function renderPage(pointsBalance: number) {
    requireUserMock.mockResolvedValue({ ...USER, pointsBalance })
    const ui = await StorePage()
    return render(ui)
}

describe('Страница /store', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        prismaMock.marketplaceItem.findMany.mockResolvedValue(ITEMS)
        prismaMock.redemption.findMany.mockResolvedValue([])
        qrMock.mockResolvedValue('data:image/png;base64,QR')
    })

    it('должен открываться и показывать заголовок страницы магазина', async () => {
        // Дано: авторизованный пользователь
        // Когда: открывается /store
        await renderPage(0)

        // Тогда: страница отрендерена с заголовком «Магазин» без ошибок
        expect(screen.getByRole('heading', { name: 'Магазин' })).toBeInTheDocument()
    })

    it('должен показывать баланс поинтов, совпадающий с данными пользователя', async () => {
        // Дано: у пользователя тот же баланс, что и в профиле
        // Когда: открывается /store
        await renderPage(777)

        // Тогда: на странице магазина отображается этот же баланс
        expect(screen.getByTestId('store-points-balance')).toHaveTextContent('777 поинтов')
    })

    it('должен показывать каталог из активных товаров магазина', async () => {
        // Дано/Когда: открывается /store
        await renderPage(100)

        // Тогда: отображается контейнер каталога с товарами из БД
        const catalog = screen.getByTestId('store-catalog')
        expect(within(catalog).getAllByRole('listitem')).toHaveLength(ITEMS.length)
        expect(prismaMock.marketplaceItem.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { isActive: true } })
        )
    })

    it('должен показывать историю полученных товаров пользователя', async () => {
        // Дано: у пользователя есть полученная награда
        prismaMock.redemption.findMany.mockResolvedValue(REDEMPTIONS)

        // Когда: открывается /store
        await renderPage(0)

        // Тогда: история содержит товар с датой и действием «Показать QR»
        const history = screen.getByTestId('store-history')
        expect(within(history).getByText('Стикерпак Study-Buddy')).toBeInTheDocument()
        expect(within(history).getByText(/10 декабря 2026/)).toBeInTheDocument()
        expect(within(history).getByRole('button', { name: 'Показать QR' })).toBeInTheDocument()
        // Тогда: QR-код промокода собран на сервере
        expect(qrMock).toHaveBeenCalledWith('ABCD1234')
        expect(prismaMock.redemption.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { userId: 'u1' } })
        )
    })
})
