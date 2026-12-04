'use client'

import { useRef, useState } from 'react'
import {
    daysBetween,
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
import { layoutWeek, resizeTaskEndDate, resizeTaskStartDate, type WeekSegment } from './calendar-layout'

const WEEK_HEADER_HEIGHT = 30
const LANE_HEIGHT = 24
const MIN_ROW_HEIGHT = 96
/** Смещение курсора (px), после которого жест считается перетаскиванием. */
const DRAG_THRESHOLD = 4

/**
 * Цвета отрезка задачи по её приоритету.
 * Зелёный — исходный цвет задачи (как до появления приоритета).
 */
const PRIORITY_TONE: Record<TaskPriorityColor, string> = {
    red: 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-400',
    yellow: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-400',
    green: 'border-primary/20 bg-primary/10 text-primary',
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
    startY: number
    rowEl: HTMLElement
    /** День под курсором в момент начала перетаскивания. */
    originDay: string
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

/**
 * Определяет календарный день под курсором по всей сетке (включая другие недели).
 * Если по вертикали строку определить нельзя, используется исходная строка.
 */
function getDayUnderPointer(
    rowEl: HTMLElement,
    clientX: number,
    clientY: number
): string | null {
    const root = rowEl.closest('[data-calendar-grid]') ?? rowEl.parentElement
    const rows = root
        ? Array.from(root.querySelectorAll<HTMLElement>('[data-week-row]'))
        : [rowEl]
    if (rows.length === 0) return null

    const first = rows[0]
    const last = rows[rows.length - 1]

    let target = rows.find((row) => {
        const rect = row.getBoundingClientRect()
        return (
            Number.isFinite(rect.top) &&
            Number.isFinite(rect.bottom) &&
            clientY >= rect.top &&
            clientY <= rect.bottom
        )
    })

    if (!target) {
        const firstRect = first?.getBoundingClientRect()
        const lastRect = last?.getBoundingClientRect()
        if (first && firstRect && Number.isFinite(firstRect.top) && clientY < firstRect.top) {
            target = first
        } else if (
            last &&
            lastRect &&
            Number.isFinite(lastRect.bottom) &&
            clientY > lastRect.bottom
        ) {
            target = last
        } else {
            target = rowEl
        }
    }

    const rect = target.getBoundingClientRect()
    const colWidth = rect.width / WEEKDAY_LABELS.length
    if (!(colWidth > 0)) return null

    const colIndex = clamp(
        Math.floor((clientX - rect.left) / colWidth),
        0,
        WEEKDAY_LABELS.length - 1
    )
    const dayEls = target.querySelectorAll<HTMLElement>('[data-day]')
    return dayEls[colIndex]?.getAttribute('data-day') ?? null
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
    const [moveOffset, setMoveOffset] = useState({ x: 0, y: 0 })
    const [resizePreview, setResizePreview] = useState<{
        startDate: string
        endDate: string
    } | null>(null)
    const { task } = segment

    function beginDrag(mode: DragMode) {
        return (event: React.PointerEvent<HTMLElement>) => {
            if (event.button !== 0) return
            const rowEl = event.currentTarget.closest<HTMLElement>('[data-week-row]')
            if (!rowEl) return
            const originDay =
                getDayUnderPointer(rowEl, event.clientX, event.clientY) ?? task.startDate
            dragRef.current = {
                mode,
                startX: event.clientX,
                startY: event.clientY,
                rowEl,
                originDay,
            }
            suppressClickRef.current = false
            setMoveOffset({ x: 0, y: 0 })
            setResizePreview(null)
            setIsDragging(true)
            event.currentTarget.setPointerCapture?.(event.pointerId)
        }
    }

    function handlePointerMove(event: React.PointerEvent<HTMLElement>) {
        const drag = dragRef.current
        if (!drag) return

        if (drag.mode === 'move') {
            // Карточка «летит» за курсором.
            setMoveOffset({
                x: event.clientX - drag.startX,
                y: event.clientY - drag.startY,
            })
            return
        }

        // Растягивание края: диапазон скачет по дням вслед за курсором.
        const targetDay = getDayUnderPointer(drag.rowEl, event.clientX, event.clientY)
        if (!targetDay) return
        setResizePreview(
            drag.mode === 'start'
                ? resizeTaskStartDate(task.startDate, task.endDate, targetDay)
                : resizeTaskEndDate(task.startDate, task.endDate, targetDay)
        )
    }

    function resetDrag() {
        dragRef.current = null
        setIsDragging(false)
        setMoveOffset({ x: 0, y: 0 })
        setResizePreview(null)
    }

    function finishDrag(event: React.PointerEvent<HTMLElement>) {
        const drag = dragRef.current
        if (!drag) return

        const moved =
            Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >
            DRAG_THRESHOLD
        const targetDay = getDayUnderPointer(drag.rowEl, event.clientX, event.clientY)
        resetDrag()

        // Любое перетаскивание (даже без смены даты) не должно открывать карточку.
        if (moved) suppressClickRef.current = true
        if (!targetDay) return

        if (drag.mode === 'move') {
            const deltaDays = daysBetween(targetDay, drag.originDay)
            if (deltaDays !== 0 && onMoveTask) {
                onMoveTask(task, deltaDays)
            }
            return
        }

        if (!onResizeTask) return
        const final =
            drag.mode === 'start'
                ? resizeTaskStartDate(task.startDate, task.endDate, targetDay)
                : resizeTaskEndDate(task.startDate, task.endDate, targetDay)
        if (final.startDate !== task.startDate || final.endDate !== task.endDate) {
            onResizeTask(task, drag.mode, targetDay)
        }
    }

    function handleOpen() {
        if (suppressClickRef.current) {
            suppressClickRef.current = false
            return
        }
        onOpenTask(task)
    }

    // Во время растягивания показываем предварительный диапазон по дням.
    const weekStart = week[0] ?? ''
    const weekEnd = week[week.length - 1] ?? ''
    const previewStart = resizePreview?.startDate
    const previewEnd = resizePreview?.endDate
    const startCol = previewStart
        ? previewStart < weekStart
            ? 0
            : week.indexOf(previewStart) >= 0
              ? week.indexOf(previewStart)
              : segment.startCol
        : segment.startCol
    const endCol = previewEnd
        ? previewEnd > weekEnd
            ? week.length - 1
            : week.indexOf(previewEnd) >= 0
              ? week.indexOf(previewEnd)
              : segment.endCol
        : segment.endCol
    const span = Math.max(1, endCol - startCol + 1)
    const continuesBefore = resizePreview
        ? Boolean(previewStart && previewStart < weekStart)
        : segment.continuesBefore
    const continuesAfter = resizePreview
        ? Boolean(previewEnd && previewEnd > weekEnd)
        : segment.continuesAfter

    return (
        <div
            data-task-id={task.id}
            data-priority={priority}
            data-color={color}
            className={cn(
                'pointer-events-auto absolute flex h-5 items-center rounded-md border px-2 text-left text-xs font-medium leading-5',
                PRIORITY_TONE[color],
                continuesBefore ? 'rounded-l-none border-l-0' : 'rounded-l-md',
                continuesAfter ? 'rounded-r-none border-r-0' : 'rounded-r-md',
                isDragging ? 'z-30 shadow-lg' : 'transition-transform duration-150'
            )}
            style={{
                left: `calc(${(startCol / 7) * 100}% + 2px)`,
                width: `calc(${(span / 7) * 100}% - 4px)`,
                top: WEEK_HEADER_HEIGHT + segment.lane * LANE_HEIGHT,
                transform: `translate(${moveOffset.x}px, ${moveOffset.y}px)`,
            }}
        >
            <button
                type="button"
                aria-label={`Открыть задачу «${task.title}»`}
                onClick={handleOpen}
                onPointerDown={beginDrag('move')}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={resetDrag}
                className="absolute inset-0 cursor-grab rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
            />
            <span className="pointer-events-none relative z-10 truncate" title={task.title}>
                {task.title}
            </span>
            <span
                role="button"
                aria-label={`Изменить дату начала задачи «${task.title}»`}
                onPointerDown={beginDrag('start')}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={resetDrag}
                className="absolute left-0 top-0 z-20 h-full w-1.5 cursor-ew-resize rounded-l-md bg-foreground/20 opacity-0 transition-opacity hover:opacity-100"
            />
            <span
                role="button"
                aria-label={`Изменить дату окончания задачи «${task.title}»`}
                onPointerDown={beginDrag('end')}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={resetDrag}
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
            <div
                data-calendar-grid
                className="min-w-[640px] overflow-hidden rounded-2xl border bg-card text-card-foreground"
            >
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
