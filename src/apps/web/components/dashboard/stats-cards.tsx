import { Card, CardContent } from '@workspace/ui/components/card'
import { cn } from '@workspace/ui/lib/utils'
import { WINDOW_SURFACE_CLASS, WindowGlow } from '../common/window-glow'
import type { DashboardStats } from './dashboard-stats'

interface StatItem {
    key: keyof DashboardStats
    label: string
    /** Цвет числа: распределение из Issue #67. */
    valueClassName: string
}

/**
 * Распределение цветов счётчиков (Issue #67):
 * «Всего задач» — основной лаймовый (в светлой теме контрастный
 * `--primary-foreground`), «На сегодня» — основной цвет текста,
 * «Просрочено» — тот же красный, что и просроченные задачи в календаре.
 */
const STAT_ITEMS: readonly StatItem[] = [
    {
        key: 'total',
        label: 'Всего задач',
        valueClassName: 'text-primary-foreground dark:text-primary',
    },
    { key: 'today', label: 'На сегодня', valueClassName: 'text-foreground' },
    { key: 'overdue', label: 'Просрочено', valueClassName: 'text-destructive' },
]

/**
 * Три карточки статистики в один ряд на широких экранах.
 * На мобильном складываются в колонку — без горизонтальной прокрутки страницы.
 *
 * Каждая карточка оформлена так же, как остальные блоки приложения (Issue #93):
 * тонкая лаймовая рамка (`WINDOW_SURFACE_CLASS`) и мягкое свечение позади
 * (`WindowGlow`). Размеры, скругление (`rounded-2xl`), фон (`bg-card`) и
 * содержимое карточек при этом не меняются.
 */
export function StatsCards({ stats }: { stats: DashboardStats }) {
    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {STAT_ITEMS.map(({ key, label, valueClassName }) => (
                <div key={key} className="relative">
                    <WindowGlow />
                    <Card className={cn('h-full', WINDOW_SURFACE_CLASS)}>
                        <CardContent className="flex flex-col gap-1">
                            <span
                                data-testid={`stat-${key}`}
                                className={cn(
                                    'font-heading text-3xl font-semibold tabular-nums',
                                    valueClassName
                                )}
                            >
                                {stats[key]}
                            </span>
                            <span className="text-sm text-muted-foreground">{label}</span>
                        </CardContent>
                    </Card>
                </div>
            ))}
        </div>
    )
}
