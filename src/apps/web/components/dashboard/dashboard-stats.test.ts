import { describe, expect, it } from 'vitest'
import type { CalendarTask } from '@workspace/lib'
import {
    getCurrentWeekDays,
    getDashboardStats,
    getUpcomingTasks,
    getWeekDayCounts,
    UPCOMING_TASKS_LIMIT,
} from './dashboard-stats'

const TODAY = '2026-12-09'

function task(
    id: string,
    startDate: string,
    endDate: string,
    title = `Задача ${id}`
): CalendarTask {
    return { id, title, description: null, startDate, endDate }
}

describe('Статистика дашборда', () => {
    it('должен считать всего, на сегодня и просроченные задачи', () => {
        // Дано: просроченная, две задачи с сегодняшним днём внутри периода и будущая
        const tasks = [
            task('1', '2026-12-01', '2026-12-05'), // прошла → просрочена
            task('2', '2026-12-08', '2026-12-10'), // период включает сегодня
            task('3', '2026-12-09', '2026-12-09'), // ровно сегодня
            task('4', '2026-12-15', '2026-12-20'), // будущая
        ]

        // Когда/Тогда: всего 4, на сегодня 2, просрочено 1
        expect(getDashboardStats(tasks, TODAY)).toEqual({ total: 4, today: 2, overdue: 1 })
    })

    it('должен возвращать нули для пустого списка', () => {
        // Дано: задач нет
        // Когда/Тогда: все счётчики равны нулю
        expect(getDashboardStats([], TODAY)).toEqual({ total: 0, today: 0, overdue: 0 })
    })
})

describe('Ближайшие задачи', () => {
    it('должен исключать просроченные и сортировать по сроку по возрастанию', () => {
        // Дано: задачи с разными сроками, одна уже просрочена
        const tasks = [
            task('expired', '2026-12-01', '2026-12-08'), // просрочена → исключается
            task('late', '2026-12-20', '2026-12-30'),
            task('near', '2026-12-09', '2026-12-10'),
            task('middle', '2026-12-11', '2026-12-12'),
            task('far', '2027-01-01', '2027-01-05'),
        ]

        // Когда: строим список ближайших
        const result = getUpcomingTasks(tasks, TODAY)

        // Тогда: без просроченной, по возрастанию срока
        expect(result.map((item) => item.id)).toEqual(['near', 'middle', 'late', 'far'])
    })

    it('должен показывать ровно пять задач, если подходящих больше', () => {
        // Дано: семь будущих задач
        const tasks = Array.from({ length: 7 }, (_, index) =>
            task(String(index), `2026-12-${10 + index}`, `2026-12-${10 + index}`)
        )

        // Когда/Тогда: в списке ровно 5 задач, ближайшие первыми
        const result = getUpcomingTasks(tasks, TODAY)
        expect(result).toHaveLength(UPCOMING_TASKS_LIMIT)
        expect(result.map((item) => item.endDate)).toEqual([
            '2026-12-10',
            '2026-12-11',
            '2026-12-12',
            '2026-12-13',
            '2026-12-14',
        ])
    })

    it('должен возвращать все доступные задачи, если их меньше пяти', () => {
        // Дано: две будущие задачи
        const tasks = [
            task('a', '2026-12-10', '2026-12-10'),
            task('b', '2026-12-11', '2026-12-11'),
        ]

        // Когда/Тогда: показаны только эти две задачи
        expect(getUpcomingTasks(tasks, TODAY)).toHaveLength(2)
    })
})

describe('Текущая неделя', () => {
    it('должен строить семь дней Пн–Вс для середины недели', () => {
        // Дано: сегодня среда 9 декабря 2026
        // Когда/Тогда: неделя начинается в понедельник 7 декабря и кончается 13-го
        const days = getCurrentWeekDays(TODAY)
        expect(days).toHaveLength(7)
        expect(days[0]).toBe('2026-12-07')
        expect(days[6]).toBe('2026-12-13')
        expect(days).toContain(TODAY)
    })

    it('должен относить воскресенье к той же неделе', () => {
        // Дано: сегодня воскресенье 13 декабря 2026
        // Когда/Тогда: неделя остаётся 7–13 декабря
        const days = getCurrentWeekDays('2026-12-13')
        expect(days[0]).toBe('2026-12-07')
        expect(days[6]).toBe('2026-12-13')
    })

    it('должен считать задачу в каждый день её периода', () => {
        // Дано: многодневная задача с 8 по 10 декабря
        const tasks = [task('multi', '2026-12-08', '2026-12-10')]

        // Когда: считаем задачи по дням недели 7–13 декабря
        const counts = getWeekDayCounts(tasks, getCurrentWeekDays(TODAY))

        // Тогда: задача учитывается 8-го, 9-го и 10-го
        expect(counts.map((item) => item.count)).toEqual([0, 1, 1, 1, 0, 0, 0])
    })

    it('должен считать количество задач независимо от порядка календаря', () => {
        // Дано: три однодневные задачи, переданные не по приоритету
        const tasks = [
            task('c', '2026-12-10', '2026-12-10'),
            task('a', '2026-12-08', '2026-12-08'),
            task('b', '2026-12-09', '2026-12-09'),
        ]

        // Когда: считаем задачи по дням недели 7–13 декабря
        const counts = getWeekDayCounts(tasks, getCurrentWeekDays(TODAY))

        // Тогда: сортировка для отображения на цифры не влияет
        expect(counts.map((item) => item.count)).toEqual([0, 1, 1, 1, 0, 0, 0])
    })
})
