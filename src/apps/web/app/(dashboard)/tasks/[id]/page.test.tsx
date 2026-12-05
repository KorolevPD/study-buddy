import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarTask } from '@workspace/lib'

const { notFoundMock, requireUserMock, getTaskForUserMock } = vi.hoisted(() => ({
    notFoundMock: vi.fn(() => {
        throw new Error('NOT_FOUND')
    }),
    requireUserMock: vi.fn(),
    getTaskForUserMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ notFound: notFoundMock }))
vi.mock('@/lib/auth', () => ({ requireUser: requireUserMock }))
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
        expect(getTaskForUserMock).toHaveBeenCalledWith(USER.id, TASK.id)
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
})
