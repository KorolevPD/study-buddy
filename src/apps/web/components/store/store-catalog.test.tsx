import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const { redeemMock, refreshMock } = vi.hoisted(() => ({
    redeemMock: vi.fn(),
    refreshMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: refreshMock, push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('@/actions/store', () => ({ redeemItemAction: redeemMock }))

import { StoreCatalog, type StoreProduct, type StoreRedemption } from './store-catalog'

const ITEMS: StoreProduct[] = [
    { id: 'stickers', title: 'Стикерпак Study-Buddy', description: null, cost: 150 },
    { id: 'mug', title: 'Термокружка', description: null, cost: 500 },
]

const REDEMPTIONS: StoreRedemption[] = [
    {
        id: 'r1',
        itemTitle: 'Стикерпак Study-Buddy',
        cost: 150,
        promocode: 'ABCD1234',
        createdAtLabel: '10 декабря 2026',
        qrDataUrl: 'data:image/png;base64,QR1',
    },
]

const SUCCESS = {
    ok: true as const,
    redemption: {
        id: 'r-new',
        itemId: 'stickers',
        itemTitle: 'Стикерпак Study-Buddy',
        cost: 150,
        promocode: 'NEW12345',
        createdAt: '2026-12-17T10:00:00.000Z',
        qrDataUrl: 'data:image/png;base64,NEW',
    },
}

let writeText: ReturnType<typeof vi.fn>

beforeEach(() => {
    vi.clearAllMocks()
    // Base UI (диалоги) использует ResizeObserver/matchMedia — их нет в jsdom.
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        }
    )
    vi.stubGlobal(
        'matchMedia',
        vi.fn().mockImplementation((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }))
    )
    writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText },
    })
})

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('Каталог магазина', () => {
    it('должен показывать кнопку «Получить» вместо корзины и «Добавить в корзину»', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={0} items={ITEMS} redemptions={[]} />)

        // Тогда: иконки корзины нет, у каждого товара — кнопка «Получить»
        expect(screen.queryByTestId('store-cart-icon')).toBeNull()
        expect(
            screen.queryByRole('button', { name: 'Добавить в корзину' })
        ).toBeNull()
        expect(screen.getAllByRole('button', { name: 'Получить' })).toHaveLength(
            ITEMS.length
        )
    })

    it('должен блокировать кнопку и объяснять нехватку поинтов', () => {
        // Дано: баланс 200, товар «Термокружка» стоит 500
        render(<StoreCatalog pointsBalance={200} items={ITEMS} redemptions={[]} />)

        // Когда: студент смотрит на дорогой товар
        const mugCard = screen
            .getAllByRole('listitem')
            .find((item) => within(item).queryByText('Термокружка')) as HTMLElement
        const button = within(mugCard).getByRole('button', { name: 'Получить' })

        // Тогда: кнопка неактивна и рядом указана причина
        expect(button).toBeDisabled()
        expect(screen.getByTestId('store-insufficient-mug')).toHaveTextContent(
            'Недостаточно поинтов'
        )
        expect(button).toHaveAttribute('aria-describedby', 'store-hint-mug')
    })

    it('должен открывать диалог подтверждения с названием и стоимостью', () => {
        // Дано: баланса хватает на стикерпак
        render(<StoreCatalog pointsBalance={200} items={ITEMS} redemptions={[]} />)

        // Когда: студент нажимает «Получить» у доступного товара
        fireEvent.click(screen.getAllByRole('button', { name: 'Получить' })[0] as HTMLElement)

        // Тогда: открыт диалог с названием и стоимостью
        const dialog = screen.getByRole('alertdialog')
        expect(within(dialog).getByText('Получить товар?')).toBeInTheDocument()
        expect(within(dialog).getByText(/Стикерпак Study-Buddy/)).toBeInTheDocument()
        expect(within(dialog).getByText(/150 поинтов/)).toBeInTheDocument()
    })

    it('не должен менять данные при отмене подтверждения', () => {
        // Дано: открыт диалог подтверждения
        render(<StoreCatalog pointsBalance={200} items={ITEMS} redemptions={[]} />)
        fireEvent.click(screen.getAllByRole('button', { name: 'Получить' })[0] as HTMLElement)
        const dialog = screen.getByRole('alertdialog')

        // Когда: студент нажимает «Отмена»
        fireEvent.click(within(dialog).getByRole('button', { name: 'Отмена' }))

        // Тогда: диалог закрыт, получения не было
        expect(screen.queryByRole('alertdialog')).toBeNull()
        expect(redeemMock).not.toHaveBeenCalled()
    })

    it('должен показывать промокод в виде QR-кода и текста после подтверждения', async () => {
        // Дано: сервер успешно выдал награду
        redeemMock.mockResolvedValue(SUCCESS)
        render(<StoreCatalog pointsBalance={200} items={ITEMS} redemptions={[]} />)
        fireEvent.click(screen.getAllByRole('button', { name: 'Получить' })[0] as HTMLElement)
        const confirm = screen.getByRole('alertdialog')

        // Когда: студент подтверждает получение
        fireEvent.click(within(confirm).getByRole('button', { name: 'Получить' }))

        // Тогда: вызван Server Action с itemId и requestId
        await waitFor(() => expect(redeemMock).toHaveBeenCalledTimes(1))
        expect(redeemMock.mock.calls[0]?.[0]).toMatchObject({ itemId: 'stickers' })
        expect(typeof redeemMock.mock.calls[0]?.[0]?.requestId).toBe('string')

        // Тогда: открыт диалог с QR-кодом и промокодом как текстом
        const promo = await screen.findByRole('dialog')
        expect(within(promo).getByText('Ваш промокод')).toBeInTheDocument()
        expect(within(promo).getByAltText('QR-код промокода NEW12345')).toBeInTheDocument()
        expect(within(promo).getByLabelText('Промокод')).toHaveValue('NEW12345')
        // Тогда: серверные данные (баланс, история) обновлены
        expect(refreshMock).toHaveBeenCalled()
    })

    it('должен копировать промокод и показывать подтверждение копирования', async () => {
        // Дано: открыт экран с промокодом
        redeemMock.mockResolvedValue(SUCCESS)
        render(<StoreCatalog pointsBalance={200} items={ITEMS} redemptions={[]} />)
        fireEvent.click(screen.getAllByRole('button', { name: 'Получить' })[0] as HTMLElement)
        fireEvent.click(
            within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Получить' })
        )
        const promo = await screen.findByRole('dialog')

        // Когда: студент нажимает «Скопировать»
        fireEvent.click(within(promo).getByRole('button', { name: 'Скопировать' }))

        // Тогда: промокод попал в буфер обмена и интерфейс подтвердил копирование
        await waitFor(() => expect(writeText).toHaveBeenCalledWith('NEW12345'))
        expect(await within(promo).findByRole('button', { name: 'Скопировано' })).toBeInTheDocument()
    })

    it('должен показывать пустое состояние, если история пуста', () => {
        // Дано/Когда: студент ещё ничего не получал
        render(<StoreCatalog pointsBalance={0} items={ITEMS} redemptions={[]} />)

        // Тогда: блок истории показывает пустое состояние
        expect(screen.getByTestId('store-history-empty')).toBeInTheDocument()
        expect(screen.getByText('Пока ничего не получено')).toBeInTheDocument()
    })

    it('должен показывать полученные товары с названием, датой и потраченными поинтами', () => {
        // Дано/Когда: у студента есть полученный товар
        render(<StoreCatalog pointsBalance={0} items={ITEMS} redemptions={REDEMPTIONS} />)

        // Тогда: в блоке «Полученные товары» видны название, дата, поинты и действие
        const history = screen.getByTestId('store-history')
        expect(within(history).getByText('Стикерпак Study-Buddy')).toBeInTheDocument()
        expect(within(history).getByText(/10 декабря 2026/)).toBeInTheDocument()
        expect(within(history).getByText(/150 поинтов/)).toBeInTheDocument()
        expect(
            within(history).getByRole('button', { name: 'Показать QR' })
        ).toBeInTheDocument()
    })

    it('должен открывать тот же промокод при нажатии «Показать QR» в истории', async () => {
        // Дано: у студента есть полученный ранее товар
        render(<StoreCatalog pointsBalance={0} items={ITEMS} redemptions={REDEMPTIONS} />)

        // Когда: он нажимает «Показать QR»
        fireEvent.click(screen.getByRole('button', { name: 'Показать QR' }))

        // Тогда: открывается тот же промокод в виде QR-кода и текста
        const promo = await screen.findByRole('dialog')
        expect(within(promo).getByAltText('QR-код промокода ABCD1234')).toBeInTheDocument()
        expect(within(promo).getByLabelText('Промокод')).toHaveValue('ABCD1234')
    })

    it('должен раскладывать каталог в одну колонку на мобильном и три на десктопе', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={0} items={ITEMS} redemptions={REDEMPTIONS} />)

        // Тогда: сетка без горизонтальной прокрутки, элементы истории переносятся по строкам
        const grid = screen.getAllByRole('list')[0]
        expect(grid).toHaveClass('grid-cols-1')
        expect(grid).toHaveClass('lg:grid-cols-3')
    })
})
