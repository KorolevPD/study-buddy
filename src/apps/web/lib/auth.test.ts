import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, cookieStore, redirectMock } = vi.hoisted(() => ({
    prismaMock: { user: { findUnique: vi.fn() } },
    cookieStore: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
    redirectMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => cookieStore) }))
vi.mock('next/navigation', () => ({ redirect: redirectMock }))

import { SESSION_COOKIE, signSession } from '@/lib/session'
import { CHANGE_PASSWORD_PATH, getCurrentUser, requireUser } from './auth'

const USER = {
    id: 'u1',
    email: 'anna@example.ru',
    name: 'Анна',
    role: 'STUDENT' as const,
    avatarUrl: null,
    groupId: null,
    programId: 'p1',
    mustChangePassword: false,
    pointsBalance: 0,
}

function authenticate(mustChangePassword = false): void {
    cookieStore.get.mockReturnValue({ name: SESSION_COOKIE, value: sessionToken() })
    prismaMock.user.findUnique.mockResolvedValue({ ...USER, mustChangePassword })
}

function sessionToken(): string {
    return signSession({
        userId: 'u1',
        role: 'STUDENT',
        exp: Math.floor(Date.now() / 1000) + 3600,
    })
}

beforeEach(() => {
    vi.clearAllMocks()
    cookieStore.get.mockReturnValue(undefined)
})

describe('Чтение текущего пользователя', () => {
    it('должен возвращать сохранённый programId из БД', async () => {
        // Дано: авторизованный пользователь с выбранной программой p1
        authenticate()

        // Когда: читаем текущего пользователя
        const user = await getCurrentUser()

        // Тогда: выбор программы доступен и запрашивается из БД
        expect(user?.programId).toBe('p1')
        expect(prismaMock.user.findUnique).toHaveBeenCalledWith(
            expect.objectContaining({
                select: expect.objectContaining({ programId: true }),
            })
        )
    })
})

describe('Обязательная смена пароля', () => {
    it('должен перенаправлять на смену пароля при mustChangePassword', async () => {
        // Дано: bootstrap-админ ещё не сменил пароль
        authenticate(true)

        // Когда: он открывает защищённый раздел
        await requireUser('/dashboard')

        // Тогда: его перенаправляют на страницу смены пароля
        expect(redirectMock).toHaveBeenCalledWith(CHANGE_PASSWORD_PATH)
    })

    it('должен разрешать страницу смены пароля при mustChangePassword', async () => {
        // Дано: пользователь с флагом обязательной смены пароля
        authenticate(true)

        // Когда: он открывает саму страницу смены пароля
        await requireUser(CHANGE_PASSWORD_PATH)

        // Тогда: редиректа нет — иначе получился бы цикл
        expect(redirectMock).not.toHaveBeenCalled()
    })

    it('не должен перенаправлять пользователя без флага', async () => {
        // Дано: обычный пользователь со сменённым паролем
        authenticate(false)

        // Когда: он открывает защищённый раздел
        await requireUser('/dashboard')

        // Тогда: доступ открыт без редиректа
        expect(redirectMock).not.toHaveBeenCalled()
    })
})
