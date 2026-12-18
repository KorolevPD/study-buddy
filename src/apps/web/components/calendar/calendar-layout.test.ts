import { describe, expect, it } from 'vitest'
import { calculateTaskPriority, getMonthGrid, type CalendarTask } from '@workspace/lib'
import { getTasksForDay, layoutWeek } from './calendar-layout'

/** Фиксированная дата «сегодня» для всех тестов сортировки. */
const TODAY = '2026-12-04'

function task(id: string, title: string, startDate: string, endDate: string): CalendarTask {
    return { id, title, description: null, startDate, endDate }
}

/**
 * Набор задач одного дня 4 декабря с приоритетами 10 (красная), 5 (жёлтая)
 * и 2 (зелёная). Все три задачи включают сегодняшний день.
 */
const RED = task('red', 'Красная', '2026-12-02', '2026-12-04')
const YELLOW = task('yellow', 'Жёлтая', '2026-12-03', '2026-12-06')
const GREEN = task('green', 'Зелёная', '2026-11-30', '2026-12-31')

describe('Сортировка задач календаря', () => {
    it('должен ставить задачи сверху вниз по убыванию приоритета: 10 → 5 → 2', () => {
        // Дано: три задачи одного дня с приоритетами 10, 5 и 2
        expect(calculateTaskPriority(RED.startDate, RED.endDate, TODAY)).toBe(10)
        expect(calculateTaskPriority(YELLOW.startDate, YELLOW.endDate, TODAY)).toBe(5)
        expect(calculateTaskPriority(GREEN.startDate, GREEN.endDate, TODAY)).toBe(2)

        // Когда: строится список дня (порядок на входе — обратный ожидаемому)
        const result = getTasksForDay([GREEN, YELLOW, RED], TODAY, TODAY)

        // Тогда: красная, жёлтая, зелёная
        expect(result.map((item) => item.id)).toEqual(['red', 'yellow', 'green'])
    })

    it('должен ставить выше задачу с названием, которое раньше по алфавиту', () => {
        // Дано: две задачи с одинаковым приоритетом 10 и разными названиями
        const algebra = task('a', 'Алгебра', TODAY, TODAY)
        const biology = task('b', 'Биология', '2026-12-02', TODAY)
        expect(calculateTaskPriority(algebra.startDate, algebra.endDate, TODAY)).toBe(10)
        expect(calculateTaskPriority(biology.startDate, biology.endDate, TODAY)).toBe(10)

        // Когда: строится список дня (порядок на входе — обратный алфавитному)
        const result = getTasksForDay([biology, algebra], TODAY, TODAY)

        // Тогда: «Алгебра» выше «Биологии»
        expect(result.map((item) => item.title)).toEqual(['Алгебра', 'Биология'])
    })

    it('должен ставить более приоритетную задачу выше, даже если она началась позже', () => {
        // Дано: ранняя задача с приоритетом 3 и поздняя с приоритетом 10
        const early = task('early', 'Ранняя', '2026-11-28', '2026-12-20')
        const late = task('late', 'Поздняя', '2026-12-03', TODAY)
        expect(calculateTaskPriority(early.startDate, early.endDate, TODAY)).toBe(3)
        expect(calculateTaskPriority(late.startDate, late.endDate, TODAY)).toBe(10)

        // Когда: строится список дня
        const result = getTasksForDay([early, late], TODAY, TODAY)

        // Тогда: позже начавшаяся, но более приоритетная задача стоит выше
        expect(result.map((item) => item.id)).toEqual(['late', 'early'])
    })

    it('должен сохранять стабильный порядок при одинаковом приоритете и названии', () => {
        // Дано: две задачи с одинаковым приоритетом и названием, но разными id
        const first = task('a', 'Задача', TODAY, TODAY)
        const second = task('b', 'Задача', TODAY, TODAY)

        // Когда: список дня строится из разных исходных порядков
        const direct = getTasksForDay([first, second], TODAY, TODAY)
        const reversed = getTasksForDay([second, first], TODAY, TODAY)

        // Тогда: порядок одинаковый и не «прыгает» между открытиями
        expect(direct.map((item) => item.id)).toEqual(['a', 'b'])
        expect(reversed.map((item) => item.id)).toEqual(['a', 'b'])
    })

    it('должен пересчитывать порядок при смене дня, когда приоритеты меняются', () => {
        // Дано: длинная задача с 1 по 20 декабря и короткая с 10 по 12 декабря
        const long = task('long', 'Длинная', '2026-12-01', '2026-12-20')
        const short = task('short', 'Короткая', '2026-12-10', '2026-12-12')

        // Когда: 10 декабря приоритет выше у длинной задачи, 12 декабря — у короткой
        const onTenth = getTasksForDay([long, short], '2026-12-10', '2026-12-10')
        const onTwelfth = getTasksForDay([long, short], '2026-12-12', '2026-12-12')

        // Тогда: порядок соответствует новым приоритетам на каждый день
        expect(onTenth.map((item) => item.id)).toEqual(['long', 'short'])
        expect(onTwelfth.map((item) => item.id)).toEqual(['short', 'long'])
    })
})

describe('Дорожки задач в неделе', () => {
    const week = getMonthGrid(2026, 11).weeks[0] ?? []

    it('должен располагать дорожки сверху вниз по приоритету', () => {
        // Дано: три пересекающиеся задачи недели с приоритетами 10, 5 и 2
        const { segments } = layoutWeek(week, [GREEN, YELLOW, RED], TODAY)

        // Когда/Тогда: сверху дорожка самой приоритетной задачи
        expect(segments.map((segment) => segment.task.id)).toEqual(['red', 'yellow', 'green'])
        expect(segments.map((segment) => segment.lane)).toEqual([0, 1, 2])
    })

    it('не должен накладывать пересекающиеся отрезки друг на друга', () => {
        // Дано: три задачи, попарно перекрывающиеся по дням одной недели
        const { segments, laneCount } = layoutWeek(week, [RED, YELLOW, GREEN], TODAY)

        // Когда: для каждой пары пересекающихся отрезков сравниваются дорожки
        for (let i = 0; i < segments.length; i += 1) {
            for (let j = i + 1; j < segments.length; j += 1) {
                const first = segments[i]
                const second = segments[j]
                if (!first || !second) continue
                expect(first.startCol <= second.endCol && second.startCol <= first.endCol).toBe(true)
                expect(first.lane).not.toBe(second.lane)
            }
        }

        // Тогда: использованы три разные дорожки
        expect(laneCount).toBe(3)
    })

    it('должен переиспользовать дорожку для непересекающихся отрезков', () => {
        // Дано: просроченная задача в начале недели и жёлтая задача во второй её половине
        const overdue = task('overdue', 'Просроченная', '2026-12-01', '2026-12-02')
        const upcoming = task('upcoming', 'Текущая', TODAY, '2026-12-06')
        expect(calculateTaskPriority(overdue.startDate, overdue.endDate, TODAY)).toBe(10)
        expect(calculateTaskPriority(upcoming.startDate, upcoming.endDate, TODAY)).toBe(3)

        // Когда: задачи раскладываются по дорожкам
        const { segments, laneCount } = layoutWeek(week, [overdue, upcoming], TODAY)

        // Тогда: отрезки не пересекаются, поэтому живут на одной верхней дорожке,
        // а порядок в массиве по-прежнему по приоритету
        expect(segments.map((segment) => segment.task.id)).toEqual(['overdue', 'upcoming'])
        expect(segments.map((segment) => segment.lane)).toEqual([0, 0])
        expect(laneCount).toBe(1)
    })

    it('должен сохранять дорожку из laneOverrides и сдвигать растягиваемую задачу при пересечении', () => {
        // Дано: две задачи на соседних днях изначально на одной дорожке
        const week = getMonthGrid(2026, 11).weeks[0] ?? []
        const a = task('a', 'А', TODAY, TODAY)
        const b = task('b', 'Б', '2026-12-05', '2026-12-05')
        const base = layoutWeek(week, [a, b], TODAY)
        expect(base.segments.map((segment) => `${segment.task.id}:${segment.lane}`)).toEqual([
            'a:0',
            'b:0',
        ])

        // Когда: A продлевают на 5 декабря и обе задачи закреплены на дорожке 0
        const extendedA = task('a', 'А', TODAY, '2026-12-05')
        const preview = layoutWeek(week, [extendedA, b], TODAY, {
            laneOverrides: new Map([
                ['a', 0],
                ['b', 0],
            ]),
            deferTaskId: 'a',
        })

        // Тогда: неподвижная B остаётся на дорожке 0, а растягиваемая A уходит на 1
        expect(
            preview.segments
                .map((segment) => `${segment.task.id}:${segment.lane}`)
                .sort()
        ).toEqual(['a:1', 'b:0'])
    })
})
