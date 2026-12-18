import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

const { routerMock, createTaskActionMock } = vi.hoisted(() => ({
    routerMock: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
    createTaskActionMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))

vi.mock('@/actions/task', () => ({
    createTaskAction: createTaskActionMock,
    updateTaskAction: vi.fn(),
    deleteTaskAction: vi.fn(),
    deleteTaskAttachmentAction: vi.fn(),
    estimateTaskPointsAction: vi.fn(),
    recognizeTaskImageAction: vi.fn(),
    getTasksAction: vi.fn(),
    updateTaskPeriodAction: vi.fn(),
}))

vi.mock('../calendar/task-modal', () => ({
    TaskModal: ({ task }: { task: CalendarTask }) => (
        <div data-testid="task-modal">{task.title}</div>
    ),
}))

import { WeekStrip } from './week-strip'
import type { WeekDayCount } from './dashboard-stats'

const TODAY = '2026-12-09'

const DAYS: WeekDayCount[] = [
    { iso: '2026-12-07', count: 0 },
    { iso: '2026-12-08', count: 0 },
    { iso: '2026-12-09', count: 2 },
    { iso: '2026-12-10', count: 1 },
    { iso: '2026-12-11', count: 0 },
    { iso: '2026-12-12', count: 0 },
    { iso: '2026-12-13', count: 0 },
]

function makeTask(
    id: string,
    startDate: string,
    endDate: string,
    title = `Задача ${id}`
): CalendarTask {
    return { id, title, description: null, startDate, endDate }
}

const TASKS: CalendarTask[] = [
    makeTask('t1', '2026-12-09', '2026-12-09', 'Контрольная работа'),
    makeTask('t2', '2026-12-09', '2026-12-09', 'Эссе'),
    makeTask('t3', '2026-12-10', '2026-12-10', 'Реферат'),
]

beforeEach(() => {
    createTaskActionMock.mockResolvedValue({
        ok: true,
        task: makeTask('new', '2026-12-07', '2026-12-07', 'Новая задача'),
        message: 'Задача создана',
    })
})

afterEach(() => {
    vi.clearAllMocks()
})

describe('Полоса недели: интерактивность дней', () => {
    it('должен открывать окно дня со списком задач по клику на день с задачами', () => {
        // Дано: на 9 декабря две задачи
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)

        // Когда: пользователь нажимает на ячейку 9 декабря
        fireEvent.click(
            screen.getByRole('button', { name: 'Задачи на 9 декабря 2026, 2 задачи' })
        )

        // Тогда: открылось окно дня с заголовком даты и списком задач
        expect(screen.getByRole('heading', { name: '9 декабря 2026' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Контрольная работа' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Эссе' })).toBeInTheDocument()
    })

    it('должен показывать «+Добавить задачу» по центру пустой ячейки на десктопе и «+» на мобильном', () => {
        // Дано/Когда: открыт дашборд, 7 декабря пустой
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)

        // Тогда: внутри пустой ячейки по центру отображается подпись
        const cell = screen.getByRole('button', {
            name: 'Добавить задачу на 7 декабря 2026',
        })
        const fullLabel = within(cell).getByText('+Добавить задачу')
        const mobileLabel = within(cell).getByText('+')
        const wrapper = fullLabel.parentElement as HTMLElement
        expect(wrapper).toHaveClass('items-center')
        expect(wrapper).toHaveClass('justify-center')
        expect(wrapper).toHaveClass('text-center')

        // Тогда: на мобильном остаётся только «+», на десктопе — полный текст
        expect(mobileLabel).toHaveClass('sm:hidden')
        expect(fullLabel).toHaveClass('hidden')
        expect(fullLabel).toHaveClass('sm:inline')
    })

    it('должен открывать окно дня по клику на пустую ячейку', () => {
        // Дано: 7 декабря задач нет
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)

        // Когда: пользователь нажимает на пустую ячейку
        fireEvent.click(
            screen.getByRole('button', { name: 'Добавить задачу на 7 декабря 2026' })
        )

        // Тогда: открылось окно дня с пустым списком и кнопкой добавления
        expect(screen.getByRole('heading', { name: '7 декабря 2026' })).toBeInTheDocument()
        expect(screen.getByText('На этот день задач пока нет')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Добавить задачу' })).toBeInTheDocument()
    })

    it('не должен вести в календарь при клике на ячейку дня', () => {
        // Дано/Когда: открыт дашборд
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)

        // Тогда: ячейки не являются ссылками на /calendar?date=...
        for (const day of DAYS) {
            const cell = document.querySelector(`[data-date="${day.iso}"]`) as HTMLElement
            expect(cell.tagName).toBe('BUTTON')
        }
        expect(document.querySelector('a[href^="/calendar?date="]')).toBeNull()
    })

    it('должен делать все семь дней интерактивными кнопками с hover и transition', () => {
        // Дано/Когда: открыт дашборд
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)

        // Тогда: каждая ячейка — кнопка с cursor, hover, transition 150 мс и reduced-motion
        for (const day of DAYS) {
            const cell = document.querySelector(`[data-date="${day.iso}"]`) as HTMLElement
            expect(cell).toHaveClass('cursor-pointer')
            expect(cell).toHaveClass('duration-150')
            expect(cell).toHaveClass('motion-reduce:transition-none')
            expect(cell).toHaveClass('focus-visible:ring-2')
            expect(
                cell.className.includes('hover:bg-muted/60') ||
                    cell.className.includes('hover:bg-primary/90')
            ).toBe(true)
        }
    })

    it('должен сохранять выделение «сегодня» и кликабельность, если у дня есть задачи', () => {
        // Дано/Когда: 9 декабря — сегодня и содержит задачи
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)

        // Тогда: сегодня остаётся выделенным акцентом и одновременно кнопкой
        const todayCell = document.querySelector('[data-today="true"]') as HTMLElement
        expect(todayCell).toHaveAttribute('data-date', '2026-12-09')
        expect(todayCell).toHaveClass('bg-primary')
        expect(todayCell.tagName).toBe('BUTTON')
        expect(todayCell).toHaveClass('hover:bg-primary/90')
    })

    it('должен оставлять «сегодня» интерактивным, если задач в нём нет', () => {
        // Дано: сегодняшний день без задач
        const days = DAYS.map((day) => (day.iso === TODAY ? { ...day, count: 0 } : day))
        const tasks = TASKS.filter((task) => task.startDate !== TODAY)

        // Когда: открыт дашборд
        render(<WeekStrip days={days} tasks={tasks} todayIso={TODAY} />)

        // Тогда: сегодня выделено и является кнопкой с «+Добавить задачу»
        const todayCell = document.querySelector('[data-today="true"]') as HTMLElement
        expect(todayCell).toHaveClass('bg-primary')
        expect(todayCell.tagName).toBe('BUTTON')
        expect(within(todayCell).getByText('+Добавить задачу')).toBeInTheDocument()
    })

    it('должен открывать модальное окно задачи по клику на задачу в окне дня', () => {
        // Дано: открыто окно дня 9 декабря
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)
        fireEvent.click(
            screen.getByRole('button', { name: 'Задачи на 9 декабря 2026, 2 задачи' })
        )

        // Когда: пользователь нажимает на задачу «Эссе»
        fireEvent.click(screen.getByRole('button', { name: 'Эссе' }))

        // Тогда: открывается окно задачи для выбранной задачи
        expect(screen.getByTestId('task-modal')).toHaveTextContent('Эссе')
    })

    it('должен обновлять счётчик задач в ячейке после создания задачи через окно дня', async () => {
        // Дано: 7 декабря пуст, открыто окно дня
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)
        fireEvent.click(
            screen.getByRole('button', { name: 'Добавить задачу на 7 декабря 2026' })
        )
        fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }))

        // Когда: пользователь заполняет название и сохраняет задачу
        fireEvent.change(screen.getByLabelText('Название'), {
            target: { value: 'Новая задача' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

        // Тогда: задача появляется в списке дня, а счётчик в ячейке обновляется
        await waitFor(() => {
            expect(screen.getAllByText('1 задача').length).toBeGreaterThan(0)
        })
        const cell = document.querySelector('[data-date="2026-12-07"]') as HTMLElement
        expect(within(cell).getByText('1 задача')).toBeInTheDocument()
        expect(routerMock.refresh).toHaveBeenCalled()
    })

    it('должен сохранять общую ссылку «Открыть календарь →» без параметра дня', () => {
        // Дано/Когда: открыт дашборд
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)

        // Тогда: ссылка ведёт на /calendar без параметра
        const link = screen.getByRole('link', { name: /Открыть календарь/ })
        expect(link).toHaveAttribute('href', '/calendar')
    })

    it('должен красить текстовую ссылку «Открыть календарь» контрастным цветом в светлой теме', () => {
        // Дано/Когда: открыт дашборд
        render(<WeekStrip days={DAYS} tasks={TASKS} todayIso={TODAY} />)

        // Тогда: текст ссылки без фона контрастный — тёмно-зелёный в светлой теме, лаймовый в тёмной
        const link = screen.getByRole('link', { name: /Открыть календарь/ })
        expect(link).toHaveClass('text-primary-foreground')
        expect(link).toHaveClass('dark:text-primary')
    })
})
