import Link from 'next/link'
import { formatDateLabel, getDayOfMonth, WEEKDAY_LABELS } from '@workspace/lib'
import { cn } from '@workspace/ui/lib/utils'
import { formatTaskCount } from '../calendar/calendar-layout'
import type { WeekDayCount } from './dashboard-stats'

interface WeekStripProps {
    days: readonly WeekDayCount[]
    /** Сегодняшняя дата пользователя, `YYYY-MM-DD`. */
    todayIso: string
}

/**
 * Компактная полоса из семи дней текущей недели (Пн–Вс).
 *
 * Сегодняшний день постоянно выделен лаймовым акцентом (`--primary`).
 * Дни без задач не интерактивны. Дни с задачами кликабельны и ведут в
 * календарь на нужный день: `/calendar?date=YYYY-MM-DD` — календарь
 * откроется на месяце этого дня с выделенной ячейкой.
 */
export function WeekStrip({ days, todayIso }: WeekStripProps) {
    return (
        <section className="flex flex-col gap-3" aria-labelledby="week-strip-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                    id="week-strip-heading"
                    className="font-heading text-xl font-semibold tracking-tight"
                >
                    Эта неделя
                </h2>
                <Link
                    href="/calendar"
                    className="text-sm font-medium text-primary-foreground underline-offset-4 hover:underline dark:text-primary"
                >
                    Открыть календарь →
                </Link>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {days.map(({ iso, count }, index) => {
                    const isToday = iso === todayIso
                    const hasTasks = count > 0

                    const cellClassName = cn(
                        'flex min-w-0 flex-col items-center gap-1 rounded-xl border px-1 py-2 text-center sm:px-2 sm:py-3',
                        isToday && 'border-primary bg-primary text-primary-foreground',
                        // Подсветка только у дней с задачами; переход 150 мс,
                        // при включённом уменьшении анимации — без перехода.
                        hasTasks &&
                            'cursor-pointer transition-colors duration-150 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
                        hasTasks && !isToday && 'hover:bg-muted/60',
                        hasTasks && isToday && 'hover:bg-primary/90'
                    )

                    const content = (
                        <>
                            <span className="text-xs font-medium">
                                {WEEKDAY_LABELS[index]}
                            </span>
                            <span className="text-base font-semibold tabular-nums sm:text-lg">
                                {getDayOfMonth(iso)}
                            </span>
                            {hasTasks ? (
                                <span
                                    className={cn(
                                        'text-[10px] leading-tight break-words',
                                        isToday
                                            ? 'text-primary-foreground'
                                            : 'text-muted-foreground'
                                    )}
                                >
                                    {formatTaskCount(count)}
                                </span>
                            ) : null}
                        </>
                    )

                    if (hasTasks) {
                        return (
                            <Link
                                key={iso}
                                href={`/calendar?date=${iso}`}
                                data-date={iso}
                                data-today={isToday ? 'true' : undefined}
                                aria-label={`Календарь на ${formatDateLabel(iso)}, ${formatTaskCount(count)}`}
                                className={cellClassName}
                            >
                                {content}
                            </Link>
                        )
                    }

                    return (
                        <div
                            key={iso}
                            data-date={iso}
                            data-today={isToday ? 'true' : undefined}
                            className={cellClassName}
                        >
                            {content}
                        </div>
                    )
                })}
            </div>
        </section>
    )
}
