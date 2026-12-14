import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, cookieStore } = vi.hoisted(() => ({
    prismaMock: { user: { findUnique: vi.fn() } },
    cookieStore: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => cookieStore) }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

import { SESSION_COOKIE, signSession } from '@/lib/session'
import { getCurrentUser } from './auth'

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
        cookieStore.get.mockReturnValue({ name: SESSION_COOKIE, value: sessionToken() })
        prismaMock.user.findUnique.mockResolvedValue({
            id: 'u1',
            email: 'anna@example.ru',
            name: 'Анна',
            role: 'STUDENT',
            avatarUrl: null,
            groupId: null,
            programId: 'p1',
            pointsBalance: 0,
        })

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
