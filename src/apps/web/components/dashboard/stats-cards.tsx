import { Card, CardContent } from '@workspace/ui/components/card'
import type { DashboardStats } from './dashboard-stats'

interface StatItem {
    key: keyof DashboardStats
    label: string
}

const STAT_ITEMS: readonly StatItem[] = [
    { key: 'total', label: 'Всего задач' },
    { key: 'today', label: 'На сегодня' },
    { key: 'overdue', label: 'Просрочено' },
]

/**
 * Три карточки статистики в один ряд на широких экранах.
 * На мобильном складываются в колонку — без горизонтальной прокрутки страницы.
 */
export function StatsCards({ stats }: { stats: DashboardStats }) {
    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {STAT_ITEMS.map(({ key, label }) => (
                <Card key={key}>
                    <CardContent className="flex flex-col gap-1">
                        <span className="font-heading text-3xl font-semibold tabular-nums">
                            {stats[key]}
                        </span>
                        <span className="text-sm text-muted-foreground">{label}</span>
                    </CardContent>
                </Card>
            ))}
        </div>
    )
}
