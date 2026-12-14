import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AVATAR_MAX_SIZE_BYTES, AVATAR_SIZE_ERROR, AVATAR_TYPE_ERROR } from '@workspace/lib'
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

import {
    changePasswordAction,
    deleteAvatarAction,
    updateNameAction,
    uploadAvatarAction,
} from './profile'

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
            data: { passwordHash: string; mustChangePassword: boolean }
        }
        await expect(
            verifyPassword('newpassword1', updateArgs.data.passwordHash)
        ).resolves.toBe(true)
        await expect(
            verifyPassword('oldpassword', updateArgs.data.passwordHash)
        ).resolves.toBe(false)
        // После смены пароля доступ к разделам открывается.
        expect(updateArgs.data.mustChangePassword).toBe(false)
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

function makeFile({
    type,
    name = 'avatar.png',
    size = 1024,
}: {
    type: string
    name?: string
    size?: number
}): File {
    const file = new File([new Uint8Array(1)], name, { type })
    Object.defineProperty(file, 'size', { value: size })
    return file
}

describe('Аватар', () => {
    it('не должен загружать аватар без авторизации', async () => {
        // Дано: нет сессионной cookie
        const formData = new FormData()
        formData.append('avatar', makeFile({ type: 'image/png' }))

        // Когда: клиент напрямую вызывает загрузку аватара
        const result = await uploadAvatarAction(formData)

        // Тогда: действие отклонено, БД не затронута
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Требуется авторизация')
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен отклонять файл неподдерживаемого формата без записи в БД', async () => {
        // Дано: авторизованный пользователь выбрал PDF
        authorize()
        prismaMock.user.findUnique.mockResolvedValue(AUTH_USER)
        const formData = new FormData()
        formData.append('avatar', makeFile({ type: 'application/pdf', name: 'doc.pdf' }))

        // Когда: он пытается сохранить
        const result = await uploadAvatarAction(formData)

        // Тогда: показана ошибка формата, файл не сохранён
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.avatar).toBe(AVATAR_TYPE_ERROR)
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен отклонять GIF, даже если он меньше 5 МБ', async () => {
        // Дано: авторизованный пользователь выбрал GIF
        authorize()
        prismaMock.user.findUnique.mockResolvedValue(AUTH_USER)
        const formData = new FormData()
        formData.append('avatar', makeFile({ type: 'image/gif', name: 'anim.gif' }))

        // Когда: он пытается сохранить
        const result = await uploadAvatarAction(formData)

        // Тогда: формат отклонён, прежний аватар не изменён
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.avatar).toBe(AVATAR_TYPE_ERROR)
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен отклонять файл больше 5 МБ без записи в БД', async () => {
        // Дано: авторизованный пользователь выбрал PNG размером больше 5 МБ
        authorize()
        prismaMock.user.findUnique.mockResolvedValue(AUTH_USER)
        const formData = new FormData()
        formData.append(
            'avatar',
            makeFile({ type: 'image/png', size: AVATAR_MAX_SIZE_BYTES + 1 })
        )

        // Когда: он пытается сохранить
        const result = await uploadAvatarAction(formData)

        // Тогда: показана ошибка размера, файл не сохранён
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.avatar).toBe(AVATAR_SIZE_ERROR)
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен сохранять байты аватара в БД при валидном файле', async () => {
        // Дано: авторизованный пользователь и валидный PNG
        authorize()
        prismaMock.user.findUnique.mockResolvedValue(AUTH_USER)
        prismaMock.user.update.mockResolvedValue({})
        const file = makeFile({ type: 'image/png' })
        const formData = new FormData()
        formData.append('avatar', file)

        // Когда: он сохраняет файл
        const result = await uploadAvatarAction(formData)

        // Тогда: байты, MIME-тип и время обновления записаны в профиль
        expect(result).toEqual({ ok: true, message: 'Аватар обновлён' })
        expect(prismaMock.user.update).toHaveBeenCalledTimes(1)
        const updateArgs = prismaMock.user.update.mock.calls[0]?.[0] as {
            where: { id: string }
            data: {
                avatarData: Uint8Array
                avatarMimeType: string
                avatarUpdatedAt: Date
            }
        }
        expect(updateArgs.where).toEqual({ id: 'u1' })
        expect(Buffer.isBuffer(updateArgs.data.avatarData)).toBe(true)
        expect(updateArgs.data.avatarData.byteLength).toBe(1)
        expect(updateArgs.data.avatarMimeType).toBe('image/png')
        expect(updateArgs.data.avatarUpdatedAt).toBeInstanceOf(Date)
    })

    it('должен заменять аватар обновлением той же записи пользователя', async () => {
        // Дано: у пользователя уже есть аватар
        authorize()
        prismaMock.user.findUnique.mockResolvedValue(AUTH_USER)
        prismaMock.user.update.mockResolvedValue({})
        const formData = new FormData()
        formData.append('avatar', makeFile({ type: 'image/webp', name: 'new.webp' }))

        // Когда: он загружает новый файл
        const result = await uploadAvatarAction(formData)

        // Тогда: обновляется единственная запись, дубликатов не появляется
        expect(result.ok).toBe(true)
        expect(prismaMock.user.update).toHaveBeenCalledTimes(1)
        expect(prismaMock.user.update.mock.calls[0]?.[0]).toMatchObject({
            where: { id: 'u1' },
            data: { avatarMimeType: 'image/webp' },
        })
    })

    it('должен удалять аватар пользователя', async () => {
        // Дано: авторизованный пользователь с аватаром
        authorize()
        prismaMock.user.findUnique.mockResolvedValue(AUTH_USER)
        prismaMock.user.update.mockResolvedValue({})

        // Когда: он удаляет фото
        const result = await deleteAvatarAction()

        // Тогда: сохранённые байты и тип очищены, показываются инициалы
        expect(result).toEqual({ ok: true, message: 'Фото удалено' })
        expect(prismaMock.user.update).toHaveBeenCalledWith({
            where: { id: 'u1' },
            data: { avatarData: null, avatarMimeType: null, avatarUpdatedAt: null },
        })
    })

    it('не должен удалять аватар без авторизации', async () => {
        // Дано: нет сессии
        // Когда: вызывается удаление аватара
        const result = await deleteAvatarAction()

        // Тогда: действие отклонено, БД не затронута
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Требуется авторизация')
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })
})
