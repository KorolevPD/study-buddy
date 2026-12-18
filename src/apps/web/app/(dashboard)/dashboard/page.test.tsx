import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

const { requireUserMock, listAllTasksForUserMock, routerMock, groupFindManyMock } =
    vi.hoisted(() => ({
        requireUserMock: vi.fn(),
        listAllTasksForUserMock: vi.fn(),
        routerMock: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
        groupFindManyMock: vi.fn().mockResolvedValue([]),
    }))

vi.mock('@/lib/auth', () => ({ requireUser: requireUserMock }))
vi.mock('@/lib/task-queries', () => ({ listAllTasksForUser: listAllTasksForUserMock }))
vi.mock('@/lib/prisma', () => ({
    prisma: { group: { findMany: groupFindManyMock } },
}))
vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))
vi.mock('@/actions/task', () => ({
    createTaskAction: vi.fn(),
    updateTaskAction: vi.fn(),
    deleteTaskAction: vi.fn(),
    deleteTaskAttachmentAction: vi.fn(),
    estimateTaskPointsAction: vi.fn(),
    recognizeTaskImageAction: vi.fn(),
    getTasksAction: vi.fn(),
    updateTaskPeriodAction: vi.fn(),
    getPointRecipientsAction: vi.fn(),
}))
vi.mock('@/components/ai/dashboard-ai-chat', () => ({
    DashboardAIChat: () => <div data-testid="dashboard-ai-chat">ИИ-помощник</div>,
}))

import DashboardPage from './page'

const USER = {
    id: 'u1',
    email: 'anna@example.ru',
    name: 'Анна',
    role: 'STUDENT' as const,
    avatarUrl: null as string | null,
    groupId: null,
    pointsBalance: 0,
}

function makeTask(
    id: string,
    startDate: string,
    endDate: string,
    title = `Задача ${id}`
): CalendarTask {
    return { id, title, description: null, startDate, endDate }
}

async function renderPage(tasks: CalendarTask[]) {
    requireUserMock.mockResolvedValue(USER)
    listAllTasksForUserMock.mockResolvedValue(tasks)

    const ui = await DashboardPage()
    return render(ui)
}

/** Идёт ли узел `a` раньше узла `b` в документе. */
function isBefore(a: Node, b: Node): boolean {
    return Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
}

describe('Страница /dashboard', () => {
    beforeEach(() => {
        // Фиксируем «сегодня»: среда, 9 декабря 2026 (неделя 7–13 декабря).
        vi.useFakeTimers()
        vi.setSystemTime(new Date(2026, 11, 9, 12, 0, 0))
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.clearAllMocks()
    })

    it('должен показывать приветствие с именем пользователя без подзаголовка', async () => {
        // Дано: авторизованный пользователь «Анна», у которого нет задач
        // Когда: открывается /dashboard
        await renderPage([])

        // Тогда: вверху слева есть «Привет, Анна!», без старой заглушки
        expect(
            screen.getByRole('heading', { name: 'Привет, Анна!' })
        ).toBeInTheDocument()
        expect(screen.queryByText('Календарь заданий')).not.toBeInTheDocument()
    })

    it('должен идти в порядке: приветствие → статистика → ближайшие задачи → эта неделя', async () => {
        // Дано/Когда: открывается /dashboard с задачами
        await renderPage([makeTask('t1', '2026-12-10', '2026-12-10')])

        // Тогда: блоки расположены именно в таком порядке
        const greeting = screen.getByRole('heading', { name: 'Привет, Анна!' })
        const firstStat = screen.getByText('Всего задач')
        const upcoming = screen.getByRole('heading', { name: 'Ближайшие задачи' })
        const week = screen.getByRole('heading', { name: 'Эта неделя' })

        expect(isBefore(greeting, firstStat)).toBe(true)
        expect(isBefore(firstStat, upcoming)).toBe(true)
        expect(isBefore(upcoming, week)).toBe(true)
    })

    it('должен показывать 5 ближайших задач, отсортированных по сроку, без просроченных', async () => {
        // Дано: 7 задач, одна просрочена, сроки перемешаны
        const tasks = [
            makeTask('old', '2026-12-01', '2026-12-08', 'Просроченная'),
            makeTask('a', '2026-12-10', '2026-12-10', 'Дедлайн A'),
            makeTask('b', '2026-12-11', '2026-12-11', 'Дедлайн B'),
            makeTask('c', '2026-12-12', '2026-12-12', 'Дедлайн C'),
            makeTask('d', '2026-12-13', '2026-12-13', 'Дедлайн D'),
            makeTask('e', '2026-12-14', '2026-12-14', 'Дедлайн E'),
            makeTask('f', '2026-12-15', '2026-12-15', 'Дедлайн F'),
        ]

        // Когда: открывается /dashboard
        await renderPage(tasks)

        // Тогда: ровно 5 задач по возрастанию срока, ближайшая — первая
        const items = screen.getAllByRole('listitem')
        expect(items).toHaveLength(5)
        const first = items.at(0)
        const last = items.at(4)
        if (!first || !last) throw new Error('Ожидались пять задач в списке')
        expect(within(first).getByText('Дедлайн A')).toBeInTheDocument()
        expect(within(last).getByText('Дедлайн E')).toBeInTheDocument()
        expect(screen.queryByText('Дедлайн F')).not.toBeInTheDocument()
        expect(screen.queryByText('Просроченная')).not.toBeInTheDocument()
    })

    it('должен показывать пустое состояние, если подходящих задач нет', async () => {
        // Дано: у пользователя нет задач
        // Когда/Тогда: блок «Ближайшие задачи» показывает пустое состояние
        await renderPage([])
        expect(screen.getByText('Ближайших задач нет')).toBeInTheDocument()
    })

    it('должен корректно склонять счётчик задач в полосе недели', async () => {
        // Дано: 7-го — 1 задача, 8-го — 2 задачи, 9-го — 5 задач
        const tasks = [
            makeTask('d1', '2026-12-07', '2026-12-07'),
            makeTask('d2a', '2026-12-08', '2026-12-08'),
            makeTask('d2b', '2026-12-08', '2026-12-08'),
            makeTask('d3a', '2026-12-09', '2026-12-09'),
            makeTask('d3b', '2026-12-09', '2026-12-09'),
            makeTask('d3c', '2026-12-09', '2026-12-09'),
            makeTask('d3d', '2026-12-09', '2026-12-09'),
            makeTask('d3e', '2026-12-09', '2026-12-09'),
        ]

        // Когда: открывается /dashboard
        await renderPage(tasks)

        // Тогда: подписи склоняются правильно
        expect(screen.getByText('1 задача')).toBeInTheDocument()
        expect(screen.getByText('2 задачи')).toBeInTheDocument()
        expect(screen.getByText('5 задач')).toBeInTheDocument()
    })

    it('должен отдавать колонке чата ~40% ширины сетки, а левой колонке — ~60%', async () => {
        // Дано/Когда: открывается /dashboard на десктопе
        await renderPage([])

        // Тогда: сетка задаёт колонки в пропорции 3:2 (60% / 40%)
        const grid = document.querySelector<HTMLElement>('[data-dashboard-wide] div.grid')
        expect(grid).not.toBeNull()
        expect(grid).toHaveClass('lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')

        // Тогда: у колонки чата нет фиксированного минимума или максимума ширины
        expect(grid?.className).not.toContain('minmax(20rem,24rem)')
        expect(grid?.className).not.toMatch(/minmax\(\d+(?:\.\d+)?rem,\s*\d/)
    })

    it('должен выравнивать верх колонки чата с блоком карточек статистики', async () => {
        // Дано/Когда: открывается /dashboard на десктопе
        await renderPage([])

        // Тогда: приветствие идёт над сеткой, а не внутри левой колонки
        const heading = screen.getByRole('heading', { name: 'Привет, Анна!' })
        const chat = screen.getByTestId('dashboard-ai-chat')
        const grid = chat.parentElement as HTMLElement
        expect(grid).toHaveClass('grid')
        expect(grid).toHaveClass('lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')
        expect(grid.contains(heading)).toBe(false)

        // Тогда: карточки статистики — первая ячейка левой колонки той же сетки,
        // поэтому её верх и верх колонки чата начинаются на одной линии
        const statsGrid = screen.getByText('Всего задач').closest('.grid') as HTMLElement
        const leftColumn = statsGrid.parentElement as HTMLElement
        expect(leftColumn.parentElement).toBe(grid)
        expect(leftColumn.firstElementChild).toBe(statsGrid)
        expect(chat.previousElementSibling).toBe(leftColumn)
    })

    it('должен помечать контент расширенным и ставить чат ИИ после блоков дашборда', async () => {
        // Дано/Когда: открывается /dashboard с задачей
        await renderPage([makeTask('t1', '2026-12-10', '2026-12-10')])

        // Тогда: контент помечен маркером расширенной области (layout даёт всю ширину)
        expect(document.querySelector('[data-dashboard-wide]')).not.toBeNull()

        // Тогда: панель ИИ идёт после блоков «Статистика» и «Эта неделя»
        const firstStat = screen.getByText('Всего задач')
        const week = screen.getByRole('heading', { name: 'Эта неделя' })
        const chat = screen.getByTestId('dashboard-ai-chat')
        expect(isBefore(firstStat, chat)).toBe(true)
        expect(isBefore(week, chat)).toBe(true)
    })

    it('должен постоянно выделять сегодняшний день и вести на /calendar', async () => {
        // Дано/Когда: открывается /dashboard в среду 9 декабря
        await renderPage([])

        // Тогда: ячейка сегодня выделена лаймовым акцентом (bg-primary)
        const todayCell = document.querySelector('[data-today="true"]')
        expect(todayCell).toHaveAttribute('data-date', '2026-12-09')
        expect(todayCell).toHaveClass('bg-primary')

        // Тогда: ссылка ведёт на существующий календарь
        const link = screen.getByRole('link', { name: /Открыть календарь/ })
        expect(link).toHaveAttribute('href', '/calendar')
    })
})
