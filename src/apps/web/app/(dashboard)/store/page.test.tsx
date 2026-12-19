import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'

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
vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))
vi.mock('@/actions/store', () => ({
    redeemItemAction: vi.fn(),
    markRedemptionReceivedAction: vi.fn(),
}))

import StorePage from './page'

const ITEMS = [
    { id: 'coffee-free', title: 'Бесплатный кофе в столовой', description: null, cost: 100, image: 'coffee.png' },
    { id: 'stickers', title: 'Стикерпак Study-Buddy', description: null, cost: 150, image: 'stickerpack.png' },
    { id: 'keychain', title: 'Брелок', description: null, cost: 250, image: 'keychain.png' },
    { id: 'notebook', title: 'Блокнот с логотипом', description: null, cost: 350, image: 'notepad.png' },
    { id: 'mug', title: 'Термокружка', description: null, cost: 500, image: 'termalmug.png' },
    { id: 'longsleeve', title: 'Лонгслив Study-Buddy', description: null, cost: 800, image: 'longsleeve.png' },
]

const REDEMPTIONS = [
    {
        id: 'r1',
        itemTitle: 'Стикерпак Study-Buddy',
        cost: 150,
        promocode: 'ABCD1234',
        status: 'PENDING' as const,
        receivedAt: null,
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

    it('должен показывать каталог из шести активных товаров с изображениями', async () => {
        // Дано/Когда: открывается /store
        await renderPage(100)

        // Тогда: отображается контейнер каталога с товарами и изображениями из БД
        const catalog = screen.getByTestId('store-catalog')
        expect(within(catalog).getAllByRole('listitem')).toHaveLength(ITEMS.length)
        expect(screen.getByAltText('Брелок')).toHaveAttribute('src', '/keychain.png')
        expect(prismaMock.marketplaceItem.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { isActive: true } })
        )
    })

    it('должен показывать полученные товары со статусом в разделе «Полученные товары»', async () => {
        // Дано: у пользователя есть полученная награда
        prismaMock.redemption.findMany.mockResolvedValue(REDEMPTIONS)

        // Когда: открывается /store и выбирается раздел полученных товаров
        await renderPage(0)
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))

        // Тогда: раздел содержит товар с датой, статусом и действием «Показать QR»
        const received = screen.getByTestId('store-received-view')
        expect(within(received).getByText('Стикерпак Study-Buddy')).toBeInTheDocument()
        expect(within(received).getByText(/10 декабря 2026/)).toBeInTheDocument()
        expect(within(received).getByText('Ожидает получения')).toBeInTheDocument()
        expect(
            within(received).getByRole('button', { name: 'Показать QR' })
        ).toBeInTheDocument()
        // Тогда: QR-код промокода собран на сервере
        expect(qrMock).toHaveBeenCalledWith('ABCD1234')
        expect(prismaMock.redemption.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { userId: 'u1' } })
        )
    })
})
