'use client'

import {
    getDayOfMonth,
    getMonthGrid,
    isDateInMonth,
    WEEKDAY_LABELS,
    type CalendarTask,
} from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import { cn } from '@workspace/ui/lib/utils'
import { layoutWeek } from './calendar-layout'

const WEEK_HEADER_HEIGHT = 30
const LANE_HEIGHT = 24
const MIN_ROW_HEIGHT = 96

interface CalendarGridProps {
    /** Год отображаемого месяца. */
    year: number
    /** Месяц отображаемого месяца, 0–11. */
    month: number
    /** Сегодняшняя дата пользователя, `YYYY-MM-DD`. */
    todayIso: string
    tasks: readonly CalendarTask[]
    onAddTask: (iso: string) => void
    onOpenTask: (task: CalendarTask) => void
}

/**
 * Сетка месяца Пн–Вс. Задачи на несколько дней рисуются непрерывными отрезками
 * внутри недели и обрезаются по краю сетки.
 */
export function CalendarGrid({
    year,
    month,
    todayIso,
    tasks,
    onAddTask,
    onOpenTask,
}: CalendarGridProps) {
    const grid = getMonthGrid(year, month)

    return (
        <div className="-mx-1 overflow-x-auto sm:mx-0">
            <div className="min-w-[640px] overflow-hidden rounded-2xl border bg-card text-card-foreground">
                <div className="grid grid-cols-7 border-b bg-muted/40">
                    {WEEKDAY_LABELS.map((label) => (
                        <div
                            key={label}
                            className="px-2 py-1.5 text-center text-xs font-medium text-muted-foreground"
                        >
                            {label}
                        </div>
                    ))}
                </div>

                {grid.weeks.map((week) => {
                    const { segments, laneCount } = layoutWeek(week, tasks)
                    const rowHeight = Math.max(
                        MIN_ROW_HEIGHT,
                        WEEK_HEADER_HEIGHT + Math.max(1, laneCount) * LANE_HEIGHT + 10
                    )

                    return (
                        <div
                            key={week[0]}
                            className="relative border-b last:border-b-0"
                            style={{ height: rowHeight }}
                        >
                            <div className="grid h-full grid-cols-7">
                                {week.map((iso) => {
                                    const outside = !isDateInMonth(iso, year, month)
                                    const today = iso === todayIso

                                    return (
                                        <div
                                            key={iso}
                                            data-day={iso}
                                            data-outside-month={outside ? 'true' : undefined}
                                            data-today={today ? 'true' : undefined}
                                            className={cn(
                                                'group relative flex h-full flex-col border-r p-1.5 last:border-r-0',
                                                outside && 'bg-muted/30 text-muted-foreground',
                                                today && 'bg-accent/50'
                                            )}
                                        >
                                            <div className="flex items-center justify-between gap-1">
                                                <span
                                                    className={cn(
                                                        'flex size-6 items-center justify-center rounded-full text-xs',
                                                        today &&
                                                            'bg-primary font-semibold text-primary-foreground'
                                                    )}
                                                >
                                                    {getDayOfMonth(iso)}
                                                </span>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-xs"
                                                    aria-label={`Добавить задачу ${iso}`}
                                                    className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                                                    onClick={() => onAddTask(iso)}
                                                >
                                                    +
                                                </Button>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>

                            <div className="pointer-events-none absolute inset-0">
                                {segments.map((segment) => {
                                    const span = segment.endCol - segment.startCol + 1
                                    return (
                                        <button
                                            key={`${segment.task.id}-${segment.startCol}`}
                                            type="button"
                                            title={segment.task.title}
                                            aria-label={`Открыть задачу «${segment.task.title}»`}
                                            onClick={() => onOpenTask(segment.task)}
                                            className={cn(
                                                'pointer-events-auto absolute block h-5 truncate rounded-md border border-primary/20 bg-primary/10 px-2 text-left text-xs font-medium leading-5 text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                                segment.continuesBefore
                                                    ? 'rounded-l-none border-l-0'
                                                    : 'rounded-l-md',
                                                segment.continuesAfter
                                                    ? 'rounded-r-none border-r-0'
                                                    : 'rounded-r-md'
                                            )}
                                            style={{
                                                left: `calc(${(segment.startCol / 7) * 100}% + 2px)`,
                                                width: `calc(${(span / 7) * 100}% - 4px)`,
                                                top: WEEK_HEADER_HEIGHT + segment.lane * LANE_HEIGHT,
                                            }}
                                        >
                                            {segment.task.title}
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
