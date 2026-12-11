import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { getMonthGrid, type CalendarTask } from '@workspace/lib'
import { CalendarGrid } from './calendar-grid'
import {
    formatTaskCount,
    getTasksForDay,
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

/** Задача на один день с заданным id и названием. */
function dayTask(id: string, title: string, iso: string): CalendarTask {
    return { id, title, description: null, startDate: iso, endDate: iso }
}

function renderGrid(
    tasks: CalendarTask[] = [],
    handlers: {
        onMoveTask?: (task: CalendarTask, deltaDays: number) => void
        onResizeTask?: (task: CalendarTask, edge: 'start' | 'end', date: string) => void
    } = {}
) {
    const onDayClick = vi.fn()
    const onTaskClick = vi.fn()
    const onAddTask = vi.fn()
    const { container } = render(
        <CalendarGrid
            year={2026}
            month={11}
            todayIso="2026-12-04"
            tasks={tasks}
            onDayClick={onDayClick}
            onTaskClick={onTaskClick}
            onAddTask={onAddTask}
            onMoveTask={handlers.onMoveTask}
            onResizeTask={handlers.onResizeTask}
        />
    )
    return { onDayClick, onTaskClick, onAddTask, container }
}

describe('Задачи в ячейке дня', () => {
    it('должен находить задачи, пересекающиеся с выбранным днём', () => {
        // Дано: одна задача до дня, одна в сам день, одна после
        const tasks: CalendarTask[] = [
            { ...dayTask('a', 'До', '2026-12-01'), endDate: '2026-12-03' },
            dayTask('b', 'В день', '2026-12-04'),
            { ...dayTask('c', 'После', '2026-12-05'), endDate: '2026-12-07' },
        ]

        // Когда: для дня 4 декабря выбираются задачи
        const result = getTasksForDay(tasks, '2026-12-04')

        // Тогда: попадает только задача, чей период включает этот день
        expect(result.map((task) => task.id)).toEqual(['b'])
    })

    it('должен включать многодневную задачу в каждый её день', () => {
        // Дано: задача со 2 по 4 декабря
        const task: CalendarTask = {
            ...dayTask('m', 'Диапазон', '2026-12-02'),
            endDate: '2026-12-04',
        }

        // Когда/Тогда: задача находится в каждом дне периода
        expect(getTasksForDay([task], '2026-12-02')).toHaveLength(1)
        expect(getTasksForDay([task], '2026-12-03')).toHaveLength(1)
        expect(getTasksForDay([task], '2026-12-04')).toHaveLength(1)
        expect(getTasksForDay([task], '2026-12-05')).toHaveLength(0)
    })

    it('должен склонять подпись счётчика задач', () => {
        // Дано/Когда: разные количества задач
        // Тогда: слово «задача» согласовано с числом
        expect(formatTaskCount(1)).toBe('1 задача')
        expect(formatTaskCount(4)).toBe('4 задачи')
        expect(formatTaskCount(5)).toBe('5 задач')
        expect(formatTaskCount(21)).toBe('21 задача')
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
                onDayClick={vi.fn()}
                onTaskClick={vi.fn()}
                onAddTask={vi.fn()}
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
                onDayClick={vi.fn()}
                onTaskClick={vi.fn()}
                onAddTask={vi.fn()}
            />
        )

        // Тогда: дни соседних месяцев помечены как чужие
        expect(container.querySelectorAll('[data-outside-month="true"]')).toHaveLength(11)
    })

    it('должен показывать задачу одного дня компактной карточкой', () => {
        // Дано/Когда: у пользователя есть задача на 4 декабря
        renderGrid([SINGLE_TASK])

        // Тогда: карточка одна и содержит полное название для наведения
        const chips = screen.getAllByTitle('Одна задача')
        expect(chips).toHaveLength(1)
        expect(chips[0]).toHaveClass('truncate')
    })

    it('должен показывать многодневную задачу в каждом её дне', () => {
        // Дано: задача с 30 декабря по 3 января
        const { weeks } = getMonthGrid(2026, 11)
        const expectedDays = weeks
            .flat()
            .filter((iso) => iso >= LONG_TASK.startDate && iso <= LONG_TASK.endDate).length

        // Когда: календарь отрисован
        const { container } = render(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-04"
                tasks={[LONG_TASK]}
                onDayClick={vi.fn()}
                onTaskClick={vi.fn()}
                onAddTask={vi.fn()}
            />
        )

        // Тогда: карточка встречается ровно в каждом дне периода
        expect(container.querySelectorAll('[data-task-id="t2"]')).toHaveLength(expectedDays)
    })

    it('должен вызывать создание задачи при нажатии «+» без открытия дня', () => {
        // Дано: открыт календарь
        const { onAddTask, onDayClick } = renderGrid()

        // Когда: пользователь нажимает «+» в ячейке 4 декабря
        fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу 2026-12-04' }))

        // Тогда: передаётся дата выбранного дня, окно дня не открывается
        expect(onAddTask).toHaveBeenCalledWith('2026-12-04')
        expect(onDayClick).not.toHaveBeenCalled()
    })

    it('должен открывать день по клику на ячейку', () => {
        // Дано: открыт календарь
        const { onDayClick, container } = renderGrid()

        // Когда: пользователь кликает по ячейке 4 декабря
        fireEvent.click(container.querySelector('[data-day="2026-12-04"]') as HTMLElement)

        // Тогда: открывается окно выбранного дня
        expect(onDayClick).toHaveBeenCalledWith('2026-12-04')
    })

    it('должен открывать задачу по клику на карточку без открытия всего дня', () => {
        // Дано: есть задача на 4 декабря
        const { onTaskClick, onDayClick } = renderGrid([SINGLE_TASK])

        // Когда: пользователь кликает по карточке задачи
        fireEvent.click(screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' }))

        // Тогда: открывается именно эта задача, а не весь день
        expect(onTaskClick).toHaveBeenCalledWith(SINGLE_TASK, '2026-12-04')
        expect(onDayClick).not.toHaveBeenCalled()
    })

    it('должен окрашивать задачу по приоритету от текущей даты', () => {
        // Дано: задача на сегодня (4 декабря) и просроченная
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
                onDayClick={vi.fn()}
                onTaskClick={vi.fn()}
                onAddTask={vi.fn()}
            />
        )

        // Тогда: сегодняшняя и прошедшая задачи красные (10)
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

describe('Компактный вид ячейки дня', () => {
    it('должен показывать три задачи, если их не больше трёх', () => {
        // Дано: три задачи на один день
        const tasks = [
            dayTask('a', 'Первая', '2026-12-04'),
            dayTask('b', 'Вторая', '2026-12-04'),
            dayTask('c', 'Третья', '2026-12-04'),
        ]

        // Когда: календарь отрисован
        const { container } = render(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-04"
                tasks={tasks}
                onDayClick={vi.fn()}
                onTaskClick={vi.fn()}
                onAddTask={vi.fn()}
            />
        )

        // Тогда: видны все три карточки и нет счётчика
        expect(container.querySelectorAll('[data-task-day="2026-12-04"]')).toHaveLength(3)
        expect(screen.queryByText('4 задачи')).not.toBeInTheDocument()
    })

    it('должен показывать счётчик вместо списка, если задач четыре и больше', () => {
        // Дано: четыре задачи на один день
        const tasks = [
            dayTask('a', 'Первая', '2026-12-04'),
            dayTask('b', 'Вторая', '2026-12-04'),
            dayTask('c', 'Третья', '2026-12-04'),
            dayTask('d', 'Четвёртая', '2026-12-04'),
        ]

        // Когда: календарь отрисован
        const { container } = render(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-04"
                tasks={tasks}
                onDayClick={vi.fn()}
                onTaskClick={vi.fn()}
                onAddTask={vi.fn()}
            />
        )

        // Тогда: карточек задач нет, зато есть компактный счётчик
        expect(container.querySelectorAll('[data-task-day="2026-12-04"]')).toHaveLength(0)
        expect(screen.getByText('4 задачи')).toBeInTheDocument()
    })

    it('должен открывать день по клику на счётчик задач', () => {
        // Дано: пять задач на один день
        const tasks = Array.from({ length: 5 }, (_, index) =>
            dayTask(`t${index}`, `Задача ${index}`, '2026-12-04')
        )
        const { onDayClick } = renderGrid(tasks)

        // Когда: пользователь кликает по счётчику
        fireEvent.click(screen.getByText('5 задач'))

        // Тогда: открывается окно этого дня
        expect(onDayClick).toHaveBeenCalledWith('2026-12-04')
    })

    it('должен показывать на мобильном точки-индикаторы вместо текста задач', () => {
        // Дано: две задачи на один день
        const tasks = [
            dayTask('a', 'Первая', '2026-12-04'),
            dayTask('b', 'Вторая', '2026-12-04'),
        ]
        const { container } = render(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-04"
                tasks={tasks}
                onDayClick={vi.fn()}
                onTaskClick={vi.fn()}
                onAddTask={vi.fn()}
            />
        )

        // Тогда: в мобильном блоке ячейки ровно две точки
        const day = container.querySelector('[data-day="2026-12-04"]')
        const indicators = day?.querySelectorAll('[data-mobile-indicators] [data-indicator]')
        expect(indicators).toHaveLength(2)
    })

    it('должен показывать бейдж 4+ на мобильном при четырёх и более задачах', () => {
        // Дано: четыре задачи на один день
        const tasks = Array.from({ length: 4 }, (_, index) =>
            dayTask(`t${index}`, `Задача ${index}`, '2026-12-04')
        )
        const { container } = render(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-04"
                tasks={tasks}
                onDayClick={vi.fn()}
                onTaskClick={vi.fn()}
                onAddTask={vi.fn()}
            />
        )

        // Тогда: в мобильном блоке бейдж 4+ вместо точек
        const day = container.querySelector('[data-day="2026-12-04"]')
        const indicators = day?.querySelectorAll('[data-mobile-indicators] [data-indicator]')
        expect(indicators).toHaveLength(0)
        expect(day).toHaveTextContent('4+')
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

    it('должен вызывать растягивание левого края на новую дату', () => {
        // Дано: задача на 4 декабря, ширина колонки 100px
        const onResizeTask = vi.fn()
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue({ width: 700, left: 0 } as DOMRect)
        renderGrid([SINGLE_TASK], { onResizeTask })

        const handle = screen.getByRole('button', {
            name: 'Изменить дату начала задачи «Одна задача»',
        })

        // Когда: пользователь растягивает левый край на среду (колонка 2)
        fireEvent.pointerDown(handle, { button: 0, clientX: 450 })
        fireEvent.pointerUp(handle, { clientX: 250 })

        // Тогда: новое начало — 2 декабря
        expect(onResizeTask).toHaveBeenCalledWith(SINGLE_TASK, 'start', '2026-12-02')
        rectSpy.mockRestore()
    })

    it('не должен открывать карточку, если перетаскивание не изменило дату', () => {
        // Дано: задача на календаре
        const { onTaskClick } = renderGrid([SINGLE_TASK])

        const chip = screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' })

        // Когда: пользователь «тянет» задачу, но отпускает в той же колонке
        fireEvent.pointerDown(chip, { button: 0, clientX: 100 })
        fireEvent.pointerUp(chip, { clientX: 105 })
        fireEvent.click(chip)

        // Тогда: карточка не открывается
        expect(onTaskClick).not.toHaveBeenCalled()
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
        fireEvent.pointerDown(chip, { button: 0, clientX: 100, clientY: 50 })
        fireEvent.pointerUp(chip, { clientX: 100, clientY: 150 })

        // Тогда: задача переносится на 7 дней вперёд
        expect(onMoveTask).toHaveBeenCalledWith(SINGLE_TASK, 7)
        rectSpy.mockRestore()
    })

    it('должен показывать предпросмотр диапазона на соседней неделе при растягивании', () => {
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

        const handle = screen.getByRole('button', {
            name: 'Изменить дату окончания задачи «Одна задача»',
        })

        // Когда: пользователь тянет правый край на следующую неделю (9 декабря)
        fireEvent.pointerDown(handle, { button: 0, clientX: 450, clientY: 50 })
        fireEvent.pointerMove(handle, { clientX: 250, clientY: 150 })

        // Тогда: предпросмотр задачи растянут сразу на несколько дней
        expect(document.querySelectorAll('[data-task-id="t1"]').length).toBeGreaterThan(1)

        fireEvent.pointerUp(handle, { clientX: 250, clientY: 150 })
        rectSpy.mockRestore()
    })
})
