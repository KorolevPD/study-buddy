import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const { requireUserMock } = vi.hoisted(() => ({ requireUserMock: vi.fn() }))

vi.mock('@/lib/auth', () => ({ requireUser: requireUserMock }))

import DashboardPage from './page'

describe('Страница /dashboard', () => {
    it('не должен показывать роль под заголовком', async () => {
        // Дано: авторизованный пользователь
        requireUserMock.mockResolvedValue({
            id: 'u1',
            email: 'a@b.ru',
            name: 'Анна',
            role: 'STUDENT',
            avatarUrl: null,
            groupId: null,
            pointsBalance: 0,
        })

        // Когда: открывается /dashboard
        const ui = await DashboardPage()
        render(ui)

        // Тогда: есть заголовок, но нет абзаца с ролью
        expect(screen.getByRole('heading', { name: 'Календарь заданий' })).toBeInTheDocument()
        expect(screen.queryByText(/ваша роль/)).not.toBeInTheDocument()
    })
})
