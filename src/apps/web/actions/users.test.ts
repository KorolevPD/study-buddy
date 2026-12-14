import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, authMock, revalidatePathMock } = vi.hoisted(() => ({
    prismaMock: {
        user: {
            findUnique: vi.fn(),
            count: vi.fn(),
            update: vi.fn(),
        },
    },
    authMock: { getCurrentUser: vi.fn() },
    revalidatePathMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/auth', () => authMock)
vi.mock('next/cache', () => ({ revalidatePath: revalidatePathMock }))

import { updateUserRoleAction } from './users'

const ADMIN = {
    id: 'admin1',
    email: 'admin@urfu.ru',
    name: 'Админ',
    role: 'ADMIN' as const,
    avatarUrl: null,
    groupId: null,
    programId: null,
    mustChangePassword: false,
    pointsBalance: 0,
}

const STUDENT = { ...ADMIN, id: 'stud1', role: 'STUDENT' as const }

beforeEach(() => {
    vi.clearAllMocks()
    authMock.getCurrentUser.mockResolvedValue(ADMIN)
})

describe('Смена роли пользователя', () => {
    it('не должен менять роль без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: клиент напрямую вызывает действие
        const result = await updateUserRoleAction({ userId: 'stud1', role: 'TEACHER' })

        // Тогда: действие отклонено, БД не меняется
        expect(result).toEqual({ ok: false, formError: 'Требуется авторизация' })
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('не должен менять роль пользователю без прав администратора', async () => {
        // Дано: действие вызывает студент
        authMock.getCurrentUser.mockResolvedValue(STUDENT)

        // Когда: он пытается повысить другого пользователя
        const result = await updateUserRoleAction({ userId: 'u2', role: 'TEACHER' })

        // Тогда: доступ запрещён, БД не меняется
        expect(result).toEqual({ ok: false, formError: 'Доступ запрещён' })
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен отклонять недопустимую роль', async () => {
        // Дано: администратор передаёт неизвестную роль
        // Когда: вызывается действие
        const result = await updateUserRoleAction({ userId: 'stud1', role: 'SUPERUSER' })

        // Тогда: ошибка валидации, БД не меняется
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.role).toBeTruthy()
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('не должен позволять администратору менять собственную роль', async () => {
        // Дано: администратор передаёт свой id
        // Когда: он пытается понизить себя
        const result = await updateUserRoleAction({ userId: 'admin1', role: 'STUDENT' })

        // Тогда: изменение отклонено
        expect(result).toEqual({ ok: false, formError: 'Нельзя изменить собственную роль' })
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен сообщать, если пользователь не найден', async () => {
        // Дано: пользователя с таким id нет
        prismaMock.user.findUnique.mockResolvedValue(null)

        // Когда: администратор меняет роль
        const result = await updateUserRoleAction({ userId: 'missing', role: 'TEACHER' })

        // Тогда: понятная ошибка, БД не меняется
        expect(result).toEqual({ ok: false, formError: 'Пользователь не найден' })
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('не должен понижать последнего администратора', async () => {
        // Дано: в системе один ADMIN, и администратор пытается понизить другую запись ADMIN
        prismaMock.user.findUnique.mockResolvedValue({ id: 'admin2', role: 'ADMIN' })
        prismaMock.user.count.mockResolvedValue(1)

        // Когда: он сохраняет роль STUDENT
        const result = await updateUserRoleAction({ userId: 'admin2', role: 'STUDENT' })

        // Тогда: изменение отклонено, роль не меняется
        expect(result).toEqual({
            ok: false,
            formError: 'Нельзя оставить систему без администратора',
        })
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен сохранять новую роль пользователю', async () => {
        // Дано: администратор и существующий студент
        prismaMock.user.findUnique.mockResolvedValue({ id: 'stud1', role: 'STUDENT' })
        prismaMock.user.update.mockResolvedValue({})

        // Когда: администратор назначает роль TEACHER
        const result = await updateUserRoleAction({ userId: 'stud1', role: 'TEACHER' })

        // Тогда: роль обновлена в БД, страница перевалидирована
        expect(result).toEqual({ ok: true, message: 'Роль обновлена' })
        expect(prismaMock.user.update).toHaveBeenCalledWith({
            where: { id: 'stud1' },
            data: { role: 'TEACHER' },
        })
        expect(revalidatePathMock).toHaveBeenCalledWith('/admin/users')
    })

    it('должен понижать ADMIN, если в системе есть другие администраторы', async () => {
        // Дано: администратор и ещё один ADMIN
        prismaMock.user.findUnique.mockResolvedValue({ id: 'admin2', role: 'ADMIN' })
        prismaMock.user.count.mockResolvedValue(2)
        prismaMock.user.update.mockResolvedValue({})

        // Когда: роль второго администратора понижают до HEADMAN
        const result = await updateUserRoleAction({ userId: 'admin2', role: 'HEADMAN' })

        // Тогда: изменение разрешено и сохранено
        expect(result).toEqual({ ok: true, message: 'Роль обновлена' })
        expect(prismaMock.user.update).toHaveBeenCalledWith({
            where: { id: 'admin2' },
            data: { role: 'HEADMAN' },
        })
    })
})
