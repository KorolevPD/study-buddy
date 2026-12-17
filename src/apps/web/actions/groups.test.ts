import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, authMock, revalidatePathMock } = vi.hoisted(() => ({
    prismaMock: {
        group: {
            findUnique: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
        },
    },
    authMock: { getCurrentUser: vi.fn() },
    revalidatePathMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/auth', () => authMock)
vi.mock('next/cache', () => ({ revalidatePath: revalidatePathMock }))

import { createGroupAction, deleteGroupAction, renameGroupAction } from './groups'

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

const DUPLICATE_ERROR = 'Группа с таким названием уже существует'

beforeEach(() => {
    vi.clearAllMocks()
    authMock.getCurrentUser.mockResolvedValue(ADMIN)
    prismaMock.group.findUnique.mockResolvedValue(null)
    prismaMock.group.create.mockResolvedValue({ id: 'g1', name: 'РИ-101' })
    prismaMock.group.update.mockResolvedValue({ id: 'g1', name: 'РИ-200' })
    prismaMock.group.delete.mockResolvedValue({ id: 'g1' })
})

describe('Создание учебной группы', () => {
    it('не должен создавать группу без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: клиент вызывает действие напрямую
        const result = await createGroupAction({ name: 'РИ-101' })

        // Тогда: действие отклонено, группа не создаётся
        expect(result).toEqual({ ok: false, formError: 'Требуется авторизация' })
        expect(prismaMock.group.create).not.toHaveBeenCalled()
    })

    it('не должен создавать группу пользователю без прав администратора', async () => {
        // Дано: действие вызывает студент
        authMock.getCurrentUser.mockResolvedValue(STUDENT)

        // Когда: он пытается создать группу
        const result = await createGroupAction({ name: 'РИ-101' })

        // Тогда: доступ запрещён, группа не создаётся
        expect(result).toEqual({ ok: false, formError: 'Доступ запрещён' })
        expect(prismaMock.group.create).not.toHaveBeenCalled()
    })

    it('должен отклонять пустое название и название из одних пробелов', async () => {
        // Дано/Когда: администратор вводит пустое название или пробелы
        const empty = await createGroupAction({ name: '' })
        const spaces = await createGroupAction({ name: '   ' })

        // Тогда: ошибка валидации, группа не создаётся
        for (const result of [empty, spaces]) {
            expect(result.ok).toBe(false)
            if (result.ok) throw new Error('ожидалась ошибка')
            expect(result.fieldErrors?.name).toBeTruthy()
        }
        expect(prismaMock.group.create).not.toHaveBeenCalled()
    })

    it('должен сообщать об ошибке, если группа с таким названием уже есть', async () => {
        // Дано: группа с названием «РИ-101» уже существует
        prismaMock.group.findUnique.mockResolvedValue({ id: 'existing' })

        // Когда: администратор пытается создать дубль
        const result = await createGroupAction({ name: 'РИ-101' })

        // Тогда: показана ошибка, вторая запись не создаётся
        expect(result).toEqual({
            ok: false,
            fieldErrors: { name: DUPLICATE_ERROR },
        })
        expect(prismaMock.group.create).not.toHaveBeenCalled()
    })

    it('должен обрабатывать гонку по уникальному названию (P2002)', async () => {
        // Дано: проверка не нашла дубликат, но create падает с P2002
        prismaMock.group.create.mockRejectedValue({ code: 'P2002' })

        // Когда: администратор создаёт группу
        const result = await createGroupAction({ name: 'РИ-101' })

        // Тогда: ошибка дубликата, а не падение
        expect(result).toEqual({
            ok: false,
            fieldErrors: { name: DUPLICATE_ERROR },
        })
    })

    it('должен создавать группу с обрезанным названием и обновлять профиль', async () => {
        // Дано: администратор вводит название с пробелами по краям
        // Когда: он сохраняет группу
        const result = await createGroupAction({ name: '  РИ-101  ' })

        // Тогда: группа создана без лишних пробелов, профиль студентов перевалидирован
        expect(result).toEqual({ ok: true, message: 'Группа «РИ-101» создана' })
        expect(prismaMock.group.create).toHaveBeenCalledWith({
            data: { name: 'РИ-101' },
        })
        expect(revalidatePathMock).toHaveBeenCalledWith('/admin/groups')
        expect(revalidatePathMock).toHaveBeenCalledWith('/profile')
    })
})

describe('Переименование учебной группы', () => {
    it('должен переименовывать существующую группу', async () => {
        // Дано: группа «РИ-101» существует
        prismaMock.group.findUnique
            .mockResolvedValueOnce({ id: 'g1', name: 'РИ-101' })
            .mockResolvedValueOnce(null)

        // Когда: администратор сохраняет новое название
        const result = await renameGroupAction({ id: 'g1', name: 'РИ-200' })

        // Тогда: название обновлено, профиль студентов перевалидирован для нового названия
        expect(result).toEqual({ ok: true, message: 'Группа переименована' })
        expect(prismaMock.group.update).toHaveBeenCalledWith({
            where: { id: 'g1' },
            data: { name: 'РИ-200' },
        })
        expect(revalidatePathMock).toHaveBeenCalledWith('/admin/groups')
        expect(revalidatePathMock).toHaveBeenCalledWith('/profile')
    })

    it('должен отклонять пустое новое название', async () => {
        // Дано/Когда: администратор пытается сохранить пустое название
        const result = await renameGroupAction({ id: 'g1', name: '  ' })

        // Тогда: ошибка валидации, группа не меняется
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.name).toBeTruthy()
        expect(prismaMock.group.update).not.toHaveBeenCalled()
    })

    it('должен сообщать, если переименовываемая группа не найдена', async () => {
        // Дано: группы с таким id нет
        prismaMock.group.findUnique.mockResolvedValue(null)

        // Когда: администратор переименовывает группу
        const result = await renameGroupAction({ id: 'missing', name: 'РИ-200' })

        // Тогда: понятная ошибка, БД не меняется
        expect(result).toEqual({ ok: false, formError: 'Группа не найдена' })
        expect(prismaMock.group.update).not.toHaveBeenCalled()
    })

    it('должен запрещать переименование в название другой существующей группы', async () => {
        // Дано: есть другая группа с названием «РИ-200»
        prismaMock.group.findUnique
            .mockResolvedValueOnce({ id: 'g1', name: 'РИ-101' })
            .mockResolvedValueOnce({ id: 'g2' })

        // Когда: администратор переименовывает первую группу в «РИ-200»
        const result = await renameGroupAction({ id: 'g1', name: 'РИ-200' })

        // Тогда: ошибка дубликата, название не меняется
        expect(result).toEqual({
            ok: false,
            fieldErrors: { name: DUPLICATE_ERROR },
        })
        expect(prismaMock.group.update).not.toHaveBeenCalled()
    })

    it('должен обрабатывать гонку по уникальному названию при переименовании', async () => {
        // Дано: проверка не нашла дубликат, но update падает с P2002
        prismaMock.group.findUnique
            .mockResolvedValueOnce({ id: 'g1', name: 'РИ-101' })
            .mockResolvedValueOnce(null)
        prismaMock.group.update.mockRejectedValue({ code: 'P2002' })

        // Когда: администратор сохраняет новое название
        const result = await renameGroupAction({ id: 'g1', name: 'РИ-200' })

        // Тогда: ошибка дубликата
        expect(result).toEqual({
            ok: false,
            fieldErrors: { name: DUPLICATE_ERROR },
        })
    })
})

describe('Удаление учебной группы', () => {
    it('должен удалять группу, не удаляя студентов', async () => {
        // Дано: к группе прикреплены студенты (связь хранится в User.groupId)
        // Когда: администратор удаляет группу
        const result = await deleteGroupAction({ id: 'g1' })

        // Тогда: запись группы удалена; студентов не трогаем —
        // User.groupId сбрасывает в null внешний ключ onDelete: SetNull
        expect(result).toEqual({ ok: true, message: 'Группа удалена' })
        expect(prismaMock.group.delete).toHaveBeenCalledWith({ where: { id: 'g1' } })
        expect(revalidatePathMock).toHaveBeenCalledWith('/admin/groups')
        expect(revalidatePathMock).toHaveBeenCalledWith('/profile')
    })

    it('должен сообщать, если удаляемая группа не найдена', async () => {
        // Дано: группа уже удалена другим администратором
        prismaMock.group.delete.mockRejectedValue({ code: 'P2025' })

        // Когда: администратор пытается её удалить
        const result = await deleteGroupAction({ id: 'missing' })

        // Тогда: понятная ошибка
        expect(result).toEqual({ ok: false, formError: 'Группа не найдена' })
    })

    it('не должен удалять группу пользователю без прав администратора', async () => {
        // Дано: действие вызывает студент
        authMock.getCurrentUser.mockResolvedValue(STUDENT)

        // Когда: он пытается удалить группу
        const result = await deleteGroupAction({ id: 'g1' })

        // Тогда: доступ запрещён, запись не удаляется
        expect(result).toEqual({ ok: false, formError: 'Доступ запрещён' })
        expect(prismaMock.group.delete).not.toHaveBeenCalled()
    })
})
