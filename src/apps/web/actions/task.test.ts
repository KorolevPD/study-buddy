import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, authMock } = vi.hoisted(() => ({
    prismaMock: {
        task: {
            create: vi.fn(),
            updateMany: vi.fn(),
            findFirst: vi.fn(),
            deleteMany: vi.fn(),
            findMany: vi.fn(),
        },
    },
    authMock: {
        getCurrentUser: vi.fn(),
    },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/auth', () => authMock)
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import {
    createTaskAction,
    deleteTaskAction,
    getTasksAction,
    updateTaskAction,
    updateTaskPeriodAction,
} from './task'

const USER = {
    id: 'u1',
    email: 'a@b.ru',
    name: 'Анна',
    role: 'STUDENT' as const,
    groupId: null,
    pointsBalance: 0,
}

const TASK_RECORD = {
    id: 't1',
    userId: 'u1',
    title: 'Контрольная',
    description: 'Подготовиться',
    startDate: new Date('2026-12-04T00:00:00.000Z'),
    endDate: new Date('2026-12-06T00:00:00.000Z'),
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
}

const validCreateInput = {
    title: 'Контрольная',
    description: '  Подготовиться  ',
    startDate: '2026-12-04',
    endDate: '2026-12-06',
}

beforeEach(() => {
    vi.clearAllMocks()
    authMock.getCurrentUser.mockResolvedValue(USER)
})

describe('Создание задачи', () => {
    it('не должен создавать задачу без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: клиент напрямую вызывает Server Action
        const result = await createTaskAction(validCreateInput)

        // Тогда: действие отклонено, БД не трогаем
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Требуется авторизация')
        expect(prismaMock.task.create).not.toHaveBeenCalled()
    })

    it('должен сохранять задачу за текущим пользователем и возвращать её для UI', async () => {
        // Дано: пользователь авторизован
        prismaMock.task.create.mockResolvedValue(TASK_RECORD)

        // Когда: он отправляет валидную форму
        const result = await createTaskAction(validCreateInput)

        // Тогда: задача создана с userId, датами и обрезанным описанием
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.task).toMatchObject({
            id: 't1',
            title: 'Контрольная',
            description: 'Подготовиться',
            startDate: '2026-12-04',
            endDate: '2026-12-06',
        })

        const createArgs = prismaMock.task.create.mock.calls[0]?.[0] as {
            data: {
                userId: string
                description: string | null
                startDate: Date
                endDate: Date
            }
        }
        expect(createArgs.data.userId).toBe('u1')
        expect(createArgs.data.description).toBe('Подготовиться')
        expect(createArgs.data.startDate).toEqual(new Date('2026-12-04T00:00:00.000Z'))
        expect(createArgs.data.endDate).toEqual(new Date('2026-12-06T00:00:00.000Z'))
    })

    it('должен сохранять пустое описание как null', async () => {
        // Дано: пользователь авторизован
        prismaMock.task.create.mockResolvedValue({ ...TASK_RECORD, description: null })

        // Когда: он не заполняет описание
        await createTaskAction({ ...validCreateInput, description: '   ' })

        // Тогда: в БД уходит null
        const createArgs = prismaMock.task.create.mock.calls[0]?.[0] as {
            data: { description: string | null }
        }
        expect(createArgs.data.description).toBeNull()
    })

    it('должен отклонять пустое или слишком короткое название', async () => {
        // Дано/Когда: название пустое или из двух символов
        const empty = await createTaskAction({ ...validCreateInput, title: '   ' })
        const short = await createTaskAction({ ...validCreateInput, title: 'АБ' })

        // Тогда: ошибка по полю title, сохранения нет
        expect(empty.ok).toBe(false)
        if (empty.ok) throw new Error('ожидалась ошибка')
        expect(empty.fieldErrors?.title).toBeTruthy()

        expect(short.ok).toBe(false)
        if (short.ok) throw new Error('ожидалась ошибка')
        expect(short.fieldErrors?.title).toBeTruthy()
        expect(prismaMock.task.create).not.toHaveBeenCalled()
    })

    it('должен отклонять дату окончания раньше даты начала', async () => {
        // Дано/Когда: конец периода раньше начала
        const result = await createTaskAction({
            ...validCreateInput,
            startDate: '2026-12-06',
            endDate: '2026-12-04',
        })

        // Тогда: ошибка под полем endDate, сохранения нет
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.endDate).toBe(
            'Дата окончания не может быть раньше даты начала'
        )
        expect(prismaMock.task.create).not.toHaveBeenCalled()
    })

    it('должен отклонять несуществующую календарную дату', async () => {
        // Дано/Когда: 31 февраля не существует
        const result = await createTaskAction({
            ...validCreateInput,
            startDate: '2026-02-31',
            endDate: '2026-03-01',
        })

        // Тогда: ошибка валидации, сохранения нет
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.startDate).toBe('Некорректная дата')
        expect(prismaMock.task.create).not.toHaveBeenCalled()
    })
})

describe('Редактирование задачи', () => {
    it('не должен изменять чужую задачу', async () => {
        // Дано: updateMany не нашёл задачу с таким userId
        prismaMock.task.updateMany.mockResolvedValue({ count: 0 })

        // Когда: пользователь подставляет id чужой задачи
        const result = await updateTaskAction({ id: 'foreign', ...validCreateInput })

        // Тогда: ошибка доступа, запись не читается и не меняется
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Нет доступа к задаче')
        expect(prismaMock.task.findFirst).not.toHaveBeenCalled()

        const updateArgs = prismaMock.task.updateMany.mock.calls[0]?.[0] as {
            where: { id: string; userId: string }
        }
        expect(updateArgs.where).toEqual({ id: 'foreign', userId: 'u1' })
    })

    it('должен сохранять изменения своей задачи', async () => {
        // Дано: задача принадлежит пользователю
        prismaMock.task.updateMany.mockResolvedValue({ count: 1 })
        prismaMock.task.findFirst.mockResolvedValue(TASK_RECORD)

        // Когда: он меняет название, описание и период
        const result = await updateTaskAction({ id: 't1', ...validCreateInput })

        // Тогда: изменения сохранены, UI получает обновлённую задачу
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.task?.id).toBe('t1')
        expect(prismaMock.task.updateMany).toHaveBeenCalledWith({
            where: { id: 't1', userId: 'u1' },
            data: expect.objectContaining({
                title: 'Контрольная',
                description: 'Подготовиться',
                startDate: new Date('2026-12-04T00:00:00.000Z'),
                endDate: new Date('2026-12-06T00:00:00.000Z'),
            }),
        })
    })

    it('не должен редактировать задачу без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: вызывается действие
        const result = await updateTaskAction({ id: 't1', ...validCreateInput })

        // Тогда: действие отклонено
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Требуется авторизация')
        expect(prismaMock.task.updateMany).not.toHaveBeenCalled()
    })
})

describe('Обновление периода задачи (drag/resize)', () => {
    it('не должен обновлять период без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: клиент напрямую вызывает действие
        const result = await updateTaskPeriodAction({
            id: 't1',
            startDate: '2026-12-05',
            endDate: '2026-12-07',
        })

        // Тогда: действие отклонено, БД не трогаем
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Требуется авторизация')
        expect(prismaMock.task.updateMany).not.toHaveBeenCalled()
    })

    it('не должен обновлять период чужой задачи', async () => {
        // Дано: updateMany не нашёл задачу с таким userId
        prismaMock.task.updateMany.mockResolvedValue({ count: 0 })

        // Когда: пользователь подставляет id чужой задачи
        const result = await updateTaskPeriodAction({
            id: 'foreign',
            startDate: '2026-12-05',
            endDate: '2026-12-07',
        })

        // Тогда: ошибка доступа, проверка владельца в where
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Нет доступа к задаче')
        expect(prismaMock.task.updateMany).toHaveBeenCalledWith({
            where: { id: 'foreign', userId: 'u1' },
            data: {
                startDate: new Date('2026-12-05T00:00:00.000Z'),
                endDate: new Date('2026-12-07T00:00:00.000Z'),
            },
        })
        expect(prismaMock.task.findFirst).not.toHaveBeenCalled()
    })

    it('должен сохранять только новые даты своей задачи', async () => {
        // Дано: задача принадлежит пользователю
        prismaMock.task.updateMany.mockResolvedValue({ count: 1 })
        prismaMock.task.findFirst.mockResolvedValue({
            ...TASK_RECORD,
            startDate: new Date('2026-12-05T00:00:00.000Z'),
            endDate: new Date('2026-12-07T00:00:00.000Z'),
        })

        // Когда: студент перетащил задачу
        const result = await updateTaskPeriodAction({
            id: 't1',
            startDate: '2026-12-05',
            endDate: '2026-12-07',
        })

        // Тогда: изменены только даты, title/description не затрагиваются
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.task).toMatchObject({
            id: 't1',
            startDate: '2026-12-05',
            endDate: '2026-12-07',
        })
        expect(prismaMock.task.updateMany).toHaveBeenCalledWith({
            where: { id: 't1', userId: 'u1' },
            data: {
                startDate: new Date('2026-12-05T00:00:00.000Z'),
                endDate: new Date('2026-12-07T00:00:00.000Z'),
            },
        })
    })

    it('должен отклонять дату окончания раньше даты начала', async () => {
        // Дано/Когда: конец периода раньше начала
        const result = await updateTaskPeriodAction({
            id: 't1',
            startDate: '2026-12-07',
            endDate: '2026-12-05',
        })

        // Тогда: ошибка валидации, сохранения нет, endDate >= startDate
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.endDate).toBe(
            'Дата окончания не может быть раньше даты начала'
        )
        expect(prismaMock.task.updateMany).not.toHaveBeenCalled()
    })
})

describe('Удаление задачи', () => {
    it('не должен удалять чужую задачу', async () => {
        // Дано: deleteMany не нашёл задачу пользователя
        prismaMock.task.deleteMany.mockResolvedValue({ count: 0 })

        // Когда: пользователь подставляет id чужой задачи
        const result = await deleteTaskAction({ id: 'foreign' })

        // Тогда: ошибка доступа, данные не меняются
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Нет доступа к задаче')
        expect(prismaMock.task.deleteMany).toHaveBeenCalledWith({
            where: { id: 'foreign', userId: 'u1' },
        })
    })

    it('должен удалять свою задачу', async () => {
        // Дано: задача принадлежит пользователю
        prismaMock.task.deleteMany.mockResolvedValue({ count: 1 })

        // Когда: он подтверждает удаление
        const result = await deleteTaskAction({ id: 't1' })

        // Тогда: операция успешна
        expect(result.ok).toBe(true)
        expect(prismaMock.task.deleteMany).toHaveBeenCalledWith({
            where: { id: 't1', userId: 'u1' },
        })
    })
})

describe('Выборка задач за диапазон', () => {
    it('должен возвращать только задачи текущего пользователя за видимый период', async () => {
        // Дано: в БД есть задачи пользователя
        prismaMock.task.findMany.mockResolvedValue([TASK_RECORD])

        // Когда: календарь запрашивает сетку месяца
        const result = await getTasksAction({
            startDate: '2026-11-30',
            endDate: '2027-01-10',
        })

        // Тогда: фильтр по userId и пересечению периода обязателен
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.tasks).toEqual([
            {
                id: 't1',
                title: 'Контрольная',
                description: 'Подготовиться',
                startDate: '2026-12-04',
                endDate: '2026-12-06',
            },
        ])
        expect(prismaMock.task.findMany).toHaveBeenCalledWith({
            where: {
                userId: 'u1',
                startDate: { lte: new Date('2027-01-10T00:00:00.000Z') },
                endDate: { gte: new Date('2026-11-30T00:00:00.000Z') },
            },
            orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
        })
    })

    it('не должен отдавать задачи без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: клиент вызывает выборку
        const result = await getTasksAction({
            startDate: '2026-11-30',
            endDate: '2027-01-10',
        })

        // Тогда: ошибка авторизации, БД не читается
        expect(result.ok).toBe(false)
        expect(prismaMock.task.findMany).not.toHaveBeenCalled()
    })

    it('должен возвращать сообщение об ошибке при падении БД', async () => {
        // Дано: запрос к БД падает
        prismaMock.task.findMany.mockRejectedValue(new Error('db is down'))

        // Когда: календарь загружает задачи
        const result = await getTasksAction({
            startDate: '2026-11-30',
            endDate: '2027-01-10',
        })

        // Тогда: UI получает ошибку для показа кнопки «Повторить»
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Не удалось загрузить задачи')
    })
})
