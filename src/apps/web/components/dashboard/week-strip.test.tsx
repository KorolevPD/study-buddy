import { afterEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'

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

afterEach(() => {
    // ничего глобального не подменяем — тесты чистые
})

describe('Полоса недели: интерактивность дней', () => {
    it('должен делать дни с задачами ссылками на календарь с датой', () => {
        // Дано/Когда: открыт дашборд, 9 и 10 декабря содержат задачи
        render(<WeekStrip days={DAYS} todayIso={TODAY} />)

        // Тогда: эти дни — ссылки на /calendar?date=...
        const todayLink = screen.getByRole('link', {
            name: 'Календарь на 9 декабря 2026, 2 задачи',
        })
        expect(todayLink).toHaveAttribute('href', '/calendar?date=2026-12-09')

        const tenth = screen.getByRole('link', {
            name: 'Календарь на 10 декабря 2026, 1 задача',
        })
        expect(tenth).toHaveAttribute('href', '/calendar?date=2026-12-10')
    })

    it('должен оставлять дни без задач неинтерактивными: без ссылки и hover-подсветки', () => {
        // Дано/Когда: открыт дашборд, 7 декабря пустой
        const { container } = render(<WeekStrip days={DAYS} todayIso={TODAY} />)

        // Тогда: ссылки для пустого дня нет, ячейка — div без cursor и hover
        expect(
            screen.queryByRole('link', { name: /Календарь на 7 декабря 2026/ })
        ).not.toBeInTheDocument()
        const cell = container.querySelector('[data-date="2026-12-07"]') as HTMLElement
        expect(cell.tagName).toBe('DIV')
        expect(cell.className).not.toContain('cursor-pointer')
        expect(cell.className).not.toContain('hover:bg-muted')
    })

    it('должен помечать день с задачами интерактивным стилем и плавным переходом', () => {
        // Дано/Когда: открыт дашборд
        const { container } = render(<WeekStrip days={DAYS} todayIso={TODAY} />)

        // Тогда: кликабельный день имеет cursor, hover, transition 150 мс и reduced-motion
        const tenth = container.querySelector('[data-date="2026-12-10"]') as HTMLElement
        expect(tenth).toHaveClass('cursor-pointer')
        expect(tenth).toHaveClass('hover:bg-muted/60')
        expect(tenth).toHaveClass('duration-150')
        expect(tenth).toHaveClass('motion-reduce:transition-none')
        expect(tenth).toHaveClass('focus-visible:ring-2')
    })

    it('должен сохранять выделение «сегодня» и кликабельность, если у дня есть задачи', () => {
        // Дано/Когда: 9 декабря — сегодня и содержит задачи
        const { container } = render(<WeekStrip days={DAYS} todayIso={TODAY} />)

        // Тогда: сегодня остаётся выделенным акцентом и одновременно ссылкой
        const todayCell = container.querySelector('[data-today="true"]') as HTMLElement
        expect(todayCell).toHaveAttribute('data-date', '2026-12-09')
        expect(todayCell).toHaveClass('bg-primary')
        expect(todayCell.tagName).toBe('A')
        expect(todayCell).toHaveAttribute('href', '/calendar?date=2026-12-09')
        expect(todayCell).toHaveClass('hover:bg-primary/90')
    })

    it('должен оставлять «сегодня» неинтерактивным, если задач в нём нет', () => {
        // Дано: сегодняшний день без задач
        const days = DAYS.map((day) => (day.iso === TODAY ? { ...day, count: 0 } : day))

        // Когда: открыт дашборд
        const { container } = render(<WeekStrip days={days} todayIso={TODAY} />)

        // Тогда: сегодня выделено, но не является ссылкой
        const todayCell = container.querySelector('[data-today="true"]') as HTMLElement
        expect(todayCell).toHaveClass('bg-primary')
        expect(todayCell.tagName).toBe('DIV')
        expect(
            screen.queryByRole('link', { name: /Календарь на 9 декабря 2026/ })
        ).not.toBeInTheDocument()
    })

    it('должен сохранять общую ссылку «Открыть календарь →» без параметра дня', () => {
        // Дано/Когда: открыт дашборд
        render(<WeekStrip days={DAYS} todayIso={TODAY} />)

        // Тогда: ссылка ведёт на /calendar без параметра
        const link = screen.getByRole('link', { name: /Открыть календарь/ })
        expect(link).toHaveAttribute('href', '/calendar')
    })

    it('должен красить текстовую ссылку «Открыть календарь» контрастным цветом в светлой теме', () => {
        // Дано/Когда: открыт дашборд
        render(<WeekStrip days={DAYS} todayIso={TODAY} />)

        // Тогда: текст ссылки без фона контрастный — тёмно-зелёный в светлой теме, лаймовый в тёмной
        const link = screen.getByRole('link', { name: /Открыть календарь/ })
        expect(link).toHaveClass('text-primary-foreground')
        expect(link).toHaveClass('dark:text-primary')
    })
})
