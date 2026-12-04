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
            avatarUrl: 'https://cdn.supabase.co/a.png',
        })

        // Когда: рендерится layout раздела (dashboard)
        const ui = await DashboardLayout({ children: <div>контент</div> })
        render(ui)

        // Тогда: в хедере отображается изображение аватара
        expect(screen.getByAltText('Аватар Анна')).toHaveAttribute(
            'src',
            'https://cdn.supabase.co/a.png'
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
})
