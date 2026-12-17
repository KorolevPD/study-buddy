import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'

const { requireRoleMock } = vi.hoisted(() => ({ requireRoleMock: vi.fn() }))

vi.mock('@/lib/auth', () => ({
    requireRole: requireRoleMock,
    ROLE_LABELS: {
        ADMIN: 'Администратор',
        TEACHER: 'Преподаватель',
        HEADMAN: 'Староста',
        STUDENT: 'Студент',
    },
}))

import AdminPage from './page'

beforeEach(() => {
    vi.clearAllMocks()
    requireRoleMock.mockResolvedValue({
        id: 'admin1',
        email: 'admin@urfu.ru',
        name: 'Админ',
        role: 'ADMIN',
    })
})

describe('Страница /admin', () => {
    it('должен показывать карточку «Учебные группы» со ссылкой на /admin/groups', async () => {
        // Дано: администратор авторизован
        // Когда: он открывает /admin
        const ui = await AdminPage()
        render(ui)

        // Тогда: на странице есть карточка «Учебные группы» со ссылкой на /admin/groups
        const heading = screen.getByRole('heading', { name: 'Учебные группы' })
        const card = heading.parentElement?.parentElement as HTMLElement
        const link = within(card).getByRole('link', { name: 'Перейти' })
        expect(link).toHaveAttribute('href', '/admin/groups')
    })
})
