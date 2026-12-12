import Link from 'next/link'
import { getDayOfMonth, WEEKDAY_LABELS } from '@workspace/lib'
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
 * Сегодняшний день постоянно выделен лаймовым акцентом (`--primary`).
 * Логики выбора дня нет — только просмотр и ссылка на календарь.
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
                    className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                    Открыть календарь →
                </Link>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {days.map(({ iso, count }, index) => {
                    const isToday = iso === todayIso
                    return (
                        <div
                            key={iso}
                            data-date={iso}
                            data-today={isToday ? 'true' : undefined}
                            className={cn(
                                'flex min-w-0 flex-col items-center gap-1 rounded-xl border px-1 py-2 text-center sm:px-2 sm:py-3',
                                isToday && 'border-primary bg-primary text-primary-foreground'
                            )}
                        >
                            <span className="text-xs font-medium">
                                {WEEKDAY_LABELS[index]}
                            </span>
                            <span className="text-base font-semibold tabular-nums sm:text-lg">
                                {getDayOfMonth(iso)}
                            </span>
                            {count > 0 ? (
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
                        </div>
                    )
                })}
            </div>
        </section>
    )
}
