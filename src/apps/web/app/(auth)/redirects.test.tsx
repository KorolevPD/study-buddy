import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getCurrentUserMock, redirectMock } = vi.hoisted(() => ({
    getCurrentUserMock: vi.fn(),
    redirectMock: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ getCurrentUser: getCurrentUserMock }))
vi.mock('next/navigation', () => ({
    redirect: redirectMock,
    useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}))

import LoginPage from './login/page'
import RegisterPage from './register/page'

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Редиректы алиасов входа и регистрации (Issue #98)', () => {
    it('должен перенаправлять /login на / с mode=login, сохраняя next и reset', async () => {
        // Дано: гость открыл /login с параметрами возврата и сброса пароля
        getCurrentUserMock.mockResolvedValue(null)

        // Когда: страница выполняет редирект
        await LoginPage({
            searchParams: Promise.resolve({ next: '/dashboard', reset: '1' }),
        })

        // Тогда: адрес назначения прежний, но с mode=login для заголовка вкладки
        expect(redirectMock).toHaveBeenCalledWith(
            '/?mode=login&next=%2Fdashboard&reset=1'
        )
    })

    it('должен перенаправлять /login на / с mode=login без параметров', async () => {
        // Дано/Когда: гость открыл /login без параметров
        getCurrentUserMock.mockResolvedValue(null)
        await LoginPage({ searchParams: Promise.resolve({}) })

        // Тогда: вкладка после редиректа получит заголовок «Вход | Study-Buddy»
        expect(redirectMock).toHaveBeenCalledWith('/?mode=login')
    })

    it('должен перенаправлять /register на / с mode=register', async () => {
        // Дано/Когда: гость открыл /register
        getCurrentUserMock.mockResolvedValue(null)
        await RegisterPage()

        // Тогда: вкладка после редиректа получит заголовок «Регистрация | Study-Buddy»
        expect(redirectMock).toHaveBeenCalledWith('/?mode=register')
    })
})
