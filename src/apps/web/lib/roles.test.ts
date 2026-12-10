import { describe, it, expect } from 'vitest'
import {
    canAccessPath,
    isProtectedPath,
    resolveRedirectPath,
    type Role,
} from '@workspace/lib'

describe('Матрица доступа к разделам', () => {
    it('должен запрещать доступ к /admin всем, кроме ADMIN', () => {
        // Дано: роли приложения
        // Когда/Тогда: /admin доступен только администратору
        const roles: Role[] = ['ADMIN', 'TEACHER', 'HEADMAN', 'STUDENT']
        expect(roles.filter((role) => canAccessPath(role, '/admin'))).toEqual(['ADMIN'])
    })

    it('должен открывать /teacher преподавателю и администратору', () => {
        // Дано: роли приложения
        // Когда/Тогда: /teacher доступен TEACHER и ADMIN
        expect(canAccessPath('TEACHER', '/teacher')).toBe(true)
        expect(canAccessPath('ADMIN', '/teacher')).toBe(true)
        expect(canAccessPath('STUDENT', '/teacher')).toBe(false)
        expect(canAccessPath('HEADMAN', '/teacher')).toBe(false)
    })

    it('должен открывать /dashboard, /calendar, /tasks и /profile любой авторизованной роли', () => {
        // Дано: все роли
        // Когда/Тогда: каждому разрешён личный раздел и страница задания
        for (const role of ['ADMIN', 'TEACHER', 'HEADMAN', 'STUDENT'] as Role[]) {
            expect(canAccessPath(role, '/dashboard')).toBe(true)
            expect(canAccessPath(role, '/calendar')).toBe(true)
            expect(canAccessPath(role, '/tasks/t1')).toBe(true)
            expect(canAccessPath(role, '/profile')).toBe(true)
        }
    })

    it('не должен пускать неавторизованного пользователя в защищённые разделы', () => {
        // Дано: нет сессии (роль null)
        // Когда/Тогда: защищённые разделы недоступны, публичные — доступны
        for (const path of ['/dashboard', '/profile', '/admin', '/teacher']) {
            expect(canAccessPath(null, path)).toBe(false)
            expect(isProtectedPath(path)).toBe(true)
        }
        expect(canAccessPath(null, '/login')).toBe(true)
        expect(isProtectedPath('/login')).toBe(false)
    })
})

describe('Возврат после входа', () => {
    it('должен принимать только внутренние пути', () => {
        // Дано: разные значения параметра next
        // Когда/Тогда: внешние адреса и страницы авторизации заменяются на /dashboard
        expect(resolveRedirectPath('/profile')).toBe('/profile')
        expect(resolveRedirectPath('/admin?x=1')).toBe('/admin?x=1')
        expect(resolveRedirectPath('//evil.com')).toBe('/dashboard')
        expect(resolveRedirectPath('/\\evil.com')).toBe('/dashboard')
        expect(resolveRedirectPath('https://evil.com')).toBe('/dashboard')
        expect(resolveRedirectPath('/login')).toBe('/dashboard')
        expect(resolveRedirectPath(undefined)).toBe('/dashboard')
    })
})
