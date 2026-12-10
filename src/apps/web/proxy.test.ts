// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { NextRequest } from 'next/server'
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

describe('proxy: защита роутов', () => {
    it('должен перенаправлять неавторизованного на /login', () => {
        // Дано: нет cookie
        // Когда: открыт /dashboard
        const response = proxy(makeRequest('/dashboard'))

        // Тогда: редирект на /login с возвратом на /dashboard
        expect(response.status).toBe(307)
        expect(location(response)).toContain('/login')
        expect(new URL(location(response)).searchParams.get('next')).toBe('/dashboard')
    })

    it('должен сохранять исходный адрес для возврата после входа', () => {
        // Дано: нет cookie
        // Когда: открыт /profile?tab=security
        const response = proxy(makeRequest('/profile?tab=security'))

        // Тогда: адрес возврата передан в next
        const url = new URL(location(response))
        expect(url.searchParams.get('next')).toBe('/profile?tab=security')
    })

    it('не должен пускать студента в /admin и /teacher', () => {
        // Дано: сессия студента
        const token = tokenFor('STUDENT')

        // Когда/Тогда: оба раздела дают редирект на 403
        for (const path of ['/admin', '/teacher']) {
            const response = proxy(makeRequest(path, token))
            expect(response.status).toBe(307)
            expect(location(response)).toContain('/403')
        }
    })

    it('должен пускать преподавателя в /teacher, но не в /admin', () => {
        // Дано: сессия преподавателя
        const token = tokenFor('TEACHER')

        // Когда/Тогда: /teacher доступен
        expect(proxy(makeRequest('/teacher', token)).status).toBe(200)

        // /admin — редирект на 403
        const response = proxy(makeRequest('/admin', token))
        expect(response.status).toBe(307)
        expect(location(response)).toContain('/403')
    })

    it('должен пускать администратора в /admin', () => {
        // Дано: сессия администратора
        // Когда/Тогда: /admin доступен
        expect(proxy(makeRequest('/admin', tokenFor('ADMIN'))).status).toBe(200)
    })

    it('должен пускать любую авторизованную роль в /dashboard, /calendar и /profile', () => {
        // Дано: сессии всех ролей
        for (const role of ['ADMIN', 'TEACHER', 'HEADMAN', 'STUDENT'] as const) {
            const token = tokenFor(role)
            // Когда/Тогда: личные разделы открыты
            expect(proxy(makeRequest('/dashboard', token)).status).toBe(200)
            expect(proxy(makeRequest('/calendar', token)).status).toBe(200)
            expect(proxy(makeRequest('/tasks/t1', token)).status).toBe(200)
            expect(proxy(makeRequest('/profile', token)).status).toBe(200)
        }
    })

    it('должен перенаправлять неавторизованного с /calendar на /login', () => {
        // Дано: нет cookie
        // Когда: открыт /calendar
        const response = proxy(makeRequest('/calendar'))

        // Тогда: редирект на вход с возвратом на календарь
        expect(response.status).toBe(307)
        const url = new URL(location(response))
        expect(url.pathname).toBe('/login')
        expect(url.searchParams.get('next')).toBe('/calendar')
    })

    it('должен уводить авторизованного пользователя с /login и /register', () => {
        // Дано: сессия пользователя
        const token = tokenFor('STUDENT')

        // Когда/Тогда: формы входа и регистрации недоступны, редирект на /dashboard
        for (const path of ['/login', '/register']) {
            const response = proxy(makeRequest(path, token))
            expect(response.status).toBe(307)
            expect(location(response)).toContain('/dashboard')
        }
    })

    it('должен отклонять подделанную или истёкшую cookie', () => {
        // Дано: испорченный и просроченный токены
        const tampered = `${tokenFor('STUDENT')}x`
        const expired = tokenFor('STUDENT', -10)

        // Когда/Тогда: доступа нет, редирект на /login
        for (const token of [tampered, expired]) {
            const response = proxy(makeRequest('/dashboard', token))
            expect(response.status).toBe(307)
            expect(location(response)).toContain('/login')
        }
    })

    it('не должен трогать публичные страницы', () => {
        // Дано: нет сессии
        // Когда/Тогда: главная и страница 403 доступны
        expect(proxy(makeRequest('/')).status).toBe(200)
        expect(proxy(makeRequest('/403')).status).toBe(200)
    })
})
