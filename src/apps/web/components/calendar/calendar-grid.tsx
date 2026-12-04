'use client'

import { useRef, useState } from 'react'
import {
    getDayOfMonth,
    getMonthGrid,
    getTaskPriority,
    isDateInMonth,
    WEEKDAY_LABELS,
    type CalendarTask,
    type TaskPriorityColor,
} from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import { cn } from '@workspace/ui/lib/utils'
import { layoutWeek, type WeekSegment } from './calendar-layout'

const WEEK_HEADER_HEIGHT = 30
const LANE_HEIGHT = 24
const MIN_ROW_HEIGHT = 96

/** Цвета отрезка задачи по её приоритету. */
const PRIORITY_TONE: Record<TaskPriorityColor, string> = {
    red: 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-400',
    yellow: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-400',
    green: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
}

export type TaskResizeEdge = 'start' | 'end'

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
    /** Перетаскивание задачи за тело: сдвиг на `deltaDays`. */
    onMoveTask?: (task: CalendarTask, deltaDays: number) => void
    /** Растягивание задачи за левый/правый край. */
    onResizeTask?: (task: CalendarTask, edge: TaskResizeEdge, date: string) => void
}

type DragMode = 'move' | 'start' | 'end'

interface DragState {
    mode: DragMode
    startX: number
    rowEl: HTMLElement
}

interface TaskSegmentProps {
    segment: WeekSegment
    /** Даты текущей недели для вычисления нового края при растягивании. */
    week: readonly string[]
    /** Приоритет и цвет задачи, вычисленные от текущей даты. */
    priority: number
    color: TaskPriorityColor
    onOpenTask: (task: CalendarTask) => void
    onMoveTask?: (task: CalendarTask, deltaDays: number) => void
    onResizeTask?: (task: CalendarTask, edge: TaskResizeEdge, date: string) => void
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max)
}

/** Один отрезок задачи внутри недели: перетаскивание, края для растягивания. */
function TaskSegment({
    segment,
    week,
    priority,
    color,
    onOpenTask,
    onMoveTask,
    onResizeTask,
}: TaskSegmentProps) {
    const dragRef = useRef<DragState | null>(null)
    const suppressClickRef = useRef(false)
    const [isDragging, setIsDragging] = useState(false)
    const { task } = segment

    function beginDrag(mode: DragMode) {
        return (event: React.PointerEvent<HTMLElement>) => {
            if (event.button !== 0) return
            const rowEl = event.currentTarget.closest<HTMLElement>('[data-week-row]')
            if (!rowEl) return
            dragRef.current = { mode, startX: event.clientX, rowEl }
            suppressClickRef.current = false
            setIsDragging(true)
            event.currentTarget.setPointerCapture?.(event.pointerId)
        }
    }

    function finishDrag(event: React.PointerEvent<HTMLElement>) {
        const drag = dragRef.current
        if (!drag) return
        dragRef.current = null
        setIsDragging(false)

        const rect = drag.rowEl.getBoundingClientRect()
        const colWidth = rect.width / WEEKDAY_LABELS.length
        if (colWidth <= 0) return

        if (drag.mode === 'move') {
            const deltaDays = Math.round((event.clientX - drag.startX) / colWidth)
            if (deltaDays !== 0 && onMoveTask) {
                suppressClickRef.current = true
                onMoveTask(task, deltaDays)
            }
            return
        }

        const colIndex = clamp(
            Math.floor((event.clientX - rect.left) / colWidth),
            0,
            WEEKDAY_LABELS.length - 1
        )
        const targetDate = week[colIndex]
        if (!targetDate || !onResizeTask) return

        const currentDate = drag.mode === 'start' ? task.startDate : task.endDate
        if (targetDate !== currentDate) {
            suppressClickRef.current = true
            onResizeTask(task, drag.mode, targetDate)
        }
    }

    function handleOpen() {
        if (suppressClickRef.current) {
            suppressClickRef.current = false
            return
        }
        onOpenTask(task)
    }

    const span = segment.endCol - segment.startCol + 1

    return (
        <div
            data-task-id={task.id}
            data-priority={priority}
            data-color={color}
            className={cn(
                'pointer-events-auto absolute flex h-5 items-center rounded-md border px-2 text-left text-xs font-medium leading-5 transition-colors',
                PRIORITY_TONE[color],
                segment.continuesBefore ? 'rounded-l-none border-l-0' : 'rounded-l-md',
                segment.continuesAfter ? 'rounded-r-none border-r-0' : 'rounded-r-md',
                isDragging && 'opacity-80 ring-2 ring-ring'
            )}
            style={{
                left: `calc(${(segment.startCol / 7) * 100}% + 2px)`,
                width: `calc(${(span / 7) * 100}% - 4px)`,
                top: WEEK_HEADER_HEIGHT + segment.lane * LANE_HEIGHT,
            }}
        >
            <button
                type="button"
                aria-label={`Открыть задачу «${task.title}»`}
                onClick={handleOpen}
                onPointerDown={beginDrag('move')}
                onPointerUp={finishDrag}
                className="absolute inset-0 cursor-grab rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
            />
            <span className="pointer-events-none relative z-10 truncate" title={task.title}>
                {task.title}
            </span>
            <span
                role="button"
                aria-label={`Изменить дату начала задачи «${task.title}»`}
                onPointerDown={beginDrag('start')}
                onPointerUp={finishDrag}
                className="absolute left-0 top-0 z-20 h-full w-1.5 cursor-ew-resize rounded-l-md bg-foreground/20 opacity-0 transition-opacity hover:opacity-100"
            />
            <span
                role="button"
                aria-label={`Изменить дату окончания задачи «${task.title}»`}
                onPointerDown={beginDrag('end')}
                onPointerUp={finishDrag}
                className="absolute right-0 top-0 z-20 h-full w-1.5 cursor-ew-resize rounded-r-md bg-foreground/20 opacity-0 transition-opacity hover:opacity-100"
            />
        </div>
    )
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
    onMoveTask,
    onResizeTask,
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
                            data-week-row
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
                                    const { priority, color } = getTaskPriority(
                                        segment.task.startDate,
                                        segment.task.endDate,
                                        todayIso
                                    )
                                    return (
                                        <TaskSegment
                                            key={`${segment.task.id}-${segment.startCol}`}
                                            segment={segment}
                                            week={week}
                                            priority={priority}
                                            color={color}
                                            onOpenTask={onOpenTask}
                                            onMoveTask={onMoveTask}
                                            onResizeTask={onResizeTask}
                                        />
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
