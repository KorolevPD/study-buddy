import { describe, it, expect, vi, beforeEach } from 'vitest'
import { hashPassword, verifyPassword } from '@/lib/password'
import { SESSION_COOKIE, signSession } from '@/lib/session'

const { prismaMock, cookieStore } = vi.hoisted(() => ({
    prismaMock: {
        user: {
            findUnique: vi.fn(),
            update: vi.fn(),
        },
    },
    cookieStore: {
        get: vi.fn(),
        set: vi.fn(),
        delete: vi.fn(),
    },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => cookieStore) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import { changePasswordAction, updateNameAction } from './profile'

function sessionToken(): string {
    return signSession({
        userId: 'u1',
        role: 'STUDENT',
        exp: Math.floor(Date.now() / 1000) + 3600,
    })
}

function authorize(): void {
    cookieStore.get.mockReturnValue({ name: SESSION_COOKIE, value: sessionToken() })
}

const AUTH_USER = {
    id: 'u1',
    email: 'a@b.ru',
    name: 'Анна',
    role: 'STUDENT' as const,
    groupId: null,
    pointsBalance: 0,
}

beforeEach(() => {
    vi.clearAllMocks()
    cookieStore.get.mockReturnValue(undefined)
})

describe('Смена имени', () => {
    it('не должен менять имя без авторизации', async () => {
        // Дано: нет сессионной cookie
        // Когда: клиент напрямую вызывает Server Action
        const result = await updateNameAction({ name: 'Иван' })

        // Тогда: действие отклонено, данные не меняются
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Требуется авторизация')
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен сохранять валидное имя авторизованному пользователю', async () => {
        // Дано: пользователь авторизован
        authorize()
        prismaMock.user.findUnique.mockResolvedValue(AUTH_USER)
        prismaMock.user.update.mockResolvedValue({ ...AUTH_USER, name: 'Иван' })

        // Когда: он отправляет новое имя
        const result = await updateNameAction({ name: '  Иван  ' })

        // Тогда: имя сохранено без лишних пробелов
        expect(result).toEqual({ ok: true, message: 'Имя сохранено' })
        expect(prismaMock.user.update).toHaveBeenCalledWith({
            where: { id: 'u1' },
            data: { name: 'Иван' },
        })
    })

    it('должен отклонять пустое или слишком длинное имя', async () => {
        // Дано: пользователь авторизован
        authorize()
        prismaMock.user.findUnique.mockResolvedValue(AUTH_USER)

        // Когда/Тогда: пустое имя не проходит валидацию
        const empty = await updateNameAction({ name: '   ' })
        expect(empty.ok).toBe(false)
        if (empty.ok) throw new Error('ожидалась ошибка')
        expect(empty.fieldErrors?.name).toBeTruthy()

        // Когда/Тогда: слишком длинное имя тоже не проходит
        const tooLong = await updateNameAction({ name: 'а'.repeat(101) })
        expect(tooLong.ok).toBe(false)
        if (tooLong.ok) throw new Error('ожидалась ошибка')
        expect(tooLong.fieldErrors?.name).toBeTruthy()

        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })
})

describe('Смена пароля', () => {
    it('не должен менять пароль без авторизации', async () => {
        // Дано: нет сессии
        // Когда: вызывается действие смены пароля
        const result = await changePasswordAction({
            currentPassword: 'oldpassword',
            newPassword: 'newpassword1',
        })

        // Тогда: действие отклонено
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Требуется авторизация')
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен менять пароль при верном текущем пароле', async () => {
        // Дано: авторизованный пользователь со старым паролем
        authorize()
        const oldHash = await hashPassword('oldpassword')
        prismaMock.user.findUnique
            .mockResolvedValueOnce(AUTH_USER)
            .mockResolvedValueOnce({ passwordHash: oldHash })
        prismaMock.user.update.mockResolvedValue({})

        // Когда: он вводит верный текущий и валидный новый пароль
        const result = await changePasswordAction({
            currentPassword: 'oldpassword',
            newPassword: 'newpassword1',
        })

        // Тогда: в БД сохранён хеш нового пароля
        expect(result).toEqual({ ok: true, message: 'Пароль изменён' })
        const updateArgs = prismaMock.user.update.mock.calls[0]?.[0] as {
            data: { passwordHash: string }
        }
        await expect(
            verifyPassword('newpassword1', updateArgs.data.passwordHash)
        ).resolves.toBe(true)
        await expect(
            verifyPassword('oldpassword', updateArgs.data.passwordHash)
        ).resolves.toBe(false)
    })

    it('должен отклонять неверный текущий пароль', async () => {
        // Дано: авторизованный пользователь
        authorize()
        const oldHash = await hashPassword('oldpassword')
        prismaMock.user.findUnique
            .mockResolvedValueOnce(AUTH_USER)
            .mockResolvedValueOnce({ passwordHash: oldHash })

        // Когда: он вводит неверный текущий пароль
        const result = await changePasswordAction({
            currentPassword: 'wrong-password',
            newPassword: 'newpassword1',
        })

        // Тогда: ошибка по полю, пароль не меняется
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.currentPassword).toBe('Неверный текущий пароль')
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен отклонять невалидный новый пароль', async () => {
        // Дано: авторизованный пользователь
        authorize()
        prismaMock.user.findUnique.mockResolvedValue(AUTH_USER)

        // Когда: новый пароль слишком короткий
        const result = await changePasswordAction({
            currentPassword: 'oldpassword',
            newPassword: 'short',
        })

        // Тогда: ошибка валидации, в БД не пишем
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.newPassword).toBeTruthy()
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })
})
