/* eslint-disable @next/next/no-img-element */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const { requireUserMock } = vi.hoisted(() => ({ requireUserMock: vi.fn() }))

vi.mock('@/lib/auth', () => ({ requireUser: requireUserMock }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }))
vi.mock('@/actions/auth', () => ({ logoutAction: vi.fn() }))
vi.mock('@/components/theme-toggle', () => ({
    ThemeToggle: () => <button type="button" aria-label="Тема оформления" />,
}))
vi.mock('@remixicon/react', () => ({ RiLogoutBoxRLine: () => <svg aria-hidden /> }))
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

describe('Хедер защищённых страниц', () => {
    it('должен показывать плейсхолдер с буквой имени и без роли', async () => {
        // Дано: пользователь без аватара
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: в хедере есть имя и зелёный плейсхолдер, но нет текста роли
        expect(screen.getByText('Анна')).toBeInTheDocument()
        expect(screen.getByText('А')).toBeInTheDocument()
        expect(screen.queryByText(/Студент/)).not.toBeInTheDocument()
    })

    it('должен показывать загруженный аватар рядом с именем', async () => {
        // Дано: у пользователя есть аватар
        requireUserMock.mockResolvedValue({
            ...BASE_USER,
            avatarUrl: '/api/avatars/u1?v=1',
        })

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: в хедере отображается изображение аватара
        expect(screen.getByAltText('Аватар Анна')).toHaveAttribute(
            'src',
            '/api/avatars/u1?v=1'
        )
    })

    it('должен размещать переключатель темы в шапке', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: переключатель темы доступен в шапке
        expect(screen.getByRole('button', { name: 'Тема оформления' })).toBeInTheDocument()
    })

    it('должен оставлять в левой навигации только ссылку-логотип без текстовых пунктов', async () => {
        // Дано: авторизованный пользователь на дашборде
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: слева только логотип, а текстовых «Календарь» и «Профиль» нет
        expect(screen.getByRole('link', { name: 'Study-Buddy' })).toHaveAttribute(
            'href',
            '/dashboard'
        )
        expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
        expect(screen.queryByText('Календарь')).not.toBeInTheDocument()
        expect(screen.queryByText('Профиль')).not.toBeInTheDocument()
    })

    it('должен вести на страницу профиля при нажатии на аватар', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: аватар — отдельная ссылка на профиль с понятной подписью
        const avatarLink = screen.getByRole('link', { name: 'Профиль: Анна' })
        expect(avatarLink).toHaveAttribute('href', '/profile')
    })

    it('должен вести на страницу профиля при нажатии на имя пользователя', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: имя — отдельная ссылка на профиль
        expect(screen.getByRole('link', { name: 'Анна' })).toHaveAttribute('href', '/profile')
    })

    it('должен показывать ховер/фокус-стили и позволять фокус на аватаре и имени', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: ссылки доступны с клавиатуры и визуально реагируют на наведение
        const avatarLink = screen.getByRole('link', { name: 'Профиль: Анна' })
        const nameLink = screen.getByRole('link', { name: 'Анна' })

        avatarLink.focus()
        expect(avatarLink).toHaveFocus()
        nameLink.focus()
        expect(nameLink).toHaveFocus()

        expect(avatarLink.className).toMatch(/hover:opacity-80/)
        expect(nameLink.className).toMatch(/hover:text-primary/)
        expect(avatarLink.className).toMatch(/focus-visible:ring/)
        expect(nameLink.className).toMatch(/focus-visible:ring/)
    })

    it('должен открывать календарь по кнопке-иконке в правой части шапки', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: иконка календаря ведёт на /calendar и имеет подпись для скринридера
        expect(screen.getByRole('link', { name: 'Календарь' })).toHaveAttribute(
            'href',
            '/calendar'
        )
    })

    it('должен красить контур иконки календаря в лаймовый акцент, а заливку — в тон теме', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: контур использует primary, заливка — семантический background,
        // который автоматически меняется вместе с темой
        const outline = screen.getByTestId('calendar-icon-outline')
        expect(outline).toHaveClass('stroke-primary')
        expect(outline).toHaveClass('fill-background')
    })

    it('должен открывать магазин по кнопке-иконке рядом с календарём', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: иконка магазина ведёт на /store и имеет подпись для скринридера
        expect(screen.getByRole('link', { name: 'Магазин' })).toHaveAttribute(
            'href',
            '/store'
        )
    })

    it('должен красить контур иконки магазина в лаймовый акцент, как у календаря', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: навес иконки использует primary в контуре и семантический background в заливке
        const outline = screen.getByTestId('store-icon-outline')
        expect(outline).toHaveClass('stroke-primary')
        expect(outline).toHaveClass('fill-background')
    })

    it('должен скрывать имя пользователя на мобильных, оставляя иконки', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: имя скрыто до sm-брейкпоинта, календарь и аватар остаются
        const nameLink = screen.getByRole('link', { name: 'Анна' })
        expect(nameLink).toHaveClass('hidden')
        expect(nameLink).toHaveClass('sm:inline')
        expect(screen.getByRole('link', { name: 'Календарь' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Профиль: Анна' })).toBeInTheDocument()
    })

    it('должен сохранять кнопку выхода в шапке', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: кнопка выхода осталась доступной и не изменила поведение
        expect(screen.getByRole('button', { name: 'Выйти' })).toBeInTheDocument()
    })

    it('должен разворачивать контент дашборда до 80% ширины, не растягивая шапку', async () => {
        // Дано: авторизованный пользователь на дашборде, контент помечен `data-dashboard-wide`
        requireUserMock.mockResolvedValue(BASE_USER)

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({
            children: <div data-dashboard-wide>контент</div>,
        })
        render(ui)

        // Тогда: область контента снимает ограничение ширины и занимает 4/5 на десктопе
        const main = screen.getByRole('main')
        expect(main).toHaveClass('max-w-5xl')
        expect(main).toHaveClass('has-[[data-dashboard-wide]]:max-w-none')
        expect(main).toHaveClass('has-[[data-dashboard-wide]]:lg:w-4/5')

        // Тогда: шапка остаётся прежней ширины `max-w-5xl`
        expect(screen.getByRole('banner').querySelector('.max-w-5xl')).not.toBeNull()
    })
})
