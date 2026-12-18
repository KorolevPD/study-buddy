import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/actions/auth', () => ({
    loginAction: vi.fn(),
    registerAction: vi.fn(),
    demoLoginAction: vi.fn(),
}))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('./auth-tabs', () => ({ AuthTabs: () => null }))

import { generateMetadata } from './page'

function props(params: { next?: string; reset?: string; mode?: string }) {
    return { searchParams: Promise.resolve(params) }
}

describe('Заголовок вкладки главной страницы и алиасов входа (Issue #98)', () => {
    it('должен задавать главной странице заголовок ровно «Study-Buddy»', async () => {
        // Дано/Когда: открыта главная страница без параметров
        const metadata = await generateMetadata(props({}))

        // Тогда: заголовок вкладки — ровно «Study-Buddy», без суффикса
        expect(metadata).toEqual({ title: 'Study-Buddy' })
    })

    it('должен давать алиасу /login заголовок «Вход | Study-Buddy»', async () => {
        // Дано/Когда: /login перенаправил на / с mode=login
        const metadata = await generateMetadata(props({ mode: 'login' }))

        // Тогда: вкладка подписана «Вход | Study-Buddy»
        expect(metadata).toEqual({ title: 'Вход | Study-Buddy' })
    })

    it('должен давать алиасу /register заголовок «Регистрация | Study-Buddy»', async () => {
        // Дано/Когда: /register перенаправил на / с mode=register
        const metadata = await generateMetadata(props({ mode: 'register' }))

        // Тогда: вкладка подписана «Регистрация | Study-Buddy»
        expect(metadata).toEqual({ title: 'Регистрация | Study-Buddy' })
    })

    it('должен оставлять «Study-Buddy» при неизвестном значении mode', async () => {
        // Дано/Когда: в адресе неизвестный mode
        const metadata = await generateMetadata(props({ mode: 'other' }))

        // Тогда: заголовок остаётся как у главной страницы
        expect(metadata).toEqual({ title: 'Study-Buddy' })
    })
})
