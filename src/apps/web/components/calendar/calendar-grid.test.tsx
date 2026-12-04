import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'
import { CalendarGrid } from './calendar-grid'
import {
    layoutWeek,
    moveTaskDates,
    resizeTaskEndDate,
    resizeTaskStartDate,
} from './calendar-layout'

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

function renderGrid(
    tasks: CalendarTask[] = [],
    handlers: {
        onMoveTask?: (task: CalendarTask, deltaDays: number) => void
        onResizeTask?: (task: CalendarTask, edge: 'start' | 'end', date: string) => void
    } = {}
) {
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
            onMoveTask={handlers.onMoveTask}
            onResizeTask={handlers.onResizeTask}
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

    it('должен окрашивать задачу по приоритету от текущей даты', () => {
        // Дано: однодневная задача на сегодня (4 декабря)
        const overdue: CalendarTask = {
            ...SINGLE_TASK,
            id: 'overdue',
            startDate: '2026-11-30',
            endDate: '2026-12-01',
        }
        const { container } = render(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-04"
                tasks={[SINGLE_TASK, overdue]}
                onAddTask={vi.fn()}
                onOpenTask={vi.fn()}
            />
        )

        // Тогда: сегодняшняя задача красная (10), прошедшая тоже красная (10)
        expect(container.querySelector('[data-task-id="t1"]')).toHaveAttribute(
            'data-color',
            'red'
        )
        expect(container.querySelector('[data-task-id="overdue"]')).toHaveAttribute(
            'data-color',
            'red'
        )
    })
})

describe('Перетаскивание и растягивание задач', () => {
    it('должен сдвигать обе даты задачи на одинаковое число дней', () => {
        // Дано: задача со среды 2 декабря по пятницу 4 декабря
        // Когда: её перетаскивают на 2 дня вперёд
        const result = moveTaskDates('2026-12-02', '2026-12-04', 2)

        // Тогда: обе даты сдвинуты, длительность сохранена
        expect(result).toEqual({ startDate: '2026-12-04', endDate: '2026-12-06' })
    })

    it('должен менять только дату начала при растягивании левого края', () => {
        // Дано: задача со среды по пятницу
        // Когда: левый край тянут на понедельник
        const result = resizeTaskStartDate('2026-12-02', '2026-12-04', '2026-11-30')

        // Тогда: дата окончания не меняется
        expect(result).toEqual({ startDate: '2026-11-30', endDate: '2026-12-04' })
    })

    it('должен менять только дату окончания при растягивании правого края', () => {
        // Дано: задача со среды по пятницу
        // Когда: правый край тянут на следующую среду
        const result = resizeTaskEndDate('2026-12-02', '2026-12-04', '2026-12-09')

        // Тогда: дата начала не меняется
        expect(result).toEqual({ startDate: '2026-12-02', endDate: '2026-12-09' })
    })

    it('должен ограничивать левый край датой окончания', () => {
        // Дано: задача со среду по пятницу
        // Когда: левый край тянут правее даты окончания
        const result = resizeTaskStartDate('2026-12-02', '2026-12-04', '2026-12-10')

        // Тогда: начало не позже конца
        expect(result).toEqual({ startDate: '2026-12-04', endDate: '2026-12-04' })
    })

    it('должен ограничивать правый край датой начала', () => {
        // Дано: задача начинается в пятницу
        // Когда: правый край тянут левее даты начала
        const result = resizeTaskEndDate('2026-12-04', '2026-12-06', '2026-12-01')

        // Тогда: конец не раньше начала
        expect(result).toEqual({ startDate: '2026-12-04', endDate: '2026-12-04' })
    })

    it('должен вызывать сдвиг задачи при перетаскивании за тело', () => {
        // Дано: задача на сегодня и ширина колонки 100px
        const onMoveTask = vi.fn()
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue({ width: 700, left: 0 } as DOMRect)
        renderGrid([SINGLE_TASK], { onMoveTask })

        const chip = screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' })

        // Когда: пользователь тянет задачу на 2 колонки вправо
        fireEvent.pointerDown(chip, { button: 0, clientX: 100 })
        fireEvent.pointerUp(chip, { clientX: 300 })

        // Тогда: задача сдвигается на 2 дня
        expect(onMoveTask).toHaveBeenCalledWith(SINGLE_TASK, 2)
        rectSpy.mockRestore()
    })

    it('должен вызывать растягивание правого края на новую дату', () => {
        // Дано: задача на 4 декабря (пятница), ширина колонки 100px
        const onResizeTask = vi.fn()
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue({ width: 700, left: 0 } as DOMRect)
        renderGrid([SINGLE_TASK], { onResizeTask })

        const handle = screen.getByRole('button', {
            name: 'Изменить дату окончания задачи «Одна задача»',
        })

        // Когда: пользователь растягивает правый край на субботу (колонка 5)
        fireEvent.pointerDown(handle, { button: 0, clientX: 450 })
        fireEvent.pointerUp(handle, { clientX: 550 })

        // Тогда: новый край — 5 декабря
        expect(onResizeTask).toHaveBeenCalledWith(SINGLE_TASK, 'end', '2026-12-05')
        rectSpy.mockRestore()
    })

    it('не должен открывать карточку, если перетаскивание не изменило дату', () => {
        // Дано: задача на календаре
        const { onOpenTask } = renderGrid([SINGLE_TASK])

        const chip = screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' })

        // Когда: пользователь «тянет» задачу, но отпускает в той же колонке
        // (курсор сдвинулся, дата не изменилась), затем происходит клик
        fireEvent.pointerDown(chip, { button: 0, clientX: 100 })
        fireEvent.pointerUp(chip, { clientX: 105 })
        fireEvent.click(chip)

        // Тогда: карточка не открывается
        expect(onOpenTask).not.toHaveBeenCalled()
    })

    it('должен переносить задачу на другую неделю', () => {
        // Дано: задача в первой неделе сетки, строки по 100px
        const onMoveTask = vi.fn()
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockImplementation(function (this: HTMLElement) {
                const base = {
                    width: 700,
                    height: 100,
                    left: 0,
                    right: 700,
                    x: 0,
                } as DOMRect
                if (this.hasAttribute('data-week-row')) {
                    const rows = Array.from(document.querySelectorAll('[data-week-row]'))
                    const index = rows.indexOf(this)
                    const top = index * 100
                    return { ...base, top, bottom: top + 100, y: top }
                }
                return { ...base, top: 0, bottom: 20, y: 0, height: 20 }
            })
        renderGrid([SINGLE_TASK], { onMoveTask })

        const chip = screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' })

        // Когда: пользователь перетаскивает задачу с первой строки на вторую
        // (та же колонка) — это сдвиг ровно на неделю, 7 дней
        fireEvent.pointerDown(chip, { button: 0, clientX: 100, clientY: 50 })
        fireEvent.pointerUp(chip, { clientX: 100, clientY: 150 })

        // Тогда: задача переносится на 7 дней вперёд
        expect(onMoveTask).toHaveBeenCalledWith(SINGLE_TASK, 7)
        rectSpy.mockRestore()
    })

    it('должен визуально смещать карточку за курсором во время перетаскивания', () => {
        // Дано: задача на календаре, ширина колонки 100px
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue({ width: 700, left: 0 } as DOMRect)
        renderGrid([SINGLE_TASK], { onMoveTask: vi.fn() })

        const chip = screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' })

        // Когда: пользователь тянет карточку
        fireEvent.pointerDown(chip, { button: 0, clientX: 100, clientY: 100 })
        fireEvent.pointerMove(chip, { clientX: 150, clientY: 130 })

        // Тогда: карточка сдвинута трансформацией вслед за курсором
        const chipEl = document.querySelector('[data-task-id="t1"]') as HTMLElement
        expect(chipEl.style.transform).toContain('translate(50px, 30px)')

        fireEvent.pointerUp(chip, { clientX: 150, clientY: 130 })
        rectSpy.mockRestore()
    })

    it('должен менять диапазон по дням во время растягивания края', () => {
        // Дано: однодневная задача на 4 декабря, ширина колонки 100px
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue({ width: 700, left: 0 } as DOMRect)
        renderGrid([SINGLE_TASK], { onResizeTask: vi.fn() })

        const handle = screen.getByRole('button', {
            name: 'Изменить дату окончания задачи «Одна задача»',
        })

        // Когда: пользователь тянет правый край на субботу, не отпуская
        fireEvent.pointerDown(handle, { button: 0, clientX: 450 })
        fireEvent.pointerMove(handle, { clientX: 550 })

        // Тогда: предварительный диапазон уже растянут на 2 дня
        const chipEl = document.querySelector('[data-task-id="t1"]') as HTMLElement
        expect(chipEl.style.width).toContain('28.57')

        // Когда: отпускает — диапазон фиксируется
        fireEvent.pointerUp(handle, { clientX: 550 })
        rectSpy.mockRestore()
    })

    it('должен показывать предпросмотр диапазона на соседних неделях', () => {
        // Дано: задача на 4 декабря в первой неделе, строки по 100px
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockImplementation(function (this: HTMLElement) {
                const base = {
                    width: 700,
                    height: 100,
                    left: 0,
                    right: 700,
                    x: 0,
                } as DOMRect
                if (this.hasAttribute('data-week-row')) {
                    const rows = Array.from(document.querySelectorAll('[data-week-row]'))
                    const index = rows.indexOf(this)
                    const top = index * 100
                    return { ...base, top, bottom: top + 100, y: top }
                }
                return { ...base, top: 0, bottom: 20, y: 0, height: 20 }
            })
        renderGrid([SINGLE_TASK], { onResizeTask: vi.fn() })

        // Дано: сейчас задача занимает одну неделю — один отрезок
        expect(document.querySelectorAll('[data-task-id="t1"]')).toHaveLength(1)

        const handle = screen.getByRole('button', {
            name: 'Изменить дату окончания задачи «Одна задача»',
        })

        // Когда: пользователь тянет правый край на следующую неделю (9 декабря)
        fireEvent.pointerDown(handle, { button: 0, clientX: 450, clientY: 50 })
        fireEvent.pointerMove(handle, { clientX: 250, clientY: 150 })

        // Тогда: предпросмотр отрисован сразу в двух неделях
        expect(document.querySelectorAll('[data-task-id="t1"]')).toHaveLength(2)

        rectSpy.mockRestore()
    })
})
