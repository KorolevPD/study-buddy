import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const { routerMock, logoutActionMock } = vi.hoisted(() => ({
    routerMock: { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() },
    logoutActionMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))
vi.mock('@/actions/auth', () => ({ logoutAction: logoutActionMock }))
vi.mock('@remixicon/react', () => ({ RiLogoutBoxRLine: () => <svg aria-hidden /> }))

import { LogoutButton } from './logout-button'

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Кнопка выхода', () => {
    it('должен рендерить иконочную кнопку с доступным именем и без текста', () => {
        // Дано/Когда: кнопка используется в хедере
        render(<LogoutButton iconOnly />)

        // Тогда: у кнопки есть доступное имя, но нет видимого текста
        const button = screen.getByRole('button', { name: 'Выйти' })
        expect(button.textContent).toBe('')
    })

    it('должен рендерить текстовую кнопку в профиле', () => {
        // Дано/Когда: кнопка используется в блоке «Выход» профиля
        render(<LogoutButton />)

        // Тогда: сохраняется прежний текстовый вид
        expect(screen.getByRole('button', { name: 'Выйти' })).toHaveTextContent('Выйти')
    })

    it('должен завершать сессию и вести на /login', async () => {
        // Дано: успешный выход
        logoutActionMock.mockResolvedValue({ ok: true, redirectTo: '/login' })
        render(<LogoutButton iconOnly />)

        // Когда: пользователь нажимает кнопку
        fireEvent.click(screen.getByRole('button', { name: 'Выйти' }))

        // Тогда: сессия завершается и происходит редирект на /login
        await waitFor(() => expect(logoutActionMock).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith('/login'))
    })
})
