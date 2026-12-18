import { describe, expect, it } from 'vitest'
import {
    addDays,
    calculateTaskPriority,
    daysBetween,
    formatDateLabel,
    formatDateRangeLabel,
    formatMonthTitle,
    getMonthGrid,
    getTaskPriority,
    getTaskPriorityColor,
    isDateInMonth,
    isValidIsoDate,
    toLocalIsoDate,
} from '@workspace/lib'

describe('Календарные утилиты', () => {
    it('должен строить сетку месяца с понедельника по воскресенье', () => {
        // Дано/Когда: декабрь 2026 начинается во вторник
        const grid = getMonthGrid(2026, 11)

        // Тогда: сетка начинается в понедельник 30 ноября и содержит 6 недель
        expect(grid.startIso).toBe('2026-11-30')
        expect(grid.endIso).toBe('2027-01-10')
        expect(grid.weeks).toHaveLength(6)
        for (const week of grid.weeks) {
            expect(week).toHaveLength(7)
        }
        expect(grid.weeks[0]?.[0]).toBe('2026-11-30')
        expect(grid.weeks[0]?.[6]).toBe('2026-12-06')
    })

    it('должен выделять дни своего и соседних месяцев', () => {
        // Дано: сетка декабря 2026
        const grid = getMonthGrid(2026, 11)

        // Когда/Тогда: 30 ноября — чужой месяц, 1 и 31 декабря — свой
        expect(isDateInMonth(grid.weeks[0]?.[0] ?? '', 2026, 11)).toBe(false)
        expect(isDateInMonth('2026-12-01', 2026, 11)).toBe(true)
        expect(isDateInMonth('2026-12-31', 2026, 11)).toBe(true)
    })

    it('должен переносить дату через границу месяца и года', () => {
        // Дано/Когда/Тогда: 31 декабря + 1 день = 1 января
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
        expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    })

    it('должен форматировать заголовок месяца по-русски', () => {
        // Дано/Когда/Тогда
        expect(formatMonthTitle(2026, 11)).toBe('Декабрь 2026')
        expect(formatMonthTitle(2027, 0)).toBe('Январь 2027')
    })

    it('должен форматировать одну дату и диапазон', () => {
        // Дано/Когда/Тогда
        expect(formatDateLabel('2026-12-04')).toBe('4 декабря 2026')
        expect(formatDateRangeLabel('2026-12-04', '2026-12-04')).toBe('4 декабря 2026')
        expect(formatDateRangeLabel('2026-12-30', '2027-01-03')).toBe(
            '30 декабря 2026 — 3 января 2027'
        )
    })

    it('должен отклонять несуществующие календарные даты', () => {
        // Дано/Когда/Тогда
        expect(isValidIsoDate('2026-12-04')).toBe(true)
        expect(isValidIsoDate('2026-02-29')).toBe(false)
        expect(isValidIsoDate('2024-02-29')).toBe(true)
        expect(isValidIsoDate('2026-02-31')).toBe(false)
        expect(isValidIsoDate('04.12.2026')).toBe(false)
    })

    it('должен брать локальную дату для «сегодня»', () => {
        // Дано: локальное время 4 декабря 2026, 23:30
        const date = new Date(2026, 11, 4, 23, 30)

        // Когда/Тогда: дата не смещается из-за часового пояса
        expect(toLocalIsoDate(date)).toBe('2026-12-04')
    })

    it('должен считать разницу в днях между датами', () => {
        // Дано/Когда/Тогда: 4 декабря позже 1 декабря на 3 дня
        expect(daysBetween('2026-12-04', '2026-12-01')).toBe(3)
        expect(daysBetween('2026-12-01', '2026-12-04')).toBe(-3)
        expect(daysBetween('2026-12-04', '2026-12-04')).toBe(0)
    })
})

describe('Приоритет задачи', () => {
    it('должен возвращать 10, если срок задачи уже прошёл', () => {
        // Дано: задача закончилась 1 декабря, сегодня 4 декабря
        // Когда/Тогда: приоритет максимальный, цвет красный
        expect(calculateTaskPriority('2026-11-01', '2026-12-01', '2026-12-04')).toBe(10)
        expect(getTaskPriority('2026-11-01', '2026-12-01', '2026-12-04')).toEqual({
            priority: 10,
            color: 'red',
        })
    })

    it('должен возвращать 1, если задача ещё не началась', () => {
        // Дано: задача начинается 10 декабря, сегодня 4 декабря
        // Когда/Тогда: минимальный приоритет, цвет зелёный
        expect(calculateTaskPriority('2026-12-10', '2026-12-15', '2026-12-04')).toBe(1)
        expect(getTaskPriorityColor(1)).toBe('green')
    })

    it('должен возвращать 10 для однодневной задачи, которая идёт сегодня', () => {
        // Дано: задача на один день — 4 декабря, сегодня 4 декабря
        // Когда/Тогда: приоритет максимальный
        expect(calculateTaskPriority('2026-12-04', '2026-12-04', '2026-12-04')).toBe(10)
    })

    it('должен считать приоритет по формуле внутри многодневного периода', () => {
        // Дано: задача с 1 по 10 декабря (10 дней)
        const start = '2026-12-01'
        const end = '2026-12-10'

        // Когда/Тогда: приоритет растёт по мере приближения к концу
        expect(calculateTaskPriority(start, end, '2026-12-01')).toBe(1)
        expect(calculateTaskPriority(start, end, '2026-12-03')).toBe(3)
        expect(calculateTaskPriority(start, end, '2026-12-07')).toBe(7)
        expect(calculateTaskPriority(start, end, '2026-12-10')).toBe(10)
    })

    it('должен заменять нулевой приоритет на 1', () => {
        // Дано: очень длинная задача (30 дней), сегодня первый день
        // Когда/Тогда: round(1/30*10)=0, итоговый приоритет равен 1
        expect(calculateTaskPriority('2026-01-01', '2026-01-30', '2026-01-01')).toBe(1)
    })

    it('должен сопоставлять приоритет с цветом по порогам', () => {
        // Дано/Когда/Тогда: >=7 красный, 3..6 жёлтый, <=2 зелёный
        expect(getTaskPriorityColor(10)).toBe('red')
        expect(getTaskPriorityColor(7)).toBe('red')
        expect(getTaskPriorityColor(6)).toBe('yellow')
        expect(getTaskPriorityColor(3)).toBe('yellow')
        expect(getTaskPriorityColor(2)).toBe('green')
        expect(getTaskPriorityColor(1)).toBe('green')
    })
})
