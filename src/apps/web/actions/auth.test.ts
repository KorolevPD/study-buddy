import { describe, it, expect, vi, beforeEach } from 'vitest'
import { hashPassword, verifyPassword } from '@/lib/password'
import { SESSION_COOKIE } from '@/lib/session'

const { prismaMock, cookieStore } = vi.hoisted(() => ({
    prismaMock: {
        user: {
            findUnique: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
        },
        passwordResetToken: {
            findUnique: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            deleteMany: vi.fn(),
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

import {
    DEMO_USER_EMAIL,
    DEMO_USER_NAME,
    DEMO_USER_PASSWORD,
} from '@/lib/demo'
import {
    demoLoginAction,
    loginAction,
    logoutAction,
    registerAction,
    requestPasswordResetAction,
    resetPasswordAction,
} from './auth'

const NEUTRAL_MESSAGE = 'Если аккаунт существует, письмо отправлено'

beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.passwordResetToken.deleteMany.mockResolvedValue({ count: 0 })
})

describe('Регистрация', () => {
    it('должен создавать пользователя с ролью STUDENT, хешировать пароль и открывать сессию', async () => {
        // Дано: email ещё не занят
        prismaMock.user.findUnique.mockResolvedValue(null)
        prismaMock.user.create.mockResolvedValue({ id: 'u1', role: 'STUDENT' })

        // Когда: гость отправляет валидные имя, email и пароль
        const result = await registerAction({
            name: 'Анна',
            email: 'a@b.ru',
            password: 'password123',
        })

        // Тогда: создан STUDENT, пароль сохранён хешем, сессия установлена
        expect(result).toEqual({ ok: true, redirectTo: '/dashboard' })
        const createArgs = prismaMock.user.create.mock.calls[0]?.[0] as {
            data: { email: string; role: string; passwordHash: string }
        }
        expect(createArgs.data.role).toBe('STUDENT')
        expect(createArgs.data.email).toBe('a@b.ru')
        expect(createArgs.data.passwordHash).not.toBe('password123')
        await expect(
            verifyPassword('password123', createArgs.data.passwordHash)
        ).resolves.toBe(true)
        expect(cookieStore.set).toHaveBeenCalledWith(
            SESSION_COOKIE,
            expect.any(String),
            expect.objectContaining({ httpOnly: true, path: '/' })
        )
    })

    it('должен показывать «Email уже занят» и не создавать дубликат', async () => {
        // Дано: пользователь с таким email уже существует
        prismaMock.user.findUnique.mockResolvedValue({ id: 'existing' })

        // Когда: кто-то регистрируется на тот же email
        const result = await registerAction({
            name: 'Анна',
            email: 'a@b.ru',
            password: 'password123',
        })

        // Тогда: ошибка по полю email, создания нет
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.email).toBe('Email уже занят')
        expect(prismaMock.user.create).not.toHaveBeenCalled()
        expect(cookieStore.set).not.toHaveBeenCalled()
    })

    it('должен нормализовать email в другом регистре и ловить дубликат', async () => {
        // Дано: в БД есть a@b.ru
        prismaMock.user.findUnique.mockResolvedValue(null)
        prismaMock.user.create.mockResolvedValue({ id: 'u1', role: 'STUDENT' })

        // Когда: регистрируется email A@B.RU
        await registerAction({ name: 'Анна', email: 'A@B.RU', password: 'password123' })

        // Тогда: поиск и создание идут по нижнему регистру
        expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
            where: { email: 'a@b.ru' },
            select: { id: true },
        })
        const createArgs = prismaMock.user.create.mock.calls[0]?.[0] as {
            data: { email: string }
        }
        expect(createArgs.data.email).toBe('a@b.ru')
    })

    it('должен возвращать ошибки валидации и ничего не создавать', async () => {
        // Дано/Когда: пустые поля, некорректный email и короткий пароль
        const result = await registerAction({ name: '', email: 'nope', password: '123' })

        // Тогда: ошибки под соответствующими полями
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.name).toBeTruthy()
        expect(result.fieldErrors?.email).toBeTruthy()
        expect(result.fieldErrors?.password).toBeTruthy()
        expect(prismaMock.user.create).not.toHaveBeenCalled()
    })

    it('должен обрабатывать гонку регистраций через уникальный индекс', async () => {
        // Дано: проверка не нашла дубликат, но create падает с P2002
        prismaMock.user.findUnique.mockResolvedValue(null)
        prismaMock.user.create.mockRejectedValue({ code: 'P2002' })

        // Когда: выполняется регистрация
        const result = await registerAction({
            name: 'Анна',
            email: 'a@b.ru',
            password: 'password123',
        })

        // Тогда: показывается ошибка занятости email
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.email).toBe('Email уже занят')
    })
})

describe('Вход', () => {
    it('должен открывать сессию при верном пароле и возвращать на исходный адрес', async () => {
        // Дано: зарегистрированный пользователь
        const passwordHash = await hashPassword('password123')
        prismaMock.user.findUnique.mockResolvedValue({
            id: 'u1',
            role: 'STUDENT',
            passwordHash,
        })

        // Когда: он вводит верный email и пароль
        const result = await loginAction({
            email: 'A@B.RU',
            password: 'password123',
            next: '/profile',
        })

        // Тогда: сессия создана, редирект на исходный адрес
        expect(result).toEqual({ ok: true, redirectTo: '/profile' })
        expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
            where: { email: 'a@b.ru' },
        })
        expect(cookieStore.set).toHaveBeenCalledWith(
            SESSION_COOKIE,
            expect.any(String),
            expect.objectContaining({ httpOnly: true })
        )
    })

    it('не должен раскрывать, что аккаунт существует, при неверном пароле', async () => {
        // Дано: существующий пользователь
        const passwordHash = await hashPassword('password123')
        prismaMock.user.findUnique.mockResolvedValue({
            id: 'u1',
            role: 'STUDENT',
            passwordHash,
        })

        // Когда: введён неверный пароль
        const result = await loginAction({ email: 'a@b.ru', password: 'wrong-pass' })

        // Тогда: общая ошибка и никакой сессии
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Неверный email или пароль')
        expect(cookieStore.set).not.toHaveBeenCalled()
    })

    it('должен давать ту же ошибку для несуществующего email', async () => {
        // Дано: пользователя нет
        prismaMock.user.findUnique.mockResolvedValue(null)

        // Когда: выполняется вход
        const result = await loginAction({ email: 'none@b.ru', password: 'password123' })

        // Тогда: сообщение не отличается от случая неверного пароля
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Неверный email или пароль')
    })

    it('должен игнорировать внешний next и вести на /dashboard', async () => {
        // Дано: валидный пользователь и подозрительный next
        const passwordHash = await hashPassword('password123')
        prismaMock.user.findUnique.mockResolvedValue({
            id: 'u1',
            role: 'STUDENT',
            passwordHash,
        })

        // Когда: он входит с next=//evil.com
        const result = await loginAction({
            email: 'a@b.ru',
            password: 'password123',
            next: '//evil.com',
        })

        // Тогда: редирект остаётся внутренним
        expect(result).toEqual({ ok: true, redirectTo: '/dashboard' })
    })
})

describe('Выход', () => {
    it('должен удалять сессионную cookie и вести на /login', async () => {
        // Дано: авторизованный пользователь
        // Когда: он нажимает «Выйти»
        const result = await logoutAction()

        // Тогда: cookie удалена
        expect(cookieStore.delete).toHaveBeenCalledWith(SESSION_COOKIE)
        expect(result).toEqual({ ok: true, redirectTo: '/login' })
    })
})

describe('Демо-вход', () => {
    it('должен создавать демо-пользователя STUDENT при отсутствии и открывать сессию', async () => {
        // Дано: демо-пользователя в БД ещё нет
        prismaMock.user.findUnique.mockResolvedValue(null)
        prismaMock.user.create.mockResolvedValue({
            id: 'demo-1',
            role: 'STUDENT',
        })

        // Когда: посетитель нажимает «Демо»
        const result = await demoLoginAction()

        // Тогда: создан STUDENT без группы, без обязательной смены пароля,
        // пароль захеширован scrypt, сессия открыта и возвращён редирект
        expect(result).toEqual({ ok: true, redirectTo: '/dashboard' })
        expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
            where: { email: DEMO_USER_EMAIL },
        })
        const createArgs = prismaMock.user.create.mock.calls[0]?.[0] as {
            data: {
                name: string
                email: string
                passwordHash: string
                role: string
                groupId: string | null
                mustChangePassword: boolean
            }
        }
        expect(createArgs.data).toMatchObject({
            name: DEMO_USER_NAME,
            email: DEMO_USER_EMAIL,
            role: 'STUDENT',
            groupId: null,
            mustChangePassword: false,
        })
        expect(createArgs.data.passwordHash).toMatch(/^scrypt\$/)
        await expect(
            verifyPassword(DEMO_USER_PASSWORD, createArgs.data.passwordHash)
        ).resolves.toBe(true)
        expect(cookieStore.set).toHaveBeenCalledWith(
            SESSION_COOKIE,
            expect.any(String),
            expect.objectContaining({ httpOnly: true, path: '/' })
        )
    })

    it('не должен перезаписывать существующего демо-пользователя и открывает сессию под ним', async () => {
        // Дано: демо-пользователь уже существует
        prismaMock.user.findUnique.mockResolvedValue({
            id: 'demo-1',
            role: 'STUDENT',
            name: DEMO_USER_NAME,
            passwordHash: 'saved-demo-hash',
        })

        // Когда: посетитель повторно нажимает «Демо»
        const result = await demoLoginAction()

        // Тогда: новый пользователь не создаётся, запись не меняется,
        // сессия открывается под существующим пользователем
        expect(result).toEqual({ ok: true, redirectTo: '/dashboard' })
        expect(prismaMock.user.create).not.toHaveBeenCalled()
        expect(prismaMock.user.update).not.toHaveBeenCalled()
        expect(cookieStore.set).toHaveBeenCalledWith(
            SESSION_COOKIE,
            expect.any(String),
            expect.objectContaining({ httpOnly: true, path: '/' })
        )
    })

    it('должен сохранять изменённую администратором роль демо-пользователя', async () => {
        // Дано: у демо-пользователя вручную сменили роль и пароль
        prismaMock.user.findUnique.mockResolvedValue({
            id: 'demo-1',
            role: 'TEACHER',
            name: DEMO_USER_NAME,
            passwordHash: 'changed-by-admin',
        })

        // Когда: выполняется демо-вход
        const result = await demoLoginAction()

        // Тогда: запись не перезаписывается, сессия открывается с текущей ролью
        expect(result).toEqual({ ok: true, redirectTo: '/dashboard' })
        expect(prismaMock.user.update).not.toHaveBeenCalled()
        expect(prismaMock.user.create).not.toHaveBeenCalled()
        expect(cookieStore.set).toHaveBeenCalledWith(
            SESSION_COOKIE,
            expect.any(String),
            expect.objectContaining({ httpOnly: true })
        )
    })

    it('должен обрабатывать гонку P2002 повторным чтением без второго пользователя', async () => {
        // Дано: первое чтение не нашло запись, create падает на уникальном email
        prismaMock.user.findUnique
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({
                id: 'demo-1',
                role: 'STUDENT',
                name: DEMO_USER_NAME,
            })
        prismaMock.user.create.mockRejectedValue({ code: 'P2002' })

        // Когда: одновременно два запроса доходят до БД
        const result = await demoLoginAction()

        // Тогда: ошибки нет, повторное чтение нашло демо-пользователя, сессия открыта
        expect(result).toEqual({ ok: true, redirectTo: '/dashboard' })
        expect(prismaMock.user.create).toHaveBeenCalledTimes(1)
        expect(prismaMock.user.findUnique).toHaveBeenCalledTimes(2)
        expect(prismaMock.user.findUnique).toHaveBeenLastCalledWith({
            where: { email: DEMO_USER_EMAIL },
        })
        expect(cookieStore.set).toHaveBeenCalledWith(
            SESSION_COOKIE,
            expect.any(String),
            expect.objectContaining({ httpOnly: true })
        )
    })

    it('должен отказывать, если демо-email занят обычным аккаунтом, не меняя его', async () => {
        // Дано: с email демо зарегистрирован обычный пользователь
        prismaMock.user.findUnique.mockResolvedValue({
            id: 'other-1',
            role: 'ADMIN',
            name: 'Обычный пользователь',
            passwordHash: 'other-hash',
        })

        // Когда: посетитель нажимает «Демо»
        const result = await demoLoginAction()

        // Тогда: понятная ошибка, запись не изменяется, сессия не открыта
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toMatch(/занят/)
        expect(prismaMock.user.create).not.toHaveBeenCalled()
        expect(prismaMock.user.update).not.toHaveBeenCalled()
        expect(cookieStore.set).not.toHaveBeenCalled()
    })

    it('должен возвращать ошибку, если при гонке email занял не демо-аккаунт', async () => {
        // Дано: create падает P2002, а повторное чтение находит чужой аккаунт
        prismaMock.user.findUnique
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({
                id: 'other-1',
                role: 'STUDENT',
                name: 'Обычный пользователь',
            })
        prismaMock.user.create.mockRejectedValue({ code: 'P2002' })

        // Когда: выполняется демо-вход
        const result = await demoLoginAction()

        // Тогда: ошибка, чужая запись не тронута, сессии нет
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toMatch(/занят/)
        expect(prismaMock.user.update).not.toHaveBeenCalled()
        expect(cookieStore.set).not.toHaveBeenCalled()
    })

    it('не должен возвращать и логировать демо-пароль', async () => {
        // Дано: демо-пользователя нет, следим за выводом в консоль
        prismaMock.user.findUnique.mockResolvedValue(null)
        prismaMock.user.create.mockResolvedValue({
            id: 'demo-1',
            role: 'STUDENT',
        })
        const spies = [
            vi.spyOn(console, 'log').mockImplementation(() => {}),
            vi.spyOn(console, 'info').mockImplementation(() => {}),
            vi.spyOn(console, 'warn').mockImplementation(() => {}),
            vi.spyOn(console, 'error').mockImplementation(() => {}),
        ]

        // Когда: выполняется демо-вход
        const result = await demoLoginAction()

        // Тогда: пароля нет ни в ответе Server Action, ни в логах
        expect(JSON.stringify(result)).not.toContain(DEMO_USER_PASSWORD)
        for (const spy of spies) {
            for (const call of spy.mock.calls) {
                expect(call.map(String).join(' ')).not.toContain(
                    DEMO_USER_PASSWORD
                )
            }
            spy.mockRestore()
        }
    })
})

describe('Запрос сброса пароля', () => {
    it('должен создавать одноразовый токен и dev-ссылку для существующего аккаунта', async () => {
        // Дано: пользователь существует
        prismaMock.user.findUnique.mockResolvedValue({ id: 'u1' })
        prismaMock.passwordResetToken.create.mockResolvedValue({ id: 't1' })

        // Когда: гость запрашивает сброс
        const result = await requestPasswordResetAction({ email: 'a@b.ru' })

        // Тогда: в БД лежит хеш токена, срок в будущем, в dev есть ссылка
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.message).toBe(NEUTRAL_MESSAGE)
        expect(result.devResetUrl).toContain('/reset-password?token=')

        const createArgs = prismaMock.passwordResetToken.create.mock.calls[0]?.[0] as {
            data: { tokenHash: string; expiresAt: Date }
        }
        expect(createArgs.data.tokenHash).toMatch(/^[a-f0-9]{64}$/)
        expect(createArgs.data.expiresAt.getTime()).toBeGreaterThan(Date.now())
        expect(prismaMock.passwordResetToken.deleteMany).toHaveBeenCalledWith({
            where: { userId: 'u1', usedAt: null },
        })
    })

    it('должен отвечать нейтрально и не создавать токен для несуществующего email', async () => {
        // Дано: пользователя нет
        prismaMock.user.findUnique.mockResolvedValue(null)

        // Когда: запрашивается сброс
        const result = await requestPasswordResetAction({ email: 'none@b.ru' })

        // Тогда: сообщение то же, токена нет
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.message).toBe(NEUTRAL_MESSAGE)
        expect(result.devResetUrl).toBeUndefined()
        expect(prismaMock.passwordResetToken.create).not.toHaveBeenCalled()
    })
})

describe('Установка нового пароля', () => {
    it('должен менять пароль по валидному токену и помечать его использованным', async () => {
        // Дано: валидный неиспользованный токен
        prismaMock.passwordResetToken.findUnique.mockResolvedValue({
            id: 't1',
            userId: 'u1',
            usedAt: null,
            expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        })
        prismaMock.user.update.mockResolvedValue({})
        prismaMock.passwordResetToken.update.mockResolvedValue({})

        // Когда: пользователь задаёт новый пароль
        const result = await resetPasswordAction({
            token: 'raw-token',
            password: 'newpassword1',
        })

        // Тогда: пароль обновлён хешем, токен погашен
        expect(result).toEqual({ ok: true, redirectTo: '/login?reset=1' })
        const updateArgs = prismaMock.user.update.mock.calls[0]?.[0] as {
            data: { passwordHash: string }
        }
        await expect(
            verifyPassword('newpassword1', updateArgs.data.passwordHash)
        ).resolves.toBe(true)
        expect(prismaMock.passwordResetToken.update).toHaveBeenCalledWith({
            where: { id: 't1' },
            data: { usedAt: expect.any(Date) },
        })
    })

    it('должен отклонять уже использованный токен', async () => {
        // Дано: токен уже использован
        prismaMock.passwordResetToken.findUnique.mockResolvedValue({
            id: 't1',
            userId: 'u1',
            usedAt: new Date(),
            expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        })

        // Когда/Тогда: пароль не меняется
        const result = await resetPasswordAction({ token: 'used', password: 'newpassword1' })
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Ссылка недействительна или истекла')
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен отклонять истёкший токен', async () => {
        // Дано: срок токена истёк
        prismaMock.passwordResetToken.findUnique.mockResolvedValue({
            id: 't1',
            userId: 'u1',
            usedAt: null,
            expiresAt: new Date(Date.now() - 1000),
        })

        // Когда/Тогда: пароль не меняется
        const result = await resetPasswordAction({ token: 'expired', password: 'newpassword1' })
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Ссылка недействительна или истекла')
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен отклонять неизвестный токен', async () => {
        // Дано: токена нет в БД
        prismaMock.passwordResetToken.findUnique.mockResolvedValue(null)

        // Когда/Тогда: получаем ошибку
        const result = await resetPasswordAction({ token: 'unknown', password: 'newpassword1' })
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Ссылка недействительна или истекла')
    })

    it('должен проверять длину нового пароля до обращения к БД', async () => {
        // Дано/Когда: слишком короткий пароль
        const result = await resetPasswordAction({ token: 't', password: 'short' })

        // Тогда: ошибка валидации, БД не трогаем
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.password).toBeTruthy()
        expect(prismaMock.passwordResetToken.findUnique).not.toHaveBeenCalled()
    })
})
