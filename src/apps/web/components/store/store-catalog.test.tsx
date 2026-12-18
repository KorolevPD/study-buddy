import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const { redeemMock, markReceivedMock, refreshMock } = vi.hoisted(() => ({
    redeemMock: vi.fn(),
    markReceivedMock: vi.fn(),
    refreshMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: refreshMock, push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))
vi.mock('@/actions/store', () => ({
    redeemItemAction: redeemMock,
    markRedemptionReceivedAction: markReceivedMock,
}))

import { StoreCatalog, type StoreProduct, type StoreRedemption } from './store-catalog'

const ITEMS: StoreProduct[] = [
    {
        id: 'coffee-free',
        title: 'Бесплатный кофе в столовой',
        description: null,
        cost: 100,
        image: 'coffee.png',
    },
    {
        id: 'stickers',
        title: 'Стикерпак Study-Buddy',
        description: null,
        cost: 150,
        image: 'stickerpack.png',
    },
    {
        id: 'keychain',
        title: 'Брелок',
        description: null,
        cost: 250,
        image: 'keychain.png',
    },
    {
        id: 'notebook',
        title: 'Блокнот с логотипом',
        description: null,
        cost: 350,
        image: 'notepad.png',
    },
    {
        id: 'mug',
        title: 'Термокружка',
        description: null,
        cost: 500,
        image: 'termalmug.png',
    },
    {
        id: 'longsleeve',
        title: 'Лонгслив Study-Buddy',
        description: null,
        cost: 800,
        image: 'longsleeve.png',
    },
]

const REDEMPTIONS: StoreRedemption[] = [
    {
        id: 'r1',
        itemTitle: 'Стикерпак Study-Buddy',
        cost: 150,
        promocode: 'ABCD1234',
        status: 'PENDING',
        createdAtLabel: '10 декабря 2026',
        receivedAtLabel: null,
        qrDataUrl: 'data:image/png;base64,QR1',
    },
    {
        id: 'r2',
        itemTitle: 'Термокружка',
        cost: 500,
        promocode: 'WXYZ9876',
        status: 'RECEIVED',
        createdAtLabel: '1 декабря 2026',
        receivedAtLabel: '2 декабря 2026',
        qrDataUrl: 'data:image/png;base64,QR2',
    },
]

const SUCCESS = {
    ok: true as const,
    redemption: {
        id: 'r-new',
        itemId: 'coffee-free',
        itemTitle: 'Бесплатный кофе в столовой',
        cost: 100,
        promocode: 'NEW12345',
        status: 'PENDING' as const,
        createdAt: '2026-12-17T10:00:00.000Z',
        qrDataUrl: 'data:image/png;base64,NEW',
    },
}

const MARK_SUCCESS = { ok: true as const, id: 'r1', status: 'RECEIVED' as const }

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

/** Открывает каталог по умолчанию и возвращает карточку товара по названию. */
function renderCatalog(pointsBalance: number, redemptions: StoreRedemption[] = []) {
    render(
        <StoreCatalog
            pointsBalance={pointsBalance}
            items={ITEMS}
            redemptions={redemptions}
        />
    )
}

function itemCard(title: string): HTMLElement {
    const grid = screen.getByTestId('store-catalog-grid')
    return within(grid)
        .getAllByRole('listitem')
        .find((item) => within(item).queryByText(title)) as HTMLElement
}

/** Карточка полученного товара по названию в разделе «Полученные товары». */
function receivedCard(title: string): HTMLElement {
    const list = screen.getByTestId('store-received-view')
    return within(list)
        .getAllByRole('listitem')
        .find((item) => within(item).queryByText(title)) as HTMLElement
}

/** Открывает QR-код конкретного полученного товара. */
function openQr(title: string) {
    fireEvent.click(
        within(receivedCard(title)).getByRole('button', { name: 'Показать QR' })
    )
}

describe('Магазин: переключение каталога и полученных товаров', () => {
    it('должен показывать кнопку «Полученные товары» вместо иконки меню', () => {
        // Дано/Когда: открыт каталог магазина
        renderCatalog(0)

        // Тогда: в шапке есть кнопка перехода и нет иконки меню
        expect(
            screen.getByRole('button', { name: 'Полученные товары' })
        ).toBeInTheDocument()
        expect(screen.queryByTestId('store-menu-icon')).toBeNull()
    })

    it('должен заменять каталог списком полученных товаров в том же окне', () => {
        // Дано: открыт каталог
        renderCatalog(0, REDEMPTIONS)

        // Когда: студент нажимает «Полученные товары»
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))

        // Тогда: каталог скрыт, показан список полученных товаров в том же окне
        expect(screen.queryByTestId('store-catalog-grid')).toBeNull()
        expect(screen.getByTestId('store-received-view')).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: 'В каталог' })
        ).toBeInTheDocument()
    })

    it('должен возвращать каталог при выборе возврата из полученных товаров', () => {
        // Дано: открыт список полученных товаров
        renderCatalog(0, REDEMPTIONS)
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))

        // Когда: студент выбирает возврат в каталог
        fireEvent.click(screen.getByRole('button', { name: 'В каталог' }))

        // Тогда: снова отображается каталог товаров
        expect(screen.getByTestId('store-catalog-grid')).toBeInTheDocument()
        expect(screen.queryByTestId('store-received-view')).toBeNull()
    })

    it('не должен показывать отдельный нижний блок «Полученные товары»', () => {
        // Дано/Когда: открыт каталог
        renderCatalog(500, REDEMPTIONS)

        // Тогда: отдельного блока истории нет, полученные товары скрыты до перехода
        expect(screen.queryByTestId('store-history')).toBeNull()
        expect(screen.queryByTestId('store-received-view')).toBeNull()
    })
})

describe('Магазин: каталог', () => {
    it('должен показывать шесть товаров с изображениями из public', () => {
        // Дано/Когда: открыт каталог
        renderCatalog(0)

        // Тогда: в сетке ровно шесть товаров, у каждого — своё изображение
        expect(within(screen.getByTestId('store-catalog-grid')).getAllByRole('listitem'))
            .toHaveLength(6)
        expect(screen.getByAltText('Бесплатный кофе в столовой')).toHaveAttribute(
            'src',
            '/coffee.png'
        )
        expect(screen.getByAltText('Стикерпак Study-Buddy')).toHaveAttribute(
            'src',
            '/stickerpack.png'
        )
        expect(screen.getByAltText('Брелок')).toHaveAttribute('src', '/keychain.png')
        expect(screen.getByAltText('Блокнот с логотипом')).toHaveAttribute(
            'src',
            '/notepad.png'
        )
        expect(screen.getByAltText('Термокружка')).toHaveAttribute('src', '/termalmug.png')
        expect(screen.getByAltText('Лонгслив Study-Buddy')).toHaveAttribute(
            'src',
            '/longsleeve.png'
        )
    })

    it('не должен показывать товар «Промокод на кофе»', () => {
        // Дано/Когда: открыт каталог
        renderCatalog(1000)

        // Тогда: товара «Промокод на кофе» в каталоге нет
        expect(screen.queryByText('Промокод на кофе')).toBeNull()
    })

    it('должен блокировать кнопку и указывать точную недостающую сумму', () => {
        // Дано: баланс 200, товар «Термокружка» стоит 500
        renderCatalog(200)

        // Когда: студент смотрит на дорогой товар
        const mugCard = itemCard('Термокружка')
        const button = within(mugCard).getByRole('button', { name: 'Получить' })

        // Тогда: кнопка неактивна и рядом показана недостающая сумма
        expect(button).toBeDisabled()
        expect(screen.getByTestId('store-insufficient-mug')).toHaveTextContent(
            'Недостаточно поинтов: не хватает 300 поинтов'
        )
    })
})

describe('Магазин: подтверждение покупки', () => {
    it('должен открывать диалог с названием, стоимостью и текущим балансом', () => {
        // Дано: баланса хватает на бесплатный кофе
        renderCatalog(200)

        // Когда: студент нажимает «Получить» у доступного товара
        fireEvent.click(
            within(itemCard('Бесплатный кофе в столовой')).getByRole('button', {
                name: 'Получить',
            })
        )

        // Тогда: открыт диалог с названием, стоимостью и балансом
        const dialog = screen.getByRole('alertdialog')
        expect(within(dialog).getByText('Получить товар?')).toBeInTheDocument()
        expect(within(dialog).getByText(/Бесплатный кофе в столовой/)).toBeInTheDocument()
        expect(within(dialog).getByText(/100 поинтов/)).toBeInTheDocument()
        expect(within(dialog).getByTestId('store-confirm-balance')).toHaveTextContent(
            '200 поинтов'
        )
    })

    it('не должен менять данные при отмене подтверждения', () => {
        // Дано: открыт диалог подтверждения
        renderCatalog(200)
        fireEvent.click(
            within(itemCard('Бесплатный кофе в столовой')).getByRole('button', {
                name: 'Получить',
            })
        )
        const dialog = screen.getByRole('alertdialog')

        // Когда: студент нажимает «Отмена»
        fireEvent.click(within(dialog).getByRole('button', { name: 'Отмена' }))

        // Тогда: диалог закрыт, получения не было
        expect(screen.queryByRole('alertdialog')).toBeNull()
        expect(redeemMock).not.toHaveBeenCalled()
    })

    it('должен списывать поинты один раз и показывать QR со статусом «Ожидает получения»', async () => {
        // Дано: сервер успешно выдал награду
        redeemMock.mockResolvedValue(SUCCESS)
        renderCatalog(200)
        fireEvent.click(
            within(itemCard('Бесплатный кофе в столовой')).getByRole('button', {
                name: 'Получить',
            })
        )
        const confirm = screen.getByRole('alertdialog')

        // Когда: студент подтверждает получение
        fireEvent.click(within(confirm).getByRole('button', { name: 'Получить' }))

        // Тогда: вызван Server Action один раз с itemId и requestId
        await waitFor(() => expect(redeemMock).toHaveBeenCalledTimes(1))
        expect(redeemMock.mock.calls[0]?.[0]).toMatchObject({ itemId: 'coffee-free' })
        expect(typeof redeemMock.mock.calls[0]?.[0]?.requestId).toBe('string')

        // Тогда: открыт диалог с QR-кодом, промокодом и статусом
        const promo = await screen.findByRole('dialog')
        expect(within(promo).getByText('Ваш промокод')).toBeInTheDocument()
        expect(within(promo).getByAltText('QR-код промокода NEW12345')).toBeInTheDocument()
        expect(within(promo).getByLabelText('Промокод')).toHaveValue('NEW12345')
        expect(within(promo).getByTestId('store-promo-status')).toHaveTextContent(
            'Ожидает получения'
        )
        // Тогда: серверные данные (баланс, раздел полученных) обновлены
        expect(refreshMock).toHaveBeenCalled()
    })

    it('должен показывать недостающую сумму, если баланс изменился до подтверждения', async () => {
        // Дано: сервер отклонил покупку из-за нехватки поинтов
        redeemMock.mockResolvedValue({
            ok: false,
            formError: 'Недостаточно поинтов: не хватает 50 поинтов',
            missingPoints: 50,
        })
        renderCatalog(200)
        fireEvent.click(
            within(itemCard('Бесплатный кофе в столовой')).getByRole('button', {
                name: 'Получить',
            })
        )
        const confirm = screen.getByRole('alertdialog')

        // Когда: сервер обрабатывает подтверждение
        fireEvent.click(within(confirm).getByRole('button', { name: 'Получить' }))

        // Тогда: показано сообщение «Недостаточно поинтов» с точной суммой
        expect(
            await within(confirm).findByText('Недостаточно поинтов: не хватает 50 поинтов')
        ).toBeInTheDocument()
    })
})

describe('Магазин: раздел полученных товаров', () => {
    it('должен показывать статусы «Ожидает получения» и «Получен»', () => {
        // Дано: у студента товары с разными статусами
        renderCatalog(0, REDEMPTIONS)

        // Когда: студент открывает раздел «Полученные товары»
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))

        // Тогда: для каждого товара показан его статус
        expect(screen.getByTestId('store-status-r1')).toHaveTextContent('Ожидает получения')
        expect(screen.getByTestId('store-status-r2')).toHaveTextContent('Получен')
    })

    it('должен показывать пустое состояние, если история пуста', () => {
        // Дано/Когда: студент ещё ничего не получал
        renderCatalog(0, [])
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))

        // Тогда: раздел показывает пустое состояние
        expect(screen.getByTestId('store-received-empty')).toBeInTheDocument()
        expect(screen.getByText('Пока ничего не получено')).toBeInTheDocument()
    })

    it('должен открывать тот же сохранённый QR при повторном просмотре', async () => {
        // Дано: у студента есть полученный ранее товар
        renderCatalog(0, REDEMPTIONS)
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))

        // Когда: он нажимает «Показать QR»
        openQr('Стикерпак Study-Buddy')

        // Тогда: открывается тот же промокод, повторного списания нет
        const promo = await screen.findByRole('dialog')
        expect(within(promo).getByAltText('QR-код промокода ABCD1234')).toBeInTheDocument()
        expect(within(promo).getByLabelText('Промокод')).toHaveValue('ABCD1234')
        expect(redeemMock).not.toHaveBeenCalled()
    })

    it('не должен менять покупку при закрытии окна QR', async () => {
        // Дано: открыто окно с QR-кодом полученного товара
        renderCatalog(0, REDEMPTIONS)
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))
        openQr('Стикерпак Study-Buddy')
        const promo = await screen.findByRole('dialog')

        // Когда: студент закрывает окно
        fireEvent.click(within(promo).getByRole('button', { name: 'Закрыть' }))

        // Тогда: окно закрыто, покупка не отменена
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        expect(redeemMock).not.toHaveBeenCalled()
    })
})

describe('Магазин: смена статуса на «Получен»', () => {
    it('должен отмечать товар полученным простым механизмом', async () => {
        // Дано: открыт QR товара со статусом «Ожидает получения»
        markReceivedMock.mockResolvedValue(MARK_SUCCESS)
        renderCatalog(0, REDEMPTIONS)
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))
        openQr('Стикерпак Study-Buddy')
        const promo = await screen.findByRole('dialog')

        // Когда: статус меняется на «Получен»
        fireEvent.click(
            within(promo).getByRole('button', { name: 'Отметить как получен' })
        )

        // Тогда: вызван Server Action и статус обновился
        await waitFor(() =>
            expect(markReceivedMock).toHaveBeenCalledWith({ redemptionId: 'r1' })
        )
        expect(within(promo).getByTestId('store-promo-status')).toHaveTextContent('Получен')
        // Тогда: кнопка повторной отметки больше не показывается
        expect(
            within(promo).queryByRole('button', { name: 'Отметить как получен' })
        ).toBeNull()
        expect(refreshMock).toHaveBeenCalled()
    })

    it('не должен позволять повторно отметить уже полученный товар', async () => {
        // Дано: товар уже имеет статус «Получен»
        renderCatalog(0, REDEMPTIONS)
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))

        // Когда: студент открывает QR уже полученного товара
        const receivedCard = within(screen.getByTestId('store-received-view'))
            .getAllByRole('listitem')
            .find((item) => within(item).queryByText('Термокружка')) as HTMLElement
        fireEvent.click(within(receivedCard).getByRole('button', { name: 'Показать QR' }))

        // Тогда: действие повторной отметки недоступно
        const promo = await screen.findByRole('dialog')
        expect(
            within(promo).queryByRole('button', { name: 'Отметить как получен' })
        ).toBeNull()
        expect(markReceivedMock).not.toHaveBeenCalled()
    })

    it('должен показывать ошибку сервера при повторной отметке', async () => {
        // Дано: сервер блокирует повторную отметку
        markReceivedMock.mockResolvedValue({
            ok: false,
            formError: 'Товар уже получен',
        })
        renderCatalog(0, REDEMPTIONS)
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))
        openQr('Стикерпак Study-Buddy')
        const promo = await screen.findByRole('dialog')

        // Когда: студент пытается отметить повторно
        fireEvent.click(
            within(promo).getByRole('button', { name: 'Отметить как получен' })
        )

        // Тогда: показана понятная ошибка, статус не меняется
        expect(await within(promo).findByText('Товар уже получен')).toBeInTheDocument()
    })
})

describe('Магазин: заголовок раздела', () => {
    it('должен показывать заголовок «Каталог» в обычном регистре по центру карточки', () => {
        // Дано/Когда: открыт каталог
        renderCatalog(0)

        // Тогда: заголовок — «Каталог» обычным регистром, а не заглавными буквами
        const heading = screen.getByRole('heading', { name: 'Каталог' })
        expect(heading).toBeInTheDocument()
        expect(screen.queryByText('КАТАЛОГ')).toBeNull()

        // Тогда: заголовок выровнен по центру карточки
        expect(heading).toHaveClass('text-center')
    })

    it('должен показывать заголовок «Полученные товары» в обычном регистре после переключения', () => {
        // Дано: открыт каталог
        renderCatalog(0)

        // Когда: студент открывает раздел «Полученные товары»
        fireEvent.click(screen.getByRole('button', { name: 'Полученные товары' }))

        // Тогда: заголовок — «Полученные товары» обычным регистром, а не заглавными
        const heading = screen.getByRole('heading', { name: 'Полученные товары' })
        expect(heading).toBeInTheDocument()
        expect(screen.queryByText('ПОЛУЧЕННЫЕ ТОВАРЫ')).toBeNull()

        // Тогда: заголовок выровнен по центру карточки
        expect(heading).toHaveClass('text-center')
    })

    it('должен набирать заголовок шрифтом разделов без избыточного межбуквенного интервала', () => {
        // Дано/Когда: открыт каталог
        renderCatalog(0)

        // Тогда: заголовок — стандартным шрифтом заголовков разделов (font-heading),
        // как в остальных разделах сайта
        const heading = screen.getByRole('heading', { name: 'Каталог' })
        expect(heading).toHaveClass('font-heading')

        // Тогда: избыточный межбуквенный интервал убран
        expect(heading).not.toHaveClass('tracking-[0.35em]')
        expect(heading).toHaveClass('tracking-tight')
    })

    it('должен центрировать заголовок независимо от положения кнопки переключения', () => {
        // Дано/Когда: открыт каталог
        renderCatalog(0)

        // Тогда: шапка построена на симметричных колонках — заголовок стоит по центру
        // всей карточки, а не в колонке, зависящей от ширины кнопки
        const header = screen.getByTestId('store-catalog-header')
        expect(header).toHaveClass('sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]')

        // Тогда: кнопка и заголовок — соседи в шапке, кнопка прижата к левому краю
        const button = screen.getByRole('button', { name: 'Полученные товары' })
        expect(header).toContainElement(button)
        expect(button).toHaveClass('self-start')
    })

    it('не должен менять текст и расположение кнопки переключения', () => {
        // Дано/Когда: открыт каталог
        renderCatalog(0)

        // Тогда: кнопка переключения осталась в шапке и с прежним текстом
        const header = screen.getByTestId('store-catalog-header')
        const button = within(header).getByRole('button', { name: 'Полученные товары' })
        expect(button).toBeInTheDocument()

        // Когда: студент переключает раздел
        fireEvent.click(button)

        // Тогда: текст кнопки сменился на «В каталог», как и прежде
        expect(
            within(header).getByRole('button', { name: 'В каталог' })
        ).toBeInTheDocument()
    })
})
