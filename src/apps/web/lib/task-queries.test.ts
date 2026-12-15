import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: {
        task: {
            findMany: vi.fn(),
            findFirst: vi.fn(),
        },
    },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

import type { TaskViewer } from '@workspace/lib'
import {
    getTaskForUser,
    listAllTasksForUser,
    listTasksForUser,
    toCalendarTask,
} from './task-queries'

const STUDENT: TaskViewer = { id: 's1', role: 'STUDENT', groupId: 'g1' }
const OUTSIDER: TaskViewer = { id: 's2', role: 'STUDENT', groupId: 'g2' }
const TEACHER: TaskViewer = { id: 't1', role: 'TEACHER', groupId: null }

const PERSONAL = {
    id: 'p1',
    userId: 's1',
    groupId: null,
    title: 'Личная',
    description: null,
    startDate: new Date('2026-12-04T00:00:00.000Z'),
    endDate: new Date('2026-12-06T00:00:00.000Z'),
    attachments: [],
}

const GROUP_TASK = {
    id: 'g-1',
    userId: 't1',
    groupId: 'g1',
    title: 'Групповая',
    description: 'Условие',
    startDate: new Date('2026-12-05T00:00:00.000Z'),
    endDate: new Date('2026-12-07T00:00:00.000Z'),
    attachments: [
        { id: 'a1', mimeType: 'image/png', sizeBytes: 10, position: 0 },
    ],
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Выборка заданий (Issue #59)', () => {
    it('должен возвращать личные и групповые задания и различать право редактирования', async () => {
        // Дано: студент g1 видит свою личную и чужую групповую задачу
        prismaMock.task.findMany.mockResolvedValue([PERSONAL, GROUP_TASK])

        // Когда: календарь запрашивает диапазон
        const tasks = await listTasksForUser(STUDENT, '2026-12-01', '2026-12-31')

        // Тогда: обе задачи в ответе, личную можно менять, групповую — только читать
        expect(tasks.map((task) => task.id)).toEqual(['p1', 'g-1'])
        expect(tasks[0]).toMatchObject({ groupId: null, canEdit: true })
        expect(tasks[1]).toMatchObject({ groupId: 'g1', canEdit: false })
    })

    it('должен объединять свои и групповые задания в условии запроса', async () => {
        // Дано: студент состоит в группе g1
        prismaMock.task.findMany.mockResolvedValue([])

        // Когда: загружаются задачи календаря
        await listTasksForUser(STUDENT, '2026-12-01', '2026-12-31')

        // Тогда: выборка ищет свои и групповые задания за нужный период
        const args = prismaMock.task.findMany.mock.calls[0]?.[0] as {
            where: Record<string, unknown>
        }
        expect(args.where).toMatchObject({
            OR: [{ userId: 's1' }, { groupId: 'g1' }],
        })
    })

    it('должен выбирать только метаданные вложений, без байтов', async () => {
        // Дано: у групповой задачи есть изображение
        prismaMock.task.findMany.mockResolvedValue([GROUP_TASK])

        // Когда: календарь загружает задачи
        await listTasksForUser(STUDENT, '2026-12-01', '2026-12-31')

        // Тогда: в select вложений нет поля data
        const args = prismaMock.task.findMany.mock.calls[0]?.[0] as {
            select: { attachments: { select: Record<string, boolean> } }
        }
        expect(args.select.attachments.select).toEqual({
            id: true,
            mimeType: true,
            sizeBytes: true,
            position: true,
        })
        expect(args.select.attachments.select).not.toHaveProperty('data')
    })

    it('должен отдавать null, если задача не видна пользователю', async () => {
        // Дано: чужая личная задача не находится по условию видимости
        prismaMock.task.findFirst.mockResolvedValue(null)

        // Когда: пользователь запрашивает карточку по прямому id
        const task = await getTaskForUser(OUTSIDER, 'p1')

        // Тогда: возвращается null (страница покажет 404)
        expect(task).toBeNull()
        const args = prismaMock.task.findFirst.mock.calls[0]?.[0] as {
            where: Record<string, unknown>
        }
        expect(args.where).toMatchObject({
            id: 'p1',
            OR: [{ userId: 's2' }, { groupId: 'g2' }],
        })
    })

    it('должен отдавать групповое задание участнику группы', async () => {
        // Дано: задание преподавателя для группы g1
        prismaMock.task.findFirst.mockResolvedValue(GROUP_TASK)

        // Когда: студент g1 открывает карточку
        const task = await getTaskForUser(STUDENT, 'g-1')

        // Тогда: задание приходит с метаданными вложения и запретом редактирования
        expect(task).toMatchObject({
            id: 'g-1',
            groupId: 'g1',
            canEdit: false,
            attachments: [
                { id: 'a1', mimeType: 'image/png', sizeBytes: 10, position: 0 },
            ],
        })
    })

    it('должен разрешать TEACHER менять чужое групповое задание', () => {
        // Дано: групповое задание преподавателя
        // Когда: карточку строит другой TEACHER
        const task = toCalendarTask(GROUP_TASK, { ...TEACHER, id: 't2' })

        // Тогда: управляющая роль получает право редактирования
        expect(task.canEdit).toBe(true)
    })

    it('должен загружать все видимые задания для дашборда без фильтра дат', async () => {
        // Дано: у пользователя есть задачи
        prismaMock.task.findMany.mockResolvedValue([PERSONAL])

        // Когда: дашборд запрашивает все задачи
        const tasks = await listAllTasksForUser(STUDENT)

        // Тогда: фильтра по датам в where нет, возвращаются обе категории
        const args = prismaMock.task.findMany.mock.calls[0]?.[0] as {
            where: Record<string, unknown>
        }
        expect(args.where).not.toHaveProperty('startDate')
        expect(args.where).toMatchObject({
            OR: [{ userId: 's1' }, { groupId: 'g1' }],
        })
        expect(tasks).toHaveLength(1)
    })
})
