// @vitest-environment node
import { beforeEach, describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: { user: { findUnique: vi.fn() } },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

import { SESSION_COOKIE, signSession } from '@/lib/session'
import { proxy } from './proxy'

function makeRequest(path: string, token?: string): NextRequest {
    const headers = new Headers()
    if (token) headers.set('cookie', `${SESSION_COOKIE}=${token}`)
    return new NextRequest(new URL(`http://localhost:3000${path}`), { headers })
}

function tokenFor(role: 'ADMIN' | 'TEACHER' | 'HEADMAN' | 'STUDENT', expOffset = 3600): string {
    return signSession({
        userId: 'u1',
        role,
        exp: Math.floor(Date.now() / 1000) + expOffset,
    })
}

function location(response: Response): string {
    return response.headers.get('location') ?? ''
}

beforeEach(() => {
    vi.clearAllMocks()
    // По умолчанию актуальная роль совпадает с cookie.
    prismaMock.user.findUnique.mockResolvedValue(null)
})

describe('proxy: защита роутов', () => {
    it('должен перенаправлять неавторизованного на /login', async () => {
        // Дано: нет cookie
        // Когда: открыт /dashboard
        const response = await proxy(makeRequest('/dashboard'))

        // Тогда: редирект на /login с возвратом на /dashboard
        expect(response.status).toBe(307)
        expect(location(response)).toContain('/login')
        expect(new URL(location(response)).searchParams.get('next')).toBe('/dashboard')
    })

    it('должен сохранять исходный адрес для возврата после входа', async () => {
        // Дано: нет cookie
        // Когда: открыт /profile?tab=security
        const response = await proxy(makeRequest('/profile?tab=security'))

        // Тогда: адрес возврата передан в next
        const url = new URL(location(response))
        expect(url.searchParams.get('next')).toBe('/profile?tab=security')
    })

    it('не должен пускать студента в /admin и /teacher', async () => {
        // Дано: сессия студента
        const token = tokenFor('STUDENT')

        // Когда/Тогда: оба раздела дают редирект на 403
        for (const path of ['/admin', '/teacher']) {
            const response = await proxy(makeRequest(path, token))
            expect(response.status).toBe(307)
            expect(location(response)).toContain('/403')
        }
    })

    it('должен пускать преподавателя в /teacher, но не в /admin', async () => {
        // Дано: сессия преподавателя
        const token = tokenFor('TEACHER')

        // Когда/Тогда: /teacher доступен
        expect((await proxy(makeRequest('/teacher', token))).status).toBe(200)

        // /admin — редирект на 403
        const response = await proxy(makeRequest('/admin', token))
        expect(response.status).toBe(307)
        expect(location(response)).toContain('/403')
    })

    it('должен пускать администратора в /admin', async () => {
        // Дано: сессия администратора
        const token = tokenFor('ADMIN')

        // Когда/Тогда: /admin доступен (роль подтверждена в БД)
        expect((await proxy(makeRequest('/admin', token))).status).toBe(200)
        expect(prismaMock.user.findUnique).toHaveBeenCalled()
    })

    it('должен пускать любую авторизованную роль в /dashboard, /calendar и /profile', async () => {
        // Дано: сессии всех ролей
        for (const role of ['ADMIN', 'TEACHER', 'HEADMAN', 'STUDENT'] as const) {
            const token = tokenFor(role)
            // Когда/Тогда: личные разделы открыты
            expect((await proxy(makeRequest('/dashboard', token))).status).toBe(200)
            expect((await proxy(makeRequest('/calendar', token))).status).toBe(200)
            expect((await proxy(makeRequest('/tasks/t1', token))).status).toBe(200)
            expect((await proxy(makeRequest('/profile', token))).status).toBe(200)
        }
    })

    it('должен перенаправлять неавторизованного с /calendar на /login', async () => {
        // Дано: нет cookie
        // Когда: открыт /calendar
        const response = await proxy(makeRequest('/calendar'))

        // Тогда: редирект на вход с возвратом на календарь
        expect(response.status).toBe(307)
        const url = new URL(location(response))
        expect(url.pathname).toBe('/login')
        expect(url.searchParams.get('next')).toBe('/calendar')
    })

    it('должен уводить авторизованного пользователя с /login и /register', async () => {
        // Дано: сессия пользователя
        const token = tokenFor('STUDENT')

        // Когда/Тогда: формы входа и регистрации недоступны, редирект на /dashboard
        for (const path of ['/login', '/register']) {
            const response = await proxy(makeRequest(path, token))
            expect(response.status).toBe(307)
            expect(location(response)).toContain('/dashboard')
        }
    })

    it('должен отклонять подделанную или истёкшую cookie', async () => {
        // Дано: испорченный и просроченный токены
        const tampered = `${tokenFor('STUDENT')}x`
        const expired = tokenFor('STUDENT', -10)

        // Когда/Тогда: доступа нет, редирект на /login
        for (const token of [tampered, expired]) {
            const response = await proxy(makeRequest('/dashboard', token))
            expect(response.status).toBe(307)
            expect(location(response)).toContain('/login')
        }
    })

    it('не должен трогать публичные страницы', async () => {
        // Дано: нет сессии
        // Когда/Тогда: главная и страница 403 доступны
        expect((await proxy(makeRequest('/'))).status).toBe(200)
        expect((await proxy(makeRequest('/403'))).status).toBe(200)
    })
})

describe('proxy: актуальная роль после смены администратором', () => {
    it('должен пускать в /teacher, если роль повышена в БД, хотя cookie ещё от студента', async () => {
        // Дано: студента только что повысили до преподавателя, cookie устарела
        prismaMock.user.findUnique.mockResolvedValue({ role: 'TEACHER' })

        // Когда: он открывает /teacher
        const response = await proxy(makeRequest('/teacher', tokenFor('STUDENT')))

        // Тогда: доступ разрешён по актуальной роли из БД
        expect(response.status).toBe(200)
    })

    it('должен пускать в /admin, если роль повышена до ADMIN в БД', async () => {
        // Дано: пользователя повысили до администратора, cookie устарела
        prismaMock.user.findUnique.mockResolvedValue({ role: 'ADMIN' })

        // Когда: он открывает /admin
        const response = await proxy(makeRequest('/admin', tokenFor('STUDENT')))

        // Тогда: доступ разрешён
        expect(response.status).toBe(200)
    })

    it('должен блокировать /admin, если роль понижена в БД, хотя cookie ещё админская', async () => {
        // Дано: администратора понизили, но cookie ещё хранит ADMIN
        prismaMock.user.findUnique.mockResolvedValue({ role: 'STUDENT' })

        // Когда: он открывает /admin
        const response = await proxy(makeRequest('/admin', tokenFor('ADMIN')))

        // Тогда: доступ запрещён без ожидания перелогина
        expect(response.status).toBe(307)
        expect(location(response)).toContain('/403')
    })

    it('должен откатываться к cookie-роли, если БД недоступна', async () => {
        // Дано: запрос к БД падает
        prismaMock.user.findUnique.mockRejectedValue(new Error('db down'))

        // Когда: администратор открывает /admin
        const response = await proxy(makeRequest('/admin', tokenFor('ADMIN')))

        // Тогда: оптимистичная проверка по cookie сохраняет доступ
        expect(response.status).toBe(200)
    })
})
