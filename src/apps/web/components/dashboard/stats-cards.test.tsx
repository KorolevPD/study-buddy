import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'

import { StatsCards } from './stats-cards'
import type { DashboardStats } from './dashboard-stats'

const STATS: DashboardStats = { total: 12, today: 3, overdue: 2 }

describe('Карточки статистики на дашборде', () => {
    it('должен показывать три счётчика с подписями категорий', () => {
        // Дано/Когда: открыт дашборд
        render(<StatsCards stats={STATS} />)

        // Тогда: все числа и подписи на месте
        expect(screen.getByTestId('stat-total')).toHaveTextContent('12')
        expect(screen.getByTestId('stat-today')).toHaveTextContent('3')
        expect(screen.getByTestId('stat-overdue')).toHaveTextContent('2')
        expect(screen.getByText('Всего задач')).toBeInTheDocument()
        expect(screen.getByText('На сегодня')).toBeInTheDocument()
        expect(screen.getByText('Просрочено')).toBeInTheDocument()
    })

    it('должен красить «Всего задач» основным лаймовым с контрастом в светлой теме', () => {
        // Дано/Когда: открыт дашборд
        render(<StatsCards stats={STATS} />)

        // Тогда: число контрастное — тёмно-зелёное в светлой теме, лаймовое в тёмной
        const total = screen.getByTestId('stat-total')
        expect(total).toHaveClass('text-primary-foreground')
        expect(total).toHaveClass('dark:text-primary')
    })

    it('должен красить «На сегодня» текущим цветом основного текста', () => {
        // Дано/Когда: открыт дашборд
        render(<StatsCards stats={STATS} />)

        // Тогда: число — основным цветом текста (чёрный в светлой, белый в тёмной)
        expect(screen.getByTestId('stat-today')).toHaveClass('text-foreground')
    })

    it('должен красить «Просрочено» тем же красным, что и просроченные задачи в календаре', () => {
        // Дано/Когда: открыт дашборд
        render(<StatsCards stats={STATS} />)

        // Тогда: число — `--destructive`
        expect(screen.getByTestId('stat-overdue')).toHaveClass('text-destructive')
    })

    it('должен оставлять подписи категорий прежнего цвета', () => {
        // Дано/Когда: открыт дашборд
        render(<StatsCards stats={STATS} />)

        // Тогда: подписи остаются приглушёнными (`--muted-foreground`) и не перекрашены
        for (const label of ['Всего задач', 'На сегодня', 'Просрочено']) {
            expect(screen.getByText(label)).toHaveClass('text-muted-foreground')
        }
    })

    it('должен окружать каждую карточку статистики лаймовым свечением и такой же рамкой, как у остальных блоков', () => {
        // Дано/Когда: открыт дашборд
        render(<StatsCards stats={STATS} />)

        // Тогда: у трёх карточек есть свечение позади и тонкая лаймовая обводка
        expect(screen.getAllByTestId('window-glow')).toHaveLength(3)

        const cards = Array.from(document.querySelectorAll('[data-slot="card"]'))
        expect(cards).toHaveLength(3)
        for (const card of cards) {
            expect(card).toHaveClass('border-primary/30')
            expect(card).toHaveClass('ring-primary/10')
        }
    })

    it('должен сохранять скругление и содержимое карточек статистики при новом оформлении рамки', () => {
        // Дано/Когда: открыт дашборд
        render(<StatsCards stats={STATS} />)

        // Тогда: скругление `rounded-2xl` и содержимое карточек не изменились
        const cards = Array.from(document.querySelectorAll('[data-slot="card"]'))
        for (const card of cards) {
            expect(card).toHaveClass('rounded-2xl')
        }
        expect(screen.getByTestId('stat-total')).toHaveTextContent('12')
        expect(screen.getByTestId('stat-today')).toHaveTextContent('3')
        expect(screen.getByTestId('stat-overdue')).toHaveTextContent('2')
    })
})
