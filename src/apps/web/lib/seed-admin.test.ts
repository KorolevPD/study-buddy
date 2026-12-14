import { describe, expect, it, vi } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { verifyPassword } from '@/lib/password'
import {
    DEFAULT_ADMIN_EMAIL,
    DEFAULT_ADMIN_PASSWORD,
    seedAdmin,
} from '../../../packages/db/prisma/seed-admin.mjs'

interface FakeUser {
    id: string
    email: string
    name: string
    role: 'ADMIN' | 'TEACHER' | 'HEADMAN' | 'STUDENT'
    passwordHash: string
    mustChangePassword: boolean
}

/** Минимальный fake Prisma Client: хранит пользователей в памяти между вызовами seed. */
function createFakePrisma(initial: FakeUser[] = []) {
    const users = [...initial]

    const prisma = {
        user: {
            count: vi.fn(async ({ where }: { where?: { role?: string } } = {}) =>
                where?.role
                    ? users.filter((user) => user.role === where.role).length
                    : users.length
            ),
            findUnique: vi.fn(
                async ({ where }: { where: { email?: string; id?: string } }) =>
                    users.find(
                        (user) =>
                            (where.email !== undefined && user.email === where.email) ||
                            (where.id !== undefined && user.id === where.id)
                    ) ?? null
            ),
            update: vi.fn(
                async ({ where, data }: { where: { id: string }; data: Partial<FakeUser> }) => {
                    const user = users.find((item) => item.id === where.id)
                    if (!user) throw new Error('not found')
                    Object.assign(user, data)
                    return user
                }
            ),
            create: vi.fn(async ({ data }: { data: Omit<FakeUser, 'id'> }) => {
                const user: FakeUser = { id: `u${users.length + 1}`, ...data }
                users.push(user)
                return user
            }),
        },
        $disconnect: vi.fn(),
    }

    return { prisma: prisma as unknown as PrismaClient, users, mocks: prisma }
}

describe('Bootstrap-администратор', () => {
    it('должен создавать ADMIN с хешем пароля в формате приложения', async () => {
        // Дано: в системе нет пользователей
        const { prisma, users } = createFakePrisma()

        // Когда: seed запускается впервые
        const result = await seedAdmin({ prisma })

        // Тогда: создан ADMIN с дефолтными email/паролем и обязательной сменой пароля
        expect(result).toBe('created')
        expect(users).toHaveLength(1)
        const admin = users[0]!
        expect(admin.role).toBe('ADMIN')
        expect(admin.email).toBe(DEFAULT_ADMIN_EMAIL)
        expect(admin.mustChangePassword).toBe(true)
        await expect(verifyPassword(DEFAULT_ADMIN_PASSWORD, admin.passwordHash)).resolves.toBe(
            true
        )
    })

    it('должен соблюдать ADMIN_EMAIL и ADMIN_PASSWORD из окружения', async () => {
        // Дано: пустая база и явные учётные данные
        const { prisma, users } = createFakePrisma()

        // Когда: seed получает другие email и пароль
        await seedAdmin({
            prisma,
            email: ' Boss@Study.Ru ',
            password: 'super-secret-1',
            name: 'Boss',
        })

        // Тогда: email нормализован, вход возможен с заданным паролем
        const admin = users[0]!
        expect(admin.email).toBe('boss@study.ru')
        expect(admin.name).toBe('Boss')
        await expect(verifyPassword('super-secret-1', admin.passwordHash)).resolves.toBe(true)
    })

    it('должен быть идемпотентным: повторный запуск не создаёт второго админа', async () => {
        // Дано: seed уже создал администратора
        const { prisma, users } = createFakePrisma()
        await seedAdmin({ prisma })

        // Когда: seed запускается повторно (например, при перезапуске контейнеров)
        const result = await seedAdmin({ prisma })

        // Тогда: второй администратор не появляется, данные не перезаписываются
        expect(result).toBe('exists')
        expect(users).toHaveLength(1)
        expect(users.filter((user) => user.role === 'ADMIN')).toHaveLength(1)
    })

    it('не должен перезаписывать пароль существующего администратора', async () => {
        // Дано: администратор уже сменил пароль
        const { prisma, users, mocks } = createFakePrisma([
            {
                id: 'a1',
                email: DEFAULT_ADMIN_EMAIL,
                name: 'Администратор',
                role: 'ADMIN',
                passwordHash: 'scrypt$changed-by-user',
                mustChangePassword: false,
            },
        ])

        // Когда: seed запускается снова с дефолтным паролем
        const result = await seedAdmin({ prisma })

        // Тогда: пользователь не обновляется и не создаётся
        expect(result).toBe('exists')
        expect(mocks.user.update).not.toHaveBeenCalled()
        expect(mocks.user.create).not.toHaveBeenCalled()
        expect(users[0]?.passwordHash).toBe('scrypt$changed-by-user')
    })

    it('должен повышать существующего пользователя до ADMIN, если админов нет', async () => {
        // Дано: пользователь с email администратора уже зарегистрирован как STUDENT
        const { prisma, users, mocks } = createFakePrisma([
            {
                id: 's1',
                email: DEFAULT_ADMIN_EMAIL,
                name: 'Студент',
                role: 'STUDENT',
                passwordHash: 'scrypt$user-password',
                mustChangePassword: false,
            },
        ])

        // Когда: выполняется bootstrap
        const result = await seedAdmin({ prisma })

        // Тогда: роль повышена, пароль не изменён, второй пользователь не создан
        expect(result).toBe('promoted')
        expect(users).toHaveLength(1)
        expect(users[0]?.role).toBe('ADMIN')
        expect(users[0]?.passwordHash).toBe('scrypt$user-password')
        expect(mocks.user.create).not.toHaveBeenCalled()
    })
})
