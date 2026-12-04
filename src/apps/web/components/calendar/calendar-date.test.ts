import { describe, expect, it } from 'vitest'
import {
    addDays,
    formatDateLabel,
    formatDateRangeLabel,
    formatMonthTitle,
    getMonthGrid,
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
})
