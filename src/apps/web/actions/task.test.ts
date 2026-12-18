import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, authMock } = vi.hoisted(() => {
    const prismaMock = {
        task: {
            create: vi.fn(),
            updateMany: vi.fn(),
            update: vi.fn(),
            findFirst: vi.fn(),
            findUnique: vi.fn(),
            deleteMany: vi.fn(),
            findMany: vi.fn(),
        },
        taskAttachment: {
            deleteMany: vi.fn(),
        },
        group: {
            findUnique: vi.fn(),
            findMany: vi.fn(),
        },
        user: {
            findMany: vi.fn(),
            updateMany: vi.fn(),
        },
        pointTransaction: {
            createMany: vi.fn(),
        },
        $transaction: vi.fn(),
    }
    return {
        prismaMock,
        authMock: {
            getCurrentUser: vi.fn(),
        },
    }
})

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/auth', () => authMock)
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import {
    closeTaskAction,
    createTaskAction,
    deleteTaskAction,
    deleteTaskAttachmentAction,
    getPointRecipientsAction,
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
    prismaMock.$transaction.mockImplementation(
        async (callback: (transaction: typeof prismaMock) => unknown) =>
            callback(prismaMock)
    )
})

const PNG_BYTES = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01,
])

function taskFormData(
    values: Partial<Record<string, string>> = {},
    files: File[] = []
): FormData {
    const formData = new FormData()
    const base = {
        title: 'Контрольная',
        description: 'Подготовиться',
        startDate: '2026-12-04',
        endDate: '2026-12-06',
        ...values,
    }
    for (const [key, value] of Object.entries(base)) {
        if (value !== undefined) formData.append(key, value)
    }
    for (const file of files) formData.append('attachments', file)
    return formData
}

function imageFile(type: string, bytes: Uint8Array = PNG_BYTES, name = 'task.png'): File {
    return new File([bytes as BlobPart], name, { type })
}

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
                groupId: null,
                canEdit: true,
                points: null,
                status: 'OPEN',
                canClose: false,
                attachments: [],
            },
        ])
        expect(prismaMock.task.findMany).toHaveBeenCalledWith({
            where: {
                userId: 'u1',
                startDate: { lte: new Date('2027-01-10T00:00:00.000Z') },
                endDate: { gte: new Date('2026-11-30T00:00:00.000Z') },
            },
            select: expect.objectContaining({
                id: true,
                userId: true,
                groupId: true,
                title: true,
                description: true,
                startDate: true,
                endDate: true,
                attachments: expect.objectContaining({
                    select: { id: true, mimeType: true, sizeBytes: true, position: true },
                }),
            }),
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

describe('Групповые задания (Issue #59)', () => {
    it('должен создавать задание для всей группы от имени старосты', async () => {
        // Дано: староста группы g1 включает «Для всей группы»
        authMock.getCurrentUser.mockResolvedValue({
            ...USER,
            id: 'h1',
            role: 'HEADMAN' as const,
            groupId: 'g1',
        })
        prismaMock.task.create.mockResolvedValue({
            ...TASK_RECORD,
            userId: 'h1',
            groupId: 'g1',
        })

        // Когда: он сохраняет форму
        const result = await createTaskAction(
            taskFormData({ groupForAll: 'true' })
        )

        // Тогда: задание привязано к группе пользователя
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.task?.groupId).toBe('g1')
        expect(result.task?.canEdit).toBe(true)
        const createArgs = prismaMock.task.create.mock.calls[0]?.[0] as {
            data: { groupId?: string | null }
        }
        expect(createArgs.data.groupId).toBe('g1')
    })

    it('не должен разрешать студенту создавать групповое задание', async () => {
        // Дано: студент подставляет groupForAll=true
        prismaMock.task.create.mockResolvedValue({ ...TASK_RECORD, groupId: null })

        // Когда: форма отправлена
        await createTaskAction(taskFormData({ groupForAll: 'true' }))

        // Тогда: поле groupId не устанавливается, задание остаётся личным
        const createArgs = prismaMock.task.create.mock.calls[0]?.[0] as {
            data: Record<string, unknown>
        }
        expect(createArgs.data).not.toHaveProperty('groupId')
    })

    it('должен сохранять вложения вместе с заданием в одном create', async () => {
        // Дано: пользователь прикрепил PNG
        prismaMock.task.create.mockResolvedValue({
            ...TASK_RECORD,
            attachments: [
                { id: 'a1', mimeType: 'image/png', sizeBytes: PNG_BYTES.byteLength, position: 0 },
            ],
        })

        // Когда: он отправляет форму с файлом
        const result = await createTaskAction(
            taskFormData({}, [imageFile('image/png')])
        )

        // Тогда: вложение записывается вложенным create без отдельного запроса
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.task?.attachments).toEqual([
            { id: 'a1', mimeType: 'image/png', sizeBytes: PNG_BYTES.byteLength, position: 0 },
        ])
        const createArgs = prismaMock.task.create.mock.calls[0]?.[0] as {
            data: {
                attachments?: {
                    create: Array<{
                        data: Buffer
                        mimeType: string
                        sizeBytes: number
                        position: number
                    }>
                }
            }
        }
        expect(createArgs.data.attachments?.create).toHaveLength(1)
        expect(createArgs.data.attachments?.create[0]).toMatchObject({
            mimeType: 'image/png',
            sizeBytes: PNG_BYTES.byteLength,
            position: 0,
        })
        expect(createArgs.data.attachments?.create[0]?.data).toEqual(
            Buffer.from(PNG_BYTES)
        )
    })

    it('должен отклонять GIF, но сохранять задание без вложений', async () => {
        // Дано: выбран неподдерживаемый тип image/gif
        prismaMock.task.create.mockResolvedValue(TASK_RECORD)

        // Когда: форма отправлена
        const result = await createTaskAction(
            taskFormData({}, [imageFile('image/gif', PNG_BYTES, 'anim.gif')])
        )

        // Тогда: задание сохраняется, файл пропущен, в ответе понятное предупреждение
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.message).toContain('Вложения отклонены')
        const createArgs = prismaMock.task.create.mock.calls[0]?.[0] as {
            data: Record<string, unknown>
        }
        expect(createArgs.data).not.toHaveProperty('attachments')
    })

    it('должен отклонять подменённый MIME по сигнатуре, но сохранять задание', async () => {
        // Дано: файл объявлен PNG, но внутри байты JPEG
        prismaMock.task.create.mockResolvedValue(TASK_RECORD)
        const fakePng = imageFile(
            'image/png',
            new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
            'fake.png'
        )

        // Когда: форма отправлена
        const result = await createTaskAction(taskFormData({}, [fakePng]))

        // Тогда: сервер не пишет поддельный файл, задание сохранено
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.message).toContain('не совпадает')
        const createArgs = prismaMock.task.create.mock.calls[0]?.[0] as {
            data: Record<string, unknown>
        }
        expect(createArgs.data).not.toHaveProperty('attachments')
    })

    it('должен отклонять шестое изображение и не сохранять задание', async () => {
        // Дано: к форме прикреплено 6 файлов
        const files = Array.from({ length: 6 }, (_, index) =>
            imageFile('image/png', PNG_BYTES, `task-${index}.png`)
        )

        // Когда: форма отправлена
        const result = await createTaskAction(taskFormData({}, files))

        // Тогда: ошибка количества, частично записанных данных нет
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe(
            'К заданию можно прикрепить не больше 5 изображений'
        )
        expect(prismaMock.task.create).not.toHaveBeenCalled()
    })

    it('должен добавлять вложение при редактировании своей задачи', async () => {
        // Дано: личная задача пользователя без вложений
        prismaMock.task.findFirst.mockResolvedValue({
            ...TASK_RECORD,
            groupId: null,
            attachments: [],
        })
        prismaMock.task.update.mockResolvedValue({
            ...TASK_RECORD,
            attachments: [
                { id: 'a1', mimeType: 'image/png', sizeBytes: PNG_BYTES.byteLength, position: 0 },
            ],
        })

        // Когда: пользователь редактирует задачу и прикрепляет PNG
        const result = await updateTaskAction(
            taskFormData({ id: 't1' }, [imageFile('image/png')])
        )

        // Тогда: задание и вложение сохраняются в одной транзакции
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(prismaMock.$transaction).toHaveBeenCalledTimes(1)
        expect(prismaMock.task.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 't1' },
                data: expect.objectContaining({
                    attachments: { create: [expect.objectContaining({ position: 0 })] },
                }),
            })
        )
    })

    it('не должен позволять студенту удалить вложение чужого группового задания', async () => {
        // Дано: групповое задание создано другим пользователем
        prismaMock.task.findFirst.mockResolvedValue({
            id: 't1',
            userId: 'teacher-1',
            groupId: 'g1',
        })

        // Когда: студент напрямую вызывает действие удаления вложения
        const result = await deleteTaskAttachmentAction({
            taskId: 't1',
            attachmentId: 'a1',
        })

        // Тогда: доступ запрещён, вложение не удаляется
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Нет доступа к задаче')
        expect(prismaMock.taskAttachment.deleteMany).not.toHaveBeenCalled()
    })

    it('должен удалять вложение своей задачи', async () => {
        // Дано: личная задача со вложением
        prismaMock.task.findFirst.mockResolvedValue({
            id: 't1',
            userId: 'u1',
            groupId: null,
        })
        prismaMock.taskAttachment.deleteMany.mockResolvedValue({ count: 1 })

        // Когда: пользователь удаляет вложение в форме
        const result = await deleteTaskAttachmentAction({
            taskId: 't1',
            attachmentId: 'a1',
        })

        // Тогда: запись вложения удалена из БД
        expect(result.ok).toBe(true)
        expect(prismaMock.taskAttachment.deleteMany).toHaveBeenCalledWith({
            where: { id: 'a1', taskId: 't1' },
        })
    })

    it('должен возвращать групповые задания студенту группы только на чтение', async () => {
        // Дано: студент группы g1, в БД есть чужое групповое задание
        authMock.getCurrentUser.mockResolvedValue({
            ...USER,
            groupId: 'g1',
        })
        prismaMock.task.findMany.mockResolvedValue([
            { ...TASK_RECORD, userId: 'teacher-1', groupId: 'g1', attachments: [] },
        ])

        // Когда: календарь запрашивает задачи
        const result = await getTasksAction({
            startDate: '2026-11-30',
            endDate: '2027-01-10',
        })

        // Тогда: выборка ищет свои и групповые задания, редактирование запрещено
        expect(prismaMock.task.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    OR: [{ userId: 'u1' }, { groupId: 'g1' }],
                }),
            })
        )
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.tasks[0]).toMatchObject({
            id: 't1',
            groupId: 'g1',
            canEdit: false,
        })
    })
})


describe('Поинты и выбор группы преподавателем (Issue #81)', () => {
    const TEACHER = {
        ...USER,
        id: 't1',
        role: 'TEACHER' as const,
        groupId: null,
    }

    it('должен позволять TEACHER выбрать любую группу и сохранить поинты', async () => {
        // Дано: преподаватель не состоит в группе g2, но выбирает её для задания
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.group.findUnique.mockResolvedValue({ id: 'g2' })
        prismaMock.task.create.mockResolvedValue({
            ...TASK_RECORD,
            userId: 't1',
            groupId: 'g2',
            points: 250,
            status: 'OPEN',
        })

        // Когда: он отправляет форму с группой g2 и поинтами 250
        const result = await createTaskAction(
            taskFormData({ groupId: 'g2', points: '250' })
        )

        // Тогда: задание привязано к выбранной группе и сохраняет поинты
        expect(result.ok).toBe(true)
        if (!result.ok) throw new Error('ожидался успех')
        expect(result.task).toMatchObject({
            groupId: 'g2',
            points: 250,
            status: 'OPEN',
        })
        const createArgs = prismaMock.task.create.mock.calls[0]?.[0] as {
            data: { groupId?: string | null; points?: number | null }
        }
        expect(createArgs.data.groupId).toBe('g2')
        expect(createArgs.data.points).toBe(250)
    })

    it('должен отклонять несуществующую группу при создании задания', async () => {
        // Дано: TEACHER указал несуществующий id группы
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.group.findUnique.mockResolvedValue(null)

        // Когда: он отправляет форму
        const result = await createTaskAction(
            taskFormData({ groupId: 'missing', points: '100' })
        )

        // Тогда: ошибка по полю groupId, задание не создаётся
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.fieldErrors?.groupId).toBe('Группа не найдена')
        expect(prismaMock.task.create).not.toHaveBeenCalled()
    })

    it('должен сохранять изменённые преподавателем поинты при редактировании', async () => {
        // Дано: преподаватель редактирует групповое задание
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.group.findUnique.mockResolvedValue({ id: 'g2' })
        prismaMock.task.findFirst.mockResolvedValue({
            ...TASK_RECORD,
            userId: 't1',
            groupId: 'g2',
            points: 100,
            attachments: [],
        })
        prismaMock.task.update.mockResolvedValue({
            ...TASK_RECORD,
            userId: 't1',
            groupId: 'g2',
            points: 420,
            status: 'OPEN',
        })

        // Когда: форма отправлена с новым значением 420
        const result = await updateTaskAction(
            taskFormData({ id: 't1', groupId: 'g2', points: '420' })
        )

        // Тогда: в БД уходит введённое преподавателем число
        expect(result.ok).toBe(true)
        const updateArgs = prismaMock.task.update.mock.calls[0]?.[0] as {
            data: { points?: number | null; groupId?: string | null }
        }
        expect(updateArgs.data.points).toBe(420)
        expect(updateArgs.data.groupId).toBe('g2')
    })

    it('не должен сохранять поинты и произвольную группу от имени студента', async () => {
        // Дано: студент подставляет groupId и points
        prismaMock.task.create.mockResolvedValue(TASK_RECORD)

        // Когда: форма отправлена
        await createTaskAction(taskFormData({ groupId: 'g2', points: '999' }))

        // Тогда: ни группа, ни поинты не записываются
        const createArgs = prismaMock.task.create.mock.calls[0]?.[0] as {
            data: Record<string, unknown>
        }
        expect(createArgs.data).not.toHaveProperty('groupId')
        expect(createArgs.data).not.toHaveProperty('points')
    })
})

describe('Закрытие задания с начислением поинтов (Issue #81, #88)', () => {
    const TEACHER = {
        ...USER,
        id: 't1',
        role: 'TEACHER' as const,
        groupId: null,
    }
    const OPEN_TASK = {
        id: 't1',
        groupId: 'g1',
        points: 150,
    }

    it('должен начислять поинты только выбранным получателям', async () => {
        // Дано: TEACHER закрывает задание с поинтами 150 и выбрал только студента s1
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.task.findUnique.mockResolvedValue(OPEN_TASK)
        prismaMock.user.findMany.mockResolvedValue([{ id: 's1' }])
        prismaMock.task.updateMany.mockResolvedValue({ count: 1 })
        prismaMock.pointTransaction.createMany.mockResolvedValue({ count: 1 })
        prismaMock.user.updateMany.mockResolvedValue({ count: 1 })

        // Когда: он подтверждает закрытие с выбранным получателем
        const result = await closeTaskAction({ id: 't1', recipientIds: ['s1'] })

        // Тогда: поинты начисляются только s1
        expect(result).toEqual({
            ok: true,
            message: 'Задание закрыто. Поинты начислены: 1',
        })
        expect(prismaMock.user.findMany).toHaveBeenCalledWith({
            where: {
                id: { in: ['s1'] },
                groupId: 'g1',
                role: { in: ['STUDENT', 'HEADMAN'] },
            },
            select: { id: true },
        })
        expect(prismaMock.task.updateMany).toHaveBeenCalledWith({
            where: {
                id: 't1',
                groupId: { not: null },
                points: { gt: 0 },
                status: 'OPEN',
            },
            data: expect.objectContaining({ status: 'CLOSED' }),
        })
        expect(prismaMock.pointTransaction.createMany).toHaveBeenCalledWith({
            data: [
                expect.objectContaining({
                    userId: 's1',
                    taskId: 't1',
                    amount: 150,
                    availableAt: expect.any(Date),
                }),
            ],
        })
        expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
            where: { id: { in: ['s1'] } },
            data: { pointsBalance: { increment: 150 } },
        })
    })

    it('должен дедуплицировать повторяющихся получателей', async () => {
        // Дано: TEACHER передал один и тот же id дважды
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.task.findUnique.mockResolvedValue(OPEN_TASK)
        prismaMock.user.findMany.mockResolvedValue([{ id: 's1' }])
        prismaMock.task.updateMany.mockResolvedValue({ count: 1 })
        prismaMock.pointTransaction.createMany.mockResolvedValue({ count: 1 })
        prismaMock.user.updateMany.mockResolvedValue({ count: 1 })

        // Когда: он закрывает задание
        const result = await closeTaskAction({
            id: 't1',
            recipientIds: ['s1', 's1'],
        })

        // Тогда: s1 получает поинты ровно один раз
        expect(result.ok).toBe(true)
        expect(prismaMock.user.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ id: { in: ['s1'] } }),
            })
        )
        expect(prismaMock.pointTransaction.createMany).toHaveBeenCalledWith({
            data: [expect.objectContaining({ userId: 's1', amount: 150 })],
        })
    })

    it('не должен закрывать задание без выбранных получателей', async () => {
        // Дано: TEACHER передал пустой список получателей
        authMock.getCurrentUser.mockResolvedValue(TEACHER)

        // Когда: он вызывает закрытие напрямую
        const result = await closeTaskAction({ id: 't1', recipientIds: [] })

        // Тогда: ошибка валидации, задание не меняется
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Выберите хотя бы одного студента')
        expect(prismaMock.$transaction).not.toHaveBeenCalled()
        expect(prismaMock.task.updateMany).not.toHaveBeenCalled()
    })

    it('не должен начислять поинты постороннему пользователю', async () => {
        // Дано: TEACHER передал id пользователя не из группы или с ролью TEACHER/ADMIN
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.task.findUnique.mockResolvedValue(OPEN_TASK)
        prismaMock.user.findMany.mockResolvedValue([])

        // Когда: он вызывает закрытие
        const result = await closeTaskAction({ id: 't1', recipientIds: ['stranger'] })

        // Тогда: операция отклоняется до закрытия задания и начислений
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Выберите получателей из участников группы')
        expect(prismaMock.task.updateMany).not.toHaveBeenCalled()
        expect(prismaMock.pointTransaction.createMany).not.toHaveBeenCalled()
        expect(prismaMock.user.updateMany).not.toHaveBeenCalled()
    })

    it('не должен создавать новые начисления при повторном закрытии', async () => {
        // Дано: задание уже закрыто — атомарное обновление не нашло OPEN-задачу
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.task.findUnique.mockResolvedValue(OPEN_TASK)
        prismaMock.user.findMany.mockResolvedValue([{ id: 's1' }])
        prismaMock.task.updateMany.mockResolvedValue({ count: 0 })

        // Когда: преподаватель повторно вызывает закрытие
        const result = await closeTaskAction({ id: 't1', recipientIds: ['s1'] })

        // Тогда: ошибка, начислений и изменения балансов нет
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Задание уже закрыто или недоступно для закрытия')
        expect(prismaMock.pointTransaction.createMany).not.toHaveBeenCalled()
        expect(prismaMock.user.updateMany).not.toHaveBeenCalled()
    })

    it('не должен позволять студенту или старосте закрыть задание напрямую', async () => {
        // Дано: студент вызывает Server Action напрямую
        authMock.getCurrentUser.mockResolvedValue(USER)

        // Когда: он передаёт id задания и получателей
        const result = await closeTaskAction({ id: 't1', recipientIds: ['s1'] })

        // Тогда: сервер отклоняет действие без обращения к БД
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Недостаточно прав для закрытия задания')
        expect(prismaMock.$transaction).not.toHaveBeenCalled()
    })

    it('не должен закрывать личное задание или задание без поинтов', async () => {
        // Дано: TEACHER передаёт id личной задачи/задачи без поинтов
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.task.findUnique.mockResolvedValue({
            id: 'personal',
            groupId: null,
            points: null,
        })

        // Когда: он вызывает закрытие
        const result = await closeTaskAction({
            id: 'personal',
            recipientIds: ['s1'],
        })

        // Тогда: операция отклоняется, начислений нет
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe('Задание уже закрыто или недоступно для закрытия')
        expect(prismaMock.task.updateMany).not.toHaveBeenCalled()
        expect(prismaMock.pointTransaction.createMany).not.toHaveBeenCalled()
    })

    it('должен возвращать преподавателю получателей поинтов для закрываемого задания', async () => {
        // Дано: TEACHER открывает диалог закрытия группового задания с поинтами
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.task.findUnique.mockResolvedValue({
            id: 't1',
            userId: 'other',
            groupId: 'g1',
            points: 150,
            status: 'OPEN',
        })
        prismaMock.user.findMany.mockResolvedValue([
            { id: 's1', name: 'Анна', role: 'STUDENT' },
            { id: 'h1', name: 'Борис', role: 'HEADMAN' },
        ])

        // Когда: он запрашивает получателей для задания
        const result = await getPointRecipientsAction('t1')

        // Тогда: возвращаются участники группы с ролями получателей поинтов
        expect(result).toEqual({
            ok: true,
            recipients: [
                { id: 's1', name: 'Анна', role: 'STUDENT' },
                { id: 'h1', name: 'Борис', role: 'HEADMAN' },
            ],
        })
        expect(prismaMock.user.findMany).toHaveBeenCalledWith({
            where: {
                groupId: 'g1',
                role: { in: ['STUDENT', 'HEADMAN'] },
            },
            select: { id: true, name: true, role: true },
            orderBy: { name: 'asc' },
        })
    })

    it('не должен отдавать получателей поинтов студенту', async () => {
        // Дано: студент вызывает действие напрямую
        authMock.getCurrentUser.mockResolvedValue(USER)

        // Когда: он запрашивает получателей
        const result = await getPointRecipientsAction('t1')

        // Тогда: сервер отклоняет запрос без обращения к БД
        expect(result).toEqual({
            ok: false,
            formError: 'Только преподаватель или администратор может оценивать поинты',
        })
        expect(prismaMock.task.findUnique).not.toHaveBeenCalled()
    })

    it('не должен отдавать получателей для задания, недоступного для закрытия', async () => {
        // Дано: TEACHER запрашивает получателей для уже закрытого задания
        authMock.getCurrentUser.mockResolvedValue(TEACHER)
        prismaMock.task.findUnique.mockResolvedValue({
            id: 't1',
            userId: 'other',
            groupId: 'g1',
            points: 150,
            status: 'CLOSED',
        })

        // Когда: он запрашивает получателей
        const result = await getPointRecipientsAction('t1')

        // Тогда: возвращается ошибка, участники группы не читаются
        expect(result).toEqual({
            ok: false,
            formError: 'Задание уже закрыто или недоступно для закрытия',
        })
        expect(prismaMock.user.findMany).not.toHaveBeenCalled()
    })
})
