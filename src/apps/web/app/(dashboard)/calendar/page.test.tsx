import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { getMonthGrid } from '@workspace/lib'

const { requireUserMock, listTasksForUserMock, routerMock } = vi.hoisted(() => ({
    requireUserMock: vi.fn(),
    listTasksForUserMock: vi.fn(),
    routerMock: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
}))

vi.mock('@/lib/auth', () => ({ requireUser: requireUserMock }))
vi.mock('@/lib/task-queries', () => ({
    listTasksForUser: listTasksForUserMock,
    toCalendarTask: (task: unknown) => task,
}))
vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))
vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))
vi.mock('@remixicon/react', () => ({
    RiAddLine: () => <svg aria-hidden />,
    RiAlertLine: () => <svg aria-hidden />,
    RiArrowDownLine: () => <svg aria-hidden />,
    RiArrowLeftLine: () => <svg aria-hidden />,
    RiCloseLine: () => <svg aria-hidden />,
    RiDeleteBin6Line: () => <svg aria-hidden />,
    RiEditLine: () => <svg aria-hidden />,
    RiExternalLinkLine: () => <svg aria-hidden />,
    RiSendPlane2Line: () => <svg aria-hidden />,
    RiSparkling2Line: () => <svg aria-hidden />,
}))
vi.mock('@/actions/task', () => ({
    getTasksAction: vi.fn(),
    createTaskAction: vi.fn(),
    updateTaskAction: vi.fn(),
    updateTaskPeriodAction: vi.fn(),
    deleteTaskAction: vi.fn(),
    getPointRecipientsAction: vi.fn(),
}))

import CalendarPage from './page'

const USER = {
    id: 'u1',
    email: 'anna@example.ru',
    name: 'Анна',
    role: 'STUDENT' as const,
    avatarUrl: null as string | null,
    groupId: null,
    pointsBalance: 0,
}

beforeEach(() => {
    // Фиксируем «сегодня»: среда, 9 декабря 2026.
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 9, 12, 0, 0))
    requireUserMock.mockResolvedValue(USER)
    listTasksForUserMock.mockResolvedValue([])
})

afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
})

describe('Страница /calendar: открытие на выбранном дне из URL', () => {
    it('должен открывать месяц указанного дня и выделять этот день', async () => {
        // Дано: переход из дашборда на 30 ноября 2026
        // Когда: открывается /calendar?date=2026-11-30
        const ui = await CalendarPage({
            searchParams: Promise.resolve({ date: '2026-11-30' }),
        })
        render(ui)

        // Тогда: показан ноябрь 2026 и выделен день 30 ноября
        expect(screen.getByRole('heading', { name: 'Ноябрь 2026' })).toBeInTheDocument()
        const selected = document.querySelector('[data-day="2026-11-30"]')
        expect(selected).toHaveAttribute('data-selected', 'true')

        // Тогда: задачи запрошены за сетку ноября
        const grid = getMonthGrid(2026, 10)
        expect(listTasksForUserMock).toHaveBeenCalledWith(USER, grid.startIso, grid.endIso)
    })

    it('должен открывать текущий месяц с выделенным сегодня без параметра даты', async () => {
        // Дано/Когда: открывается /calendar без date
        const ui = await CalendarPage()
        render(ui)

        // Тогда: декабрь 2026 (текущий месяц) и выделено 9 декабря
        expect(screen.getByRole('heading', { name: 'Декабрь 2026' })).toBeInTheDocument()
        const selected = document.querySelector('[data-day="2026-12-09"]')
        expect(selected).toHaveAttribute('data-selected', 'true')

        const grid = getMonthGrid(2026, 11)
        expect(listTasksForUserMock).toHaveBeenCalledWith(USER, grid.startIso, grid.endIso)
    })

    it('должен игнорировать некорректную дату и открывать сегодняшний месяц', async () => {
        // Дано: в адресе некорректное значение
        // Когда: открывается /calendar?date=не-дата
        const ui = await CalendarPage({
            searchParams: Promise.resolve({ date: 'не-дата' }),
        })
        render(ui)

        // Тогда: показан текущий месяц с выделенным сегодня
        expect(screen.getByRole('heading', { name: 'Декабрь 2026' })).toBeInTheDocument()
        expect(document.querySelector('[data-day="2026-12-09"]')).toHaveAttribute(
            'data-selected',
            'true'
        )
    })

    it('должен разворачивать календарь на всю ширину области контента', async () => {
        // Дано/Когда: открывается /calendar на десктопе
        const ui = await CalendarPage()
        render(ui)

        // Тогда: страница помечена `data-calendar-wide`, чтобы AppShell снял `max-w-5xl`
        expect(document.querySelector('[data-calendar-wide]')).not.toBeNull()
    })
})
