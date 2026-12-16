/* eslint-disable @next/next/no-img-element */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const { pathMock } = vi.hoisted(() => ({ pathMock: { current: '/dashboard' } }))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
    usePathname: () => pathMock.current,
}))
vi.mock('@/actions/auth', () => ({ logoutAction: vi.fn() }))
vi.mock('@/components/theme-toggle', () => ({
    ThemeToggle: () => <button type="button" aria-label="Тема оформления" />,
}))
vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

import { AppShell } from './app-shell'
import type { ChatNavItem } from './sidebar-nav'

const USER = { name: 'Анна', avatarUrl: null as string | null }
const CHATS: ChatNavItem[] = [
    { taskId: 't1', title: 'Математика' },
    { taskId: 't2', title: 'История' },
]

function renderShell(chats: ChatNavItem[] = CHATS, path = '/dashboard') {
    pathMock.current = path
    return render(
        <AppShell user={USER} chats={chats}>
            <div>контент</div>
        </AppShell>
    )
}

/** Открывает мобильную шторку кнопкой-гамбургером. */
async function openMobileMenu() {
    fireEvent.click(screen.getByRole('button', { name: 'Открыть меню' }))
    return screen.findByRole('dialog')
}

describe('Боковая панель: развёрнутое состояние', () => {
    beforeEach(() => vi.clearAllMocks())

    it('должен показывать иконку переключения, пункты меню, заголовок и список чатов', () => {
        // Дано: авторизованный пользователь с чатами
        // Когда: рендерится панель на десктопе
        renderShell()

        // Тогда: видны кнопка сворачивания и пункты разделов
        expect(screen.getByRole('button', { name: 'Свернуть панель' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Дашборд' })).toHaveAttribute(
            'href',
            '/dashboard'
        )
        expect(screen.getByRole('link', { name: 'Календарь' })).toHaveAttribute(
            'href',
            '/calendar'
        )

        // Тогда: заголовок «Чаты» и оба чата видны
        expect(screen.getByRole('heading', { name: 'Чаты' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Математика' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'История' })).toBeInTheDocument()
    })

    it('должен брать фон и текст панели из токенов sidebar, чтобы они оставались читаемыми', () => {
        // Дано/Когда: панель развёрнута на десктопе
        renderShell()

        // Тогда: фон затемняется токеном `--sidebar`, а текст на нём — `--sidebar-foreground`
        //         (значения затемнены в globals.css для обеих тем — Issue #67)
        const sidebar = screen.getByTestId('app-sidebar')
        expect(sidebar).toHaveClass('bg-sidebar')
        expect(sidebar).toHaveClass('text-sidebar-foreground')
    })

    it('должен выделять заголовок «Чаты» и отделять список разделителем', () => {
        // Дано/Когда: панель развёрнута
        renderShell()

        // Тогда: заголовок полужирный, приглушённый и того же размера, что пункты
        const heading = screen.getByRole('heading', { name: 'Чаты' })
        expect(heading).toHaveClass('font-semibold')
        expect(heading).toHaveClass('text-muted-foreground')
        expect(heading).toHaveClass('text-sm')

        // Тогда: перед списком чатов есть разделитель
        expect(screen.getByRole('separator')).toBeInTheDocument()
    })

    it('должен показывать по одному пункту на каждую задачу с историей ИИ', () => {
        // Дано/Когда: у пользователя две задачи с историей
        renderShell()

        // Тогда: в списке чатов ровно два элемента, ведущих на страницы задач
        const items = within(screen.getByRole('list', { name: 'Список чатов' })).getAllByRole(
            'listitem'
        )
        expect(items).toHaveLength(2)
        expect(screen.getByRole('link', { name: 'Математика' })).toHaveAttribute(
            'href',
            '/tasks/t1'
        )
        expect(screen.getByRole('link', { name: 'История' })).toHaveAttribute(
            'href',
            '/tasks/t2'
        )
    })

    it('должен показывать заголовок «Чаты» и пустой список, если чатов нет', () => {
        // Дано/Когда: у пользователя нет ни одного чата
        renderShell([])

        // Тогда: заголовок виден, список пуст, без ошибок
        expect(screen.getByRole('heading', { name: 'Чаты' })).toBeInTheDocument()
        expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    })

    it('должен вести на страницу магазина по пункту «Магазин»', () => {
        // Дано/Когда: панель развёрнута, страница магазина уже существует (#64)
        renderShell()

        // Тогда: пункт — рабочая ссылка на /store, а не заглушка
        expect(screen.getByRole('link', { name: 'Магазин' })).toHaveAttribute('href', '/store')
        expect(screen.queryByRole('button', { name: 'Магазин' })).not.toBeInTheDocument()
    })
})

describe('Боковая панель: свёрнутое состояние', () => {
    beforeEach(() => vi.clearAllMocks())

    it('должен оставлять только иконки, скрывая названия, заголовок и список чатов', () => {
        // Дано/Когда: панель развёрнута, пользователь сворачивает её
        renderShell()
        fireEvent.click(screen.getByRole('button', { name: 'Свернуть панель' }))

        // Тогда: названия и заголовок скрыты
        expect(screen.queryByText('Дашборд')).not.toBeInTheDocument()
        expect(screen.queryByText('Календарь')).not.toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: 'Чаты' })).not.toBeInTheDocument()
        expect(screen.queryByText('Математика')).not.toBeInTheDocument()

        // Тогда: остаются иконки-ссылки разделов и отдельная иконка «Чаты»
        expect(screen.getByRole('link', { name: 'Дашборд' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Календарь' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Чаты' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Развернуть панель' })).toBeInTheDocument()
    })

    it('должен разворачивать панель при нажатии на иконку «Чаты»', () => {
        // Дано: панель свёрнута
        renderShell()
        fireEvent.click(screen.getByRole('button', { name: 'Свернуть панель' }))

        // Когда: пользователь нажимает иконку «Чаты»
        fireEvent.click(screen.getByRole('button', { name: 'Чаты' }))

        // Тогда: панель снова развёрнута — заголовок и список чатов вернулись
        expect(screen.getByRole('heading', { name: 'Чаты' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Математика' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Свернуть панель' })).toBeInTheDocument()
    })

    it('должен не блокировать переходы по разделу в свёрнутом состоянии', () => {
        // Дано: панель свёрнута
        renderShell()
        fireEvent.click(screen.getByRole('button', { name: 'Свернуть панель' }))

        // Тогда: иконки разделов остаются рабочими ссылками
        expect(screen.getByRole('link', { name: 'Дашборд' })).toHaveAttribute(
            'href',
            '/dashboard'
        )
        expect(screen.getByRole('link', { name: 'Календарь' })).toHaveAttribute(
            'href',
            '/calendar'
        )
    })
})

describe('Боковая панель: навигация и активное состояние', () => {
    beforeEach(() => vi.clearAllMocks())

    it('должен подсвечивать текущий раздел', () => {
        // Дано/Когда: пользователь открыл календарь
        renderShell(CHATS, '/calendar')

        // Тогда: пункт «Календарь» помечен активным, «Дашборд» — нет
        expect(screen.getByRole('link', { name: 'Календарь' })).toHaveAttribute(
            'aria-current',
            'page'
        )
        expect(screen.getByRole('link', { name: 'Дашборд' })).not.toHaveAttribute('aria-current')
    })

    it('должен подсвечивать открытый чат', () => {
        // Дано/Когда: пользователь открыл задачу с чатом
        renderShell(CHATS, '/tasks/t2')

        // Тогда: соответствующий чат помечен активным, соседний — нет
        expect(screen.getByRole('link', { name: 'История' })).toHaveAttribute(
            'aria-current',
            'page'
        )
        expect(screen.getByRole('link', { name: 'Математика' })).not.toHaveAttribute(
            'aria-current'
        )
    })

    it('должен давать доступные имена и фокус пунктам меню', () => {
        // Дано/Когда: панель развёрнута
        renderShell()

        // Тогда: у пункта есть доступное имя, он получает фокус и видимую обводку
        const link = screen.getByRole('link', { name: 'Дашборд' })
        link.focus()
        expect(link).toHaveFocus()
        expect(link.className).toMatch(/focus-visible:ring/)
    })
})

describe('Оболочка: шапка и мобильный режим', () => {
    beforeEach(() => vi.clearAllMocks())

    it('должен прятать постоянную панель и показывать гамбургер на мобильном', () => {
        // Дано/Когда: рендерится оболочка
        renderShell()

        // Тогда: постоянная панель скрыта до lg, а кнопка-меню видна только до lg
        const sidebar = screen.getByTestId('app-sidebar')
        expect(sidebar).toHaveClass('hidden')
        expect(sidebar).toHaveClass('lg:flex')

        const hamburger = screen.getByRole('button', { name: 'Открыть меню' })
        expect(hamburger).toHaveClass('lg:hidden')

        // Тогда: при закрытой панели контент на месте и модального окна нет
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(screen.getByText('контент')).toBeInTheDocument()
    })

    it('должен открывать выезжающую панель с затемнением и шириной около половины экрана', async () => {
        // Дано/Когда: пользователь нажимает гамбургер
        renderShell()
        const dialog = await openMobileMenu()

        // Тогда: панель выезжает слева шириной примерно в половину экрана
        expect(dialog).toHaveClass('w-1/2')

        // Тогда: фон под панелью затемнён
        const overlay = document.querySelector('[data-slot="sheet-overlay"]')
        expect(overlay).not.toBeNull()
        expect(overlay?.className).toMatch(/bg-black\/80/)

        // Тогда: внутри панели доступна навигация
        expect(
            within(dialog).getByRole('navigation', { name: 'Основная навигация' })
        ).toBeInTheDocument()
    })

    it('должен закрываться по клику на затемнённую область', async () => {
        // Дано: мобильная панель открыта
        renderShell()
        await openMobileMenu()

        // Когда: пользователь нажимает на затемнение
        const overlay = document.querySelector('[data-slot="sheet-overlay"]') as HTMLElement
        fireEvent.click(overlay)

        // Тогда: панель закрывается
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        )
    })

    it('должен закрываться по клавише Esc', async () => {
        // Дано: мобильная панель открыта
        renderShell()
        const dialog = await openMobileMenu()

        // Когда: пользователь нажимает Esc
        fireEvent.keyDown(dialog, { key: 'Escape' })
        fireEvent.keyDown(document, { key: 'Escape' })

        // Тогда: панель закрывается
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        )
    })

    it('должен закрываться и переходить к чату при выборе чата', async () => {
        // Дано: мобильная панель открыта
        renderShell()
        const dialog = await openMobileMenu()

        // Когда: пользователь выбирает чат
        const chat = within(dialog).getByRole('link', { name: 'Математика' })
        expect(chat).toHaveAttribute('href', '/tasks/t1')
        fireEvent.click(chat)

        // Тогда: панель закрывается
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        )
    })

    it('должен закрываться и переходить при выборе «Дашборд» или «Календарь»', async () => {
        // Дано: мобильная панель открыта
        renderShell()
        const dialog = await openMobileMenu()

        // Когда: пользователь нажимает «Календарь»
        const calendar = within(dialog).getByRole('link', { name: 'Календарь' })
        expect(calendar).toHaveAttribute('href', '/calendar')
        fireEvent.click(calendar)

        // Тогда: панель закрывается
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        )
    })
})
