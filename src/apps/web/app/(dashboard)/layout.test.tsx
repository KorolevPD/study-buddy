/* eslint-disable @next/next/no-img-element */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'

const { requireUserMock, listChatTasksForUserMock, pathMock } = vi.hoisted(() => ({
    requireUserMock: vi.fn(),
    listChatTasksForUserMock: vi.fn(),
    pathMock: { current: '/dashboard' },
}))

vi.mock('@/lib/auth', () => ({ requireUser: requireUserMock }))
vi.mock('@/lib/ai/chat-service', () => ({ listChatTasksForUser: listChatTasksForUserMock }))
vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
    usePathname: () => pathMock.current,
}))
vi.mock('@/actions/auth', () => ({ logoutAction: vi.fn() }))
vi.mock('@/components/theme-toggle', () => ({
    ThemeToggle: ({ variant = 'icon' }: { variant?: 'icon' | 'row' }) =>
        variant === 'row' ? (
            <button type="button" aria-label="Тема" title="Тема">
                Тема
            </button>
        ) : (
            <button type="button" aria-label="Тема оформления" title="Тема оформления" />
        ),
}))
vi.mock('next/image', () => ({
    default: ({ src, alt, className }: { src: string; alt: string; className?: string }) => (
        <img src={src} alt={alt} className={className} />
    ),
}))

import DashboardLayout from './layout'

const BASE_USER = {
    id: 'u1',
    email: 'a@b.ru',
    name: 'Анна',
    role: 'STUDENT' as const,
    avatarUrl: null as string | null,
    groupId: null,
    pointsBalance: 0,
}

async function renderLayout(children: React.ReactNode = <div>контент</div>) {
    requireUserMock.mockResolvedValue(BASE_USER)
    const ui = await DashboardLayout({ children })
    return render(ui)
}

/** Подменяет `matchMedia`: `true` — десктоп (`lg` и выше), `false` — мобильный. */
function stubDesktop(isDesktop: boolean) {
    vi.stubGlobal(
        'matchMedia',
        vi.fn().mockImplementation((query: string) => ({
            matches: isDesktop,
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }))
    )
}

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('Layout защищённых страниц', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        pathMock.current = '/dashboard'
        listChatTasksForUserMock.mockResolvedValue([])
    })

    it('должен показывать логотип вверху сайдбара, а не в верхней шапке', async () => {
        // Дано: авторизованный пользователь
        // Когда: рендерится layout раздела (dashboard) на десктопе
        await renderLayout()

        // Тогда: верхней шапки нет
        expect(screen.queryByRole('banner')).not.toBeInTheDocument()

        // Тогда: вверху сайдбара логотип-ссылка на /dashboard вместо текста «Study-Buddy»
        const sidebar = screen.getByTestId('app-sidebar')
        const brand = sidebar.firstElementChild as HTMLElement
        const logoLink = within(brand).getByRole('link', { name: 'Study-Buddy' })
        expect(logoLink).toHaveAttribute('href', '/dashboard')
        expect(within(logoLink).getByAltText('Study-Buddy')).toHaveAttribute(
            'src',
            '/study-buddy-logo.png'
        )
    })

    it('должен показывать в сайдбаре тему, профиль с email и выход', async () => {
        // Дано: авторизованный пользователь с email из аккаунта
        // Когда: рендерится layout на десктопе
        await renderLayout()
        const sidebar = screen.getByTestId('app-sidebar')

        // Тогда: внизу сайдбара строка «Тема», профиль с именем и email и кнопка выхода
        expect(within(sidebar).getByRole('button', { name: 'Тема' })).toBeInTheDocument()
        expect(within(sidebar).getByRole('link', { name: 'Профиль: Анна' })).toHaveAttribute(
            'href',
            '/profile'
        )
        expect(within(sidebar).getByText('Анна')).toBeInTheDocument()
        expect(within(sidebar).getByText('a@b.ru')).toBeInTheDocument()
        expect(within(sidebar).getByRole('button', { name: 'Выйти' })).toBeInTheDocument()
    })

    it('должен передавать чаты пользователя в боковую панель', async () => {
        // Дано: у пользователя есть задача с историей ИИ-диалога
        listChatTasksForUserMock.mockResolvedValue([{ taskId: 't1', title: 'Математика' }])

        // Когда: рендерится layout
        await renderLayout()

        // Тогда: чат появляется в списке и ведёт на страницу задачи
        expect(screen.getByRole('link', { name: 'Математика' })).toHaveAttribute(
            'href',
            '/tasks/t1'
        )
    })

    it('должен не ломать страницу, если список чатов не удалось загрузить', async () => {
        // Дано: чтение чатов падает
        listChatTasksForUserMock.mockRejectedValue(new Error('db down'))

        // Когда: рендерится layout
        await renderLayout()

        // Тогда: страница отрисована, заголовок «Чаты» на месте, список пуст
        expect(screen.getByRole('heading', { name: 'Чаты' })).toBeInTheDocument()
        expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    })

    it('должен разворачивать контент дашборда на всю ширину страницы', async () => {
        // Дано: контент помечен `data-dashboard-wide`
        // Когда: рендерится layout на десктопе
        await renderLayout(<div data-dashboard-wide>контент</div>)

        // Тогда: область контента снимает ограничение ширины и занимает всю колонку
        const main = screen.getByRole('main')
        expect(main).toHaveClass('w-full')
        expect(main).toHaveClass('max-w-5xl')
        expect(main).toHaveClass('has-[[data-dashboard-wide]]:max-w-none')
        expect(main).not.toHaveClass('has-[[data-dashboard-wide]]:lg:w-4/5')

        // Тогда: на десктопе верхней шапки нет
        expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    })

    it('должен разворачивать контент календаря на всю ширину страницы', async () => {
        // Дано: контент помечен `data-calendar-wide`
        // Когда: рендерится layout на десктопе
        await renderLayout(<div data-calendar-wide>контент</div>)

        // Тогда: область контента снимает ограничение `max-w-5xl` и занимает всю колонку
        const main = screen.getByRole('main')
        expect(main).toHaveClass('has-[[data-calendar-wide]]:max-w-none')
    })
})

describe('Layout защищённых страниц: мобильная ширина', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        pathMock.current = '/dashboard'
        listChatTasksForUserMock.mockResolvedValue([])
        stubDesktop(false)
    })

    it('должен показывать мобильную шапку с гамбургером, логотипом и действиями аккаунта', async () => {
        // Дано/Когда: layout отрисован на ширине меньше lg
        await renderLayout()
        const header = await screen.findByRole('banner')

        // Тогда: в шапке есть гамбургер и логотип-ссылка на /dashboard
        expect(within(header).getByRole('button', { name: 'Открыть меню' })).toBeInTheDocument()
        const logoLink = within(header).getByRole('link', { name: 'Study-Buddy' })
        expect(logoLink).toHaveAttribute('href', '/dashboard')
        expect(within(logoLink).getByAltText('Study-Buddy')).toHaveAttribute(
            'src',
            '/study-buddy-logo.png'
        )

        // Тогда: в шапке остаются профиль, переключатель темы и выход
        expect(within(header).getByRole('link', { name: 'Профиль: Анна' })).toHaveAttribute(
            'href',
            '/profile'
        )
        expect(
            within(header).getByRole('button', { name: 'Тема оформления' })
        ).toBeInTheDocument()
        expect(within(header).getByRole('button', { name: 'Выйти' })).toBeInTheDocument()

        // Тогда: ширина шапки прежняя — max-w-5xl
        expect(header.firstElementChild).toHaveClass('max-w-5xl')
    })
})
