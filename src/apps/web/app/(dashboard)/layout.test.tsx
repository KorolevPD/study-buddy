/* eslint-disable @next/next/no-img-element */
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
    ThemeToggle: () => <button type="button" aria-label="Тема оформления" />,
}))
vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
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

describe('Layout защищённых страниц', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        pathMock.current = '/dashboard'
        listChatTasksForUserMock.mockResolvedValue([])
    })

    it('должен показывать в шапке логотип-изображение вместо текстового названия', async () => {
        // Дано: авторизованный пользователь
        // Когда: рендерится layout раздела (dashboard)
        await renderLayout()

        // Тогда: слева логотип-картинка, а не текст «Study-Buddy»
        const logo = screen.getByAltText('Study-Buddy')
        expect(logo).toHaveAttribute('src', '/study-buddy-logo.jpg')
        expect(screen.getByRole('link', { name: 'Study-Buddy' })).toHaveAttribute(
            'href',
            '/dashboard'
        )
    })

    it('должен оставлять в шапке только профиль, переключатель темы и выход', async () => {
        // Дано: авторизованный пользователь
        // Когда: рендерится layout
        await renderLayout()
        const header = screen.getByRole('banner')

        // Тогда: справа ровно три действия аккаунта
        expect(within(header).getByRole('link', { name: 'Профиль: Анна' })).toHaveAttribute(
            'href',
            '/profile'
        )
        expect(
            within(header).getByRole('button', { name: 'Тема оформления' })
        ).toBeInTheDocument()
        expect(within(header).getByRole('button', { name: 'Выйти' })).toBeInTheDocument()

        // Тогда: навигации по страницам в шапке нет
        expect(within(header).queryByRole('link', { name: 'Календарь' })).not.toBeInTheDocument()
        expect(within(header).getAllByRole('link')).toHaveLength(2)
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

    it('должен разворачивать контент дашборда до 80% ширины, не растягивая шапку', async () => {
        // Дано: контент помечен `data-dashboard-wide`
        // Когда: рендерится layout
        await renderLayout(<div data-dashboard-wide>контент</div>)

        // Тогда: область контента снимает ограничение ширины и занимает 4/5 на десктопе
        const main = screen.getByRole('main')
        expect(main).toHaveClass('max-w-5xl')
        expect(main).toHaveClass('has-[[data-dashboard-wide]]:max-w-none')
        expect(main).toHaveClass('has-[[data-dashboard-wide]]:lg:w-4/5')

        // Тогда: шапка остаётся прежней ширины `max-w-5xl`
        expect(screen.getByRole('banner').querySelector('.max-w-5xl')).not.toBeNull()
    })
})
