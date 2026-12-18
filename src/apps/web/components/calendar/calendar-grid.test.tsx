import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'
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

/** Задача со среды 2 по воскресенье 6 декабря — в пределах одной недели. */
const RANGE_TASK: CalendarTask = {
    id: 'r1',
    title: 'Диапазон',
    description: null,
    startDate: '2026-12-02',
    endDate: '2026-12-06',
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

/**
 * Три пересекающиеся задачи с приоритетами 10 (красная), 5 (жёлтая) и 2 (зелёная).
 * Сегодня — 4 декабря 2026, все три задачи включают этот день.
 */
const PRIORITY_TASKS: CalendarTask[] = [
    {
        id: 'red',
        title: 'Красная',
        description: null,
        startDate: '2026-12-02',
        endDate: '2026-12-04',
    },
    {
        id: 'yellow',
        title: 'Жёлтая',
        description: null,
        startDate: '2026-12-03',
        endDate: '2026-12-06',
    },
    {
        id: 'green',
        title: 'Зелёная',
        description: null,
        startDate: '2026-11-30',
        endDate: '2026-12-31',
    },
]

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
    const { container, rerender } = render(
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
    function rerenderGrid(nextTasks: CalendarTask[]) {
        rerender(
            <CalendarGrid
                year={2026}
                month={11}
                todayIso="2026-12-04"
                tasks={nextTasks}
                onDayClick={onDayClick}
                onTaskClick={onTaskClick}
                onAddTask={onAddTask}
                onMoveTask={handlers.onMoveTask}
                onResizeTask={handlers.onResizeTask}
            />
        )
    }
    return { onDayClick, onTaskClick, onAddTask, container, rerender: rerenderGrid }
}

/** Прямоугольник сетки: 7 колонок по 100px и строки по 100px. */
function mockGridRects() {
    return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement
    ) {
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
}

describe('Задачи и утилиты календаря', () => {
    it('должен находить задачи, пересекающиеся с выбранным днём', () => {
        // Дано: одна задача до дня, одна в сам день, одна после
        const tasks: CalendarTask[] = [
            { ...dayTask('a', 'До', '2026-12-01'), endDate: '2026-12-03' },
            dayTask('b', 'В день', '2026-12-04'),
            { ...dayTask('c', 'После', '2026-12-05'), endDate: '2026-12-07' },
        ]

        // Когда: для дня 4 декабря выбираются задачи
        const result = getTasksForDay(tasks, '2026-12-04', '2026-12-04')

        // Тогда: попадает только задача, чей период включает этот день
        expect(result.map((task) => task.id)).toEqual(['b'])
    })

    it('должен включать многодневную задачу в каждый её день (для списка дня)', () => {
        // Дано: задача со 2 по 4 декабря
        const task: CalendarTask = {
            ...dayTask('m', 'Диапазон', '2026-12-02'),
            endDate: '2026-12-04',
        }

        // Когда/Тогда: задача находится в каждом дне периода
        expect(getTasksForDay([task], '2026-12-02', '2026-12-04')).toHaveLength(1)
        expect(getTasksForDay([task], '2026-12-03', '2026-12-04')).toHaveLength(1)
        expect(getTasksForDay([task], '2026-12-04', '2026-12-04')).toHaveLength(1)
        expect(getTasksForDay([task], '2026-12-05', '2026-12-04')).toHaveLength(0)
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

    it('должен затемнять дни других месяцев, чтобы они отличались от дней текущего', () => {
        // Дано/Когда: открыт декабрь 2026 в светлой теме
        const { container } = renderGrid()

        // Тогда: ячейки других месяцев темнее (`bg-muted/60`), в тёмной теме — прежняя приглушённость
        const outside = container.querySelector('[data-outside-month="true"]') as HTMLElement
        expect(outside).toHaveClass('bg-muted/60')
        expect(outside).toHaveClass('dark:bg-muted/30')
    })

    it('должен окружать блок календаря лаймовым свечением и тонкой обводкой', () => {
        // Дано/Когда: открыт календарь
        const { container } = renderGrid()

        // Тогда: позади блока — мягкое лаймовое свечение и тонкая лаймовая обводка (как у каталога)
        expect(screen.getByTestId('window-glow')).toBeInTheDocument()
        const card = container.querySelector('[data-calendar-grid]') as HTMLElement
        expect(card).toHaveClass('border-primary/30')
        expect(card).toHaveClass('ring-primary/10')
    })

    it('должен красить текст зелёной задачи контрастным цветом в светлой теме', () => {
        // Дано: есть задача низкого приоритета (зелёная)
        const { container } = renderGrid(PRIORITY_TASKS)

        // Когда: читается отрезок зелёной задачи
        const greenSegment = container.querySelector('[data-color="green"]') as HTMLElement

        // Тогда: текст контрастный — тёмно-зелёный в светлой теме, лаймовый в тёмной
        expect(greenSegment).toHaveClass('text-primary-foreground')
        expect(greenSegment).toHaveClass('dark:text-primary')
    })

    it('должен показывать задачу одного дня компактной карточкой', () => {
        // Дано/Когда: у пользователя есть задача на 4 декабря
        renderGrid([SINGLE_TASK])

        // Тогда: карточка одна и содержит полное название для наведения
        const chips = screen.getAllByTitle('Одна задача')
        expect(chips).toHaveLength(1)
        expect(chips[0]).toHaveClass('truncate')
    })

    it('должен показывать многодневную задачу одной непрерывной карточкой', () => {
        // Дано: задача со 2 по 6 декабря
        const { container } = renderGrid([RANGE_TASK])

        // Когда: открыт декабрь
        const cards = container.querySelectorAll('[data-task-id="r1"]')

        // Тогда: карточка одна, на весь диапазон, название показано один раз
        expect(cards).toHaveLength(1)
        expect(cards[0]).toHaveAttribute('data-segment-start', '2')
        expect(cards[0]).toHaveAttribute('data-segment-end', '6')
        expect(screen.getAllByTitle('Диапазон')).toHaveLength(1)
    })

    it('должен показывать задачу через границу месяца единым отрезком без потери данных', () => {
        // Дано: задача с 30 декабря по 3 января
        const { container } = renderGrid([LONG_TASK])

        // Когда: открыт декабрь
        const cards = container.querySelectorAll('[data-task-id="t2"]')

        // Тогда: задача отрисована одним отрезком до края недели (3 января)
        expect(cards).toHaveLength(1)
        expect(cards[0]).toHaveAttribute('data-segment-end', '6')
    })

    it('должен рисовать по одному отрезку на каждую неделю, которую занимает задача', () => {
        // Дано: задача с 28 декабря по 10 января (две недели)
        const crossWeek: CalendarTask = {
            id: 'cw',
            title: 'Через недели',
            description: null,
            startDate: '2026-12-28',
            endDate: '2027-01-10',
        }
        const { container } = renderGrid([crossWeek])

        // Когда: открыт декабрь
        const cards = container.querySelectorAll('[data-task-id="cw"]')

        // Тогда: два непрерывных отрезка, каждый на всю свою неделю
        expect(cards).toHaveLength(2)
        expect(cards[0]).toHaveAttribute('data-segment-start', '0')
        expect(cards[0]).toHaveAttribute('data-segment-end', '6')
        expect(cards[1]).toHaveAttribute('data-segment-start', '0')
        expect(cards[1]).toHaveAttribute('data-segment-end', '6')
    })

    it('должен раскладывать пересекающиеся задачи по разным дорожкам', () => {
        // Дано: две задачи пересекаются 4 декабря
        const first: CalendarTask = {
            id: 'a',
            title: 'Первая',
            description: null,
            startDate: '2026-12-02',
            endDate: '2026-12-04',
        }
        const second: CalendarTask = {
            id: 'b',
            title: 'Вторая',
            description: null,
            startDate: '2026-12-04',
            endDate: '2026-12-06',
        }
        const { container } = renderGrid([first, second])

        // Когда: обе задачи видны в одной неделе
        const lanes = Array.from(container.querySelectorAll('[data-task-id]')).map((card) =>
            card.getAttribute('data-lane')
        )

        // Тогда: карточки не перекрываются — у них разные дорожки
        expect(new Set(lanes)).toEqual(new Set(['0', '1']))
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
        expect(container.querySelector('[data-task-id="t1"]')).toHaveAttribute('data-color', 'red')
        expect(container.querySelector('[data-task-id="overdue"]')).toHaveAttribute(
            'data-color',
            'red'
        )
    })

    it('должен располагать дорожки задач сверху вниз по приоритету', () => {
        // Дано: три пересекающиеся задачи с приоритетами 10, 5 и 2
        const { container } = renderGrid(PRIORITY_TASKS)

        // Когда: считываются отрезки первой недели декабрьской сетки
        const firstWeek = container.querySelectorAll('[data-week-row]')[0]
        const cards = Array.from(firstWeek?.querySelectorAll('[data-task-id]') ?? [])

        // Тогда: на верхней дорожке самая приоритетная задача, ниже — по убыванию
        expect(cards.map((card) => card.getAttribute('data-task-id'))).toEqual([
            'red',
            'yellow',
            'green',
        ])
        expect(cards.map((card) => card.getAttribute('data-lane'))).toEqual(['0', '1', '2'])
    })

    it('не должен накладывать пересекающиеся отрезки друг на друга', () => {
        // Дано: три задачи, попарно перекрывающиеся по дням
        const { container } = renderGrid(PRIORITY_TASKS)

        // Когда: сравниваются дорожки всех отрезков первой недели
        const firstWeek = container.querySelectorAll('[data-week-row]')[0]
        const lanes = Array.from(firstWeek?.querySelectorAll('[data-task-id]') ?? []).map((card) =>
            card.getAttribute('data-lane')
        )

        // Тогда: у каждого отрезка своя дорожка — перекрытий нет
        expect(new Set(lanes).size).toBe(lanes.length)
    })
})

describe('Мобильный вид ячейки дня', () => {
    it('должен показывать точки-индикаторы вместо текста задач', () => {
        // Дано: две задачи на один день
        const tasks = [dayTask('a', 'Первая', '2026-12-04'), dayTask('b', 'Вторая', '2026-12-04')]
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

    it('должен показывать точки-индикаторы в порядке приоритета', () => {
        // Дано: три задачи одного дня с приоритетами 10, 5 и 2
        const { container } = renderGrid(PRIORITY_TASKS)

        // Когда: считываются точки-индикаторы ячейки 4 декабря
        const day = container.querySelector('[data-day="2026-12-04"]')
        const dots = Array.from(day?.querySelectorAll('[data-mobile-indicators] [data-indicator]') ?? [])

        // Тогда: сначала красная точка, затем жёлтая, затем зелёная
        expect(dots).toHaveLength(3)
        expect(dots[0]?.className).toContain('bg-destructive')
        expect(dots[1]?.className).toContain('bg-chart-1')
        expect(dots[2]?.className).toContain('bg-primary')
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

describe('Десктопный масштаб календаря', () => {
    /** Значение CSS-переменной `--week-row-height` строки недели. */
    function rowHeightVar(row: HTMLElement): string {
        return row.style.getPropertyValue('--week-row-height').replace(/\s+/g, ' ')
    }

    /** Минимальная высота строки (px) из значения вида `max(Npx, …)`. */
    function minRowHeight(row: HTMLElement): number {
        const match = /^max\((\d+)px/.exec(rowHeightVar(row))
        return match ? Number(match[1]) : Number.NaN
    }

    it('должен делать строку недели не ниже 128px', () => {
        // Дано/Когда: открыт декабрь 2026 без задач
        const { container } = renderGrid()

        // Тогда: высота каждой недели — не менее 128px (было 96px)
        const rows = Array.from(container.querySelectorAll<HTMLElement>('[data-week-row]'))
        expect(rows.length).toBeGreaterThan(0)
        for (const row of rows) {
            expect(minRowHeight(row)).toBeGreaterThanOrEqual(128)
        }
    })

    it('должен растягивать сетку месяца не менее чем на 70% высоты видимой области', () => {
        // Дано/Когда: открыт декабрь 2026 (шесть строк недель, как и всегда в сетке)
        const { container } = renderGrid([SINGLE_TASK])

        // Тогда: строка недели стремится к 75% высоты видимой области (svh),
        //        поделённым на число недель за вычетом заголовка дней недели
        const row = container.querySelector<HTMLElement>('[data-week-row]') as HTMLElement
        expect(rowHeightVar(row)).toBe('max(128px, calc((75svh - 36px) / 6))')
    })

    it('должен растягивать строку недели под шесть пересекающихся дорожек', () => {
        // Дано: шесть задач на один и тот же день одной недели
        const tasks = Array.from({ length: 6 }, (_, index) =>
            dayTask(`stack-${index}`, `Задача ${index}`, '2026-12-04')
        )
        const { container } = renderGrid(tasks)

        // Когда: читается высота первой недели
        const row = container.querySelector<HTMLElement>('[data-week-row]') as HTMLElement

        // Тогда: строка выросла под все шесть дорожек и остаётся выше минимума
        expect(minRowHeight(row)).toBeGreaterThanOrEqual(6 * 36)
        expect(minRowHeight(row)).toBeGreaterThan(128)

        // Тогда: у каждой задачи своя дорожка
        const segments = Array.from(row.querySelectorAll<HTMLElement>('[data-task-id]'))
        expect(segments).toHaveLength(6)
        expect(new Set(segments.map((segment) => segment.getAttribute('data-lane'))).size).toBe(6)

        // Тогда: дорожки идут с шагом не меньше 36px, отрезки высотой 28px не перекрываются
        const tops = segments
            .map((segment) => Number.parseInt(segment.style.top, 10))
            .sort((left, right) => left - right)
        for (let index = 1; index < tops.length; index += 1) {
            const previous = tops[index - 1] ?? 0
            const current = tops[index] ?? 0
            expect(current - previous).toBeGreaterThanOrEqual(36)
        }
    })

    it('должен делать отрезок задачи высотой 28px со шрифтом названия 14px', () => {
        // Дано/Когда: на календаре есть задача на 4 декабря
        const { container } = renderGrid([SINGLE_TASK])

        // Тогда: отрезок выше прежнего (h-7 = 28px), название крупнее (text-sm = 14px)
        const segment = container.querySelector('[data-task-id="t1"]') as HTMLElement
        expect(segment).toHaveClass('h-7')
        expect(segment).toHaveClass('text-sm')
    })

    it('должен делать зоны растягивания краёв шириной 25px с индикатором 8px', () => {
        // Дано/Когда: отрисован отрезок задачи
        renderGrid([SINGLE_TASK])

        // Тогда: левый и правый край имеют зону захвата 25px
        const start = screen.getByRole('button', {
            name: 'Изменить дату начала задачи «Одна задача»',
        })
        const end = screen.getByRole('button', {
            name: 'Изменить дату окончания задачи «Одна задача»',
        })
        expect(start).toHaveClass('w-[25px]')
        expect(end).toHaveClass('w-[25px]')

        // Тогда: визуальный индикатор края остаётся узким (8px)
        expect(start.querySelector('[data-resize-indicator]')).toHaveClass('w-2')
        expect(end.querySelector('[data-resize-indicator]')).toHaveClass('w-2')
    })

    it('должен увеличивать шрифт чисел дней и заголовков дней недели до 14px', () => {
        // Дано/Когда: открыт декабрь 2026
        const { container } = renderGrid()

        // Тогда: заголовок дня недели крупнее на десктопе (md:text-sm = 14px)
        expect(screen.getByText('Пн')).toHaveClass('md:text-sm')

        // Тогда: число дня тоже крупнее, а кружок дня — больше
        const day = container.querySelector('[data-day="2026-12-04"]') as HTMLElement
        const dayNumber = day.firstElementChild?.firstElementChild as HTMLElement
        expect(dayNumber).toHaveClass('md:text-sm')
        expect(dayNumber).toHaveClass('md:size-7')
    })

    it('должен оставлять на отрезке только название задачи и бейдж «Г»', () => {
        // Дано: групповое задание на 4 декабря
        const groupTask: CalendarTask = { ...SINGLE_TASK, id: 'g1', groupId: 'grp' }
        const { container } = renderGrid([groupTask])

        // Когда: читается текстовое содержимое отрезка
        const segment = container.querySelector('[data-task-id="g1"]') as HTMLElement

        // Тогда: новых данных нет — только название и бейдж «Г»
        expect(segment.textContent?.replace(/\s+/g, '')).toBe('ГОдназадача')
    })

    it('должен сохранять компактную мобильную ячейку с точками-индикаторами', () => {
        // Дано: задача на 4 декабря
        const { container } = renderGrid([SINGLE_TASK])

        // Тогда: мобильная ячейка осталась прежней высоты (min-h-16) со шрифтом 12px
        const day = container.querySelector('[data-day="2026-12-04"]') as HTMLElement
        expect(day).toHaveClass('min-h-16')
        const dayNumber = day.firstElementChild?.firstElementChild as HTMLElement
        expect(dayNumber).toHaveClass('text-xs')

        // Тогда: мобильные точки-индикаторы на месте
        expect(day.querySelector('[data-mobile-indicators]')).not.toBeNull()
    })
})

describe('Перетаскивание и растягивание задач', () => {
    it('должен сдвигать обе даты задачи на одинаковое число дней', () => {
        // Дано: задача со среды 2 декабря по воскресенье 6 декабря
        // Когда: её перетаскивают на 2 дня вперёд
        const result = moveTaskDates('2026-12-02', '2026-12-06', 2)

        // Тогда: обе даты сдвинуты, длительность сохранена
        expect(result).toEqual({ startDate: '2026-12-04', endDate: '2026-12-08' })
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

        const chip = screen.getByRole('button', {
            name: 'Открыть задачу «Одна задача»',
        })

        // Когда: пользователь тянет задачу на 2 колонки вправо
        fireEvent.pointerDown(chip, { button: 0, clientX: 100 })
        fireEvent.pointerUp(chip, { clientX: 300 })

        // Тогда: задача сдвигается на 2 дня
        expect(onMoveTask).toHaveBeenCalledWith(SINGLE_TASK, 2)
        rectSpy.mockRestore()
    })

    it('должен перетаскивать многодневную задачу целиком', () => {
        // Дано: задача со 2 по 6 декабря и ширина колонки 100px
        const onMoveTask = vi.fn()
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue({ width: 700, left: 0 } as DOMRect)
        renderGrid([RANGE_TASK], { onMoveTask })

        const card = screen.getByRole('button', {
            name: 'Открыть задачу «Диапазон»',
        })

        // Когда: пользователь тянет карточку на 3 колонки вправо
        fireEvent.pointerDown(card, { button: 0, clientX: 100 })
        fireEvent.pointerUp(card, { clientX: 400 })

        // Тогда: сдвигается вся задача, а не один день
        expect(onMoveTask).toHaveBeenCalledWith(RANGE_TASK, 3)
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

        const chip = screen.getByRole('button', {
            name: 'Открыть задачу «Одна задача»',
        })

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
        const rectSpy = mockGridRects()
        renderGrid([SINGLE_TASK], { onMoveTask })

        const chip = screen.getByRole('button', {
            name: 'Открыть задачу «Одна задача»',
        })

        // Когда: пользователь перетаскивает задачу с первой строки на вторую
        fireEvent.pointerDown(chip, { button: 0, clientX: 100, clientY: 50 })
        fireEvent.pointerUp(chip, { clientX: 100, clientY: 150 })

        // Тогда: задача переносится на 7 дней вперёд
        expect(onMoveTask).toHaveBeenCalledWith(SINGLE_TASK, 7)
        rectSpy.mockRestore()
    })

    it('не должен менять дорожку задачи при продлении, если нет пересечения', () => {
        // Дано: две пересекающиеся задачи на 4 декабря; после продления
        // приоритет растягиваемой задачи меняется, и обычная раскладка
        // поменяла бы их дорожки местами
        const taskA: CalendarTask = {
            id: 'a',
            title: 'А',
            description: null,
            startDate: '2026-12-04',
            endDate: '2026-12-04',
        }
        const taskB: CalendarTask = {
            id: 'b',
            title: 'Б',
            description: null,
            startDate: '2026-12-02',
            endDate: '2026-12-04',
        }
        const rectSpy = mockGridRects()
        const { container } = renderGrid([taskA, taskB], { onResizeTask: vi.fn() })

        const beforeA = container.querySelector('[data-task-id="a"]') as HTMLElement
        const beforeB = container.querySelector('[data-task-id="b"]') as HTMLElement
        expect(beforeA).toHaveAttribute('data-lane', '0')
        expect(beforeB).toHaveAttribute('data-lane', '1')

        // Когда: пользователь продлевает задачу A на 5 декабря и удерживает край
        const handle = screen.getByRole('button', {
            name: 'Изменить дату окончания задачи «А»',
        })
        fireEvent.pointerDown(handle, { button: 0, clientX: 450, clientY: 50 })
        fireEvent.pointerMove(handle, { clientX: 550, clientY: 50 })

        // Тогда: A остаётся на своей дорожке, B тоже не сдвигается
        expect(container.querySelector('[data-task-id="a"]')).toHaveAttribute('data-lane', '0')
        expect(container.querySelector('[data-task-id="b"]')).toHaveAttribute('data-lane', '1')

        // Тогда: после отпускания дорожки не сбрасываются обратно
        fireEvent.pointerUp(handle, { clientX: 550, clientY: 50 })
        expect(container.querySelector('[data-task-id="a"]')).toHaveAttribute('data-lane', '0')
        rectSpy.mockRestore()
    })

    it('должен сдвигать задачу на свободную дорожку только при пересечении и не отжимать её', () => {
        // Дано: две задачи на соседних днях, изначально на одной дорожке
        const taskA: CalendarTask = {
            id: 'a',
            title: 'А',
            description: null,
            startDate: '2026-12-04',
            endDate: '2026-12-04',
        }
        const taskB: CalendarTask = {
            id: 'b',
            title: 'Б',
            description: null,
            startDate: '2026-12-05',
            endDate: '2026-12-05',
        }
        const rectSpy = mockGridRects()
        const { container } = renderGrid([taskA, taskB], { onResizeTask: vi.fn() })
        expect(container.querySelector('[data-task-id="a"]')).toHaveAttribute('data-lane', '0')
        expect(container.querySelector('[data-task-id="b"]')).toHaveAttribute('data-lane', '0')

        // Когда: A продлевают на 5 декабря — возникает пересечение с B
        const handle = screen.getByRole('button', {
            name: 'Изменить дату окончания задачи «А»',
        })
        fireEvent.pointerDown(handle, { button: 0, clientX: 450, clientY: 50 })
        fireEvent.pointerMove(handle, { clientX: 550, clientY: 50 })

        // Тогда: вниз уходит именно растягиваемая A, а B остаётся на месте
        expect(container.querySelector('[data-task-id="a"]')).toHaveAttribute('data-lane', '1')
        expect(container.querySelector('[data-task-id="b"]')).toHaveAttribute('data-lane', '0')

        // Когда: пользователь, не отпуская край, сокращает A обратно на 4 декабря
        fireEvent.pointerMove(handle, { clientX: 450, clientY: 50 })

        // Тогда: A не отжимается обратно на верхнюю дорожку, пока её удерживают
        expect(container.querySelector('[data-task-id="a"]')).toHaveAttribute('data-lane', '1')
        expect(container.querySelector('[data-task-id="b"]')).toHaveAttribute('data-lane', '0')
        rectSpy.mockRestore()
    })

    it('должен сдвигать оставшиеся задачи на свободную дорожку после удаления карточки', () => {
        // Дано: A растянута на день B, из-за чего A зафиксирована на дорожке 1, а B — на 0
        const taskA: CalendarTask = {
            id: 'a',
            title: 'А',
            description: null,
            startDate: '2026-12-04',
            endDate: '2026-12-04',
        }
        const taskB: CalendarTask = {
            id: 'b',
            title: 'Б',
            description: null,
            startDate: '2026-12-05',
            endDate: '2026-12-05',
        }
        const rectSpy = mockGridRects()
        const { container, rerender } = renderGrid([taskA, taskB], {
            onResizeTask: vi.fn(),
        })

        const handle = screen.getByRole('button', {
            name: 'Изменить дату окончания задачи «А»',
        })
        fireEvent.pointerDown(handle, { button: 0, clientX: 450, clientY: 50 })
        fireEvent.pointerMove(handle, { clientX: 550, clientY: 50 })
        fireEvent.pointerUp(handle, { clientX: 550, clientY: 50 })

        const resizedA: CalendarTask = { ...taskA, endDate: '2026-12-05' }
        rerender([resizedA, taskB])
        expect(container.querySelector('[data-task-id="a"]')).toHaveAttribute('data-lane', '1')
        expect(container.querySelector('[data-task-id="b"]')).toHaveAttribute('data-lane', '0')

        // Когда: карточку B удаляют
        rerender([resizedA])

        // Тогда: оставшаяся A сдвигается на верхнюю дорожку, пустой дорожки нет
        expect(container.querySelector('[data-task-id="a"]')).toHaveAttribute('data-lane', '0')
        rectSpy.mockRestore()
    })

    it('должен показывать предпросмотр диапазона на соседней неделе при растягивании', () => {
        // Дано: задача на 4 декабря в первой неделе, строки по 100px
        const rectSpy = mockGridRects()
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
