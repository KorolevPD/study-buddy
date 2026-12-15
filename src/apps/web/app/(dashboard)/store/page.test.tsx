import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const { requireUserMock } = vi.hoisted(() => ({ requireUserMock: vi.fn() }))

vi.mock('@/lib/auth', () => ({ requireUser: requireUserMock }))

import StorePage from './page'

const USER = {
    id: 'u1',
    email: 'anna@example.ru',
    name: 'Анна',
    role: 'STUDENT' as const,
    avatarUrl: null as string | null,
    groupId: null,
    programId: null,
    mustChangePassword: false,
    pointsBalance: 0,
}

async function renderPage(pointsBalance: number) {
    requireUserMock.mockResolvedValue({ ...USER, pointsBalance })
    const ui = await StorePage()
    return render(ui)
}

describe('Страница /store', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('должен открываться и показывать заголовок страницы магазина', async () => {
        // Дано: авторизованный пользователь
        // Когда: открывается /store
        await renderPage(0)

        // Тогда: страница отрендерена с заголовком «Магазин» без ошибок
        expect(screen.getByRole('heading', { name: 'Магазин' })).toBeInTheDocument()
    })

    it('должен показывать баланс поинтов, совпадающий с данными пользователя', async () => {
        // Дано: у пользователя тот же баланс, что и в профиле
        // Когда: открывается /store
        await renderPage(777)

        // Тогда: на странице магазина отображается этот же баланс
        expect(screen.getByTestId('store-points-balance')).toHaveTextContent('777 поинтов')
    })

    it('должен показывать каталог с шестью карточками товаров', async () => {
        // Дано/Когда: открывается /store
        await renderPage(100)

        // Тогда: отображается контейнер каталога и шесть карточек-заглушек
        expect(screen.getByTestId('store-catalog')).toBeInTheDocument()
        expect(screen.getAllByRole('listitem')).toHaveLength(6)
    })
})
