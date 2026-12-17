import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarTask } from '@workspace/lib'

const { notFoundMock, requireUserMock, getTaskForUserMock, prismaMock } = vi.hoisted(
    () => ({
        notFoundMock: vi.fn(() => {
            throw new Error('NOT_FOUND')
        }),
        requireUserMock: vi.fn(),
        getTaskForUserMock: vi.fn(),
        prismaMock: {
            user: { findMany: vi.fn() },
            group: { findMany: vi.fn() },
        },
    })
)

vi.mock('next/navigation', () => ({ notFound: notFoundMock }))
vi.mock('@/lib/auth', () => ({ requireUser: requireUserMock }))
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/task-queries', () => ({ getTaskForUser: getTaskForUserMock }))
vi.mock('@/components/tasks/task-page-view', () => ({
    TaskPageView: ({ task }: { task: CalendarTask }) => <div>Страница: {task.id}</div>,
}))

import TaskPage from './page'

const TASK: CalendarTask = {
    id: 't1',
    title: 'Контрольная работа',
    description: 'Подготовиться',
    startDate: '2026-12-04',
    endDate: '2026-12-06',
}

const USER = {
    id: 'u1',
    email: 'a@b.ru',
    name: 'Анна',
    role: 'STUDENT' as const,
    groupId: null,
    pointsBalance: 0,
}

beforeEach(() => {
    vi.clearAllMocks()
    requireUserMock.mockResolvedValue(USER)
})

describe('Страница задания: чтение по id с проверкой владельца', () => {
    it('должен читать задачу по id для текущего пользователя', async () => {
        // Дано: задача существует и принадлежит пользователю
        getTaskForUserMock.mockResolvedValue(TASK)

        // Когда: страница загружается
        const element = await TaskPage({ params: Promise.resolve({ id: TASK.id }) })

        // Тогда: задача запрошена с проверкой владельца, страница отрисована
        expect(getTaskForUserMock).toHaveBeenCalledWith(USER, TASK.id)
        expect(element).toBeTruthy()
    })

    it('должен отдавать 404, если задача не найдена или принадлежит другому пользователю', async () => {
        // Дано: getTaskForUser не возвращает задачу (чужая или несуществующая)
        getTaskForUserMock.mockResolvedValue(null)

        // Когда/Тогда: срабатывает notFound(), данные не раскрываются
        await expect(
            TaskPage({ params: Promise.resolve({ id: 'missing' }) })
        ).rejects.toThrow('NOT_FOUND')
        expect(notFoundMock).toHaveBeenCalled()
    })

    it('должен передавать список студентов и старосты для закрытия задания', async () => {
        // Дано: TEACHER открыл групповое задание с поинтами, доступное для закрытия
        requireUserMock.mockResolvedValue({
            ...USER,
            role: 'TEACHER',
            groupId: null,
        })
        getTaskForUserMock.mockResolvedValue({
            ...TASK,
            groupId: 'g1',
            points: 150,
            status: 'OPEN',
            canClose: true,
        })
        prismaMock.group.findMany.mockResolvedValue([])
        prismaMock.user.findMany.mockResolvedValue([
            { id: 's1', name: 'Анна', role: 'STUDENT' },
            { id: 'h1', name: 'Иван', role: 'HEADMAN' },
        ])

        // Когда: страница загружается
        const element = (await TaskPage({
            params: Promise.resolve({ id: TASK.id }),
        })) as unknown as { props: { pointRecipients?: unknown } }

        // Тогда: получатели читаются из группы задания и передаются в UI
        expect(prismaMock.user.findMany).toHaveBeenCalledWith({
            where: { groupId: 'g1', role: { in: ['STUDENT', 'HEADMAN'] } },
            select: { id: true, name: true, role: true },
            orderBy: { name: 'asc' },
        })
        expect(element.props.pointRecipients).toEqual([
            { id: 's1', name: 'Анна', role: 'STUDENT' },
            { id: 'h1', name: 'Иван', role: 'HEADMAN' },
        ])
    })
})
