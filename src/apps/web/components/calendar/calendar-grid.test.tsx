import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'
import { CalendarGrid } from './calendar-grid'
import { layoutWeek } from './calendar-layout'

const SINGLE_TASK: CalendarTask = {
    id: 't1',
    title: 'Одна задача',
    description: 'Описание',
    startDate: '2026-12-04',
    endDate: '2026-12-04',
}

const LONG_TASK: CalendarTask = {
    id: 't2',
    title: 'Очень длинное название задачи, которое не помещается в ячейку',
    description: null,
    startDate: '2026-12-30',
    endDate: '2027-01-03',
}

function renderGrid(tasks: CalendarTask[] = []) {
    const onAddTask = vi.fn()
    const onOpenTask = vi.fn()
    render(
        <CalendarGrid
            year={2026}
            month={11}
            todayIso="2026-12-04"
            tasks={tasks}
            onAddTask={onAddTask}
            onOpenTask={onOpenTask}
        />
    )
    return { onAddTask, onOpenTask }
}

describe('Раскладка задач по неделям', () => {
    it('должен обрезать задачу по краям недели', () => {
        // Дано: задача с 25 декабря по 1 января, неделя 28 декабря — 3 января
        const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']
        const task: CalendarTask = {
            id: 't3',
            title: 'Через неделю',
            description: null,
            startDate: '2026-12-25',
            endDate: '2027-01-01',
        }

        // Когда: задача раскладывается по неделе
        const { segments } = layoutWeek(week, [task])

        // Тогда: она начинается с понедельника и обрезана справа
        expect(segments).toHaveLength(1)
        expect(segments[0]).toMatchObject({
            startCol: 0,
            endCol: 4,
            continuesBefore: true,
            continuesAfter: false,
        })
    })

    it('должен раскладывать пересекающиеся задачи по разным дорожкам', () => {
        // Дано: две задачи пересекаются по дням
        const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']
        const first: CalendarTask = { ...SINGLE_TASK, startDate: '2026-12-29', endDate: '2026-12-31' }
        const second: CalendarTask = { ...LONG_TASK, startDate: '2026-12-30', endDate: '2027-01-01' }

        // Когда: задачи раскладываются
        const { segments, laneCount } = layoutWeek(week, [first, second])

        // Тогда: у них разные дорожки
        expect(laneCount).toBe(2)
        expect(segments.map((segment) => segment.lane)).toEqual([0, 1])
    })
})

describe('Сетка календаря', () => {
    it('должен показывать неделю с понедельника по воскресенье', () => {
        // Дано/Когда: открыт декабрь 2026
        renderGrid()

        // Тогда: заголовки дней идут от Пн до Вс
        expect(screen.getByText('Пн')).toBeInTheDocument()
        expect(screen.getByText('Вс')).toBeInTheDocument()
    })

    it('должен выделять сегодняшний день', () => {
        // Дано/Когда: сегодня 4 декабря 2026
        const { container } = render(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-04"
                tasks={[]}
                onAddTask={vi.fn()}
                onOpenTask={vi.fn()}
            />
        )

        // Тогда: ячейка 4 декабря помечена как сегодняшняя
        const today = container.querySelector('[data-today="true"]')
        expect(today).not.toBeNull()
        expect(today).toHaveAttribute('data-day', '2026-12-04')
    })

    it('должен приглушать даты соседних месяцев', () => {
        // Дано/Когда: открыт декабрь 2026
        const { container } = render(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-04"
                tasks={[]}
                onAddTask={vi.fn()}
                onOpenTask={vi.fn()}
            />
        )

        // Тогда: 30 ноября и 1–10 января помечены как чужие
        expect(container.querySelectorAll('[data-outside-month="true"]')).toHaveLength(11)
    })

    it('должен показывать задачу одного дня отдельной плашкой', () => {
        // Дано/Когда: у пользователя есть задача на 4 декабря
        renderGrid([SINGLE_TASK])

        // Тогда: плашка одна и содержит полное название для наведения
        const chips = screen.getAllByTitle('Одна задача')
        expect(chips).toHaveLength(1)
        expect(chips[0]).toHaveClass('truncate')
    })

    it('должен показывать задачу на несколько дней непрерывной плашкой', () => {
        // Дано/Когда: задача с 30 декабря по 3 января
        renderGrid([LONG_TASK])

        // Тогда: в неделе она нарисована одним отрезком через границу месяца
        const chips = screen.getAllByTitle(LONG_TASK.title)
        expect(chips).toHaveLength(1)
        expect(chips[0]).toHaveClass('truncate')
    })

    it('должен вызывать создание задачи при нажатии «+»', () => {
        // Дано: открыт календарь
        const { onAddTask } = renderGrid()

        // Когда: пользователь нажимает «+» в ячейке 4 декабря
        fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу 2026-12-04' }))

        // Тогда: передаётся дата выбранного дня
        expect(onAddTask).toHaveBeenCalledWith('2026-12-04')
    })

    it('должен открывать карточку задачи по клику на плашку', () => {
        // Дано: есть задача
        const { onOpenTask } = renderGrid([SINGLE_TASK])

        // Когда: пользователь кликает по плашке
        fireEvent.click(screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' }))

        // Тогда: открывается карточка этой задачи
        expect(onOpenTask).toHaveBeenCalledWith(SINGLE_TASK)
    })
})
