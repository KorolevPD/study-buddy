'use client'

import { useRef, useState } from 'react'
import {
    daysBetween,
    formatDateLabel,
    getDayOfMonth,
    getMonthGrid,
    getTaskPriority,
    isDateInMonth,
    WEEKDAY_LABELS,
    type CalendarTask,
    type TaskPriorityColor,
} from '@workspace/lib'
import { Badge } from '@workspace/ui/components/badge'
import { Button } from '@workspace/ui/components/button'
import { Card } from '@workspace/ui/components/card'
import { cn } from '@workspace/ui/lib/utils'
import {
    formatTaskCount,
    getTasksForDay,
    MAX_VISIBLE_DAY_TASKS,
    resizeTaskEndDate,
    resizeTaskStartDate,
    type TaskDateRange,
} from './calendar-layout'

/** Смещение курсора (px), после которого жест считается перетаскиванием. */
const DRAG_THRESHOLD = 4

/**
 * Цвета карточки задачи по её приоритету.
 * Выражены через семантические токены: красный — `destructive`,
 * жёлтый — `chart-1`, зелёный — `primary`.
 */
const PRIORITY_TONE: Record<TaskPriorityColor, string> = {
    red: 'border-destructive/40 bg-destructive/15 text-destructive',
    yellow: 'border-chart-1/60 bg-chart-1/20 text-foreground',
    green: 'border-primary/20 bg-primary/10 text-primary',
}

/** Цвет точки-индикатора на мобильном. */
const DOT_TONE: Record<TaskPriorityColor, string> = {
    red: 'bg-destructive',
    yellow: 'bg-chart-1',
    green: 'bg-primary',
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
    /** Выбранный день — подсвечивается в сетке (нужно на мобильном). */
    selectedDate?: string
    /** Клик по ячейке дня (или по счётчику задач). */
    onDayClick: (iso: string) => void
    /** Клик по карточке задачи внутри дня. */
    onTaskClick: (task: CalendarTask, iso: string) => void
    /** Быстрое создание задачи кнопкой «+» при наведении. */
    onAddTask: (iso: string) => void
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
    /** Исходные даты задачи до начала растягивания. */
    originalStartDate: string
    originalEndDate: string
}

interface DayTaskChipProps {
    /** Задача с учётом предпросмотра — источник дат для отрисовки. */
    task: CalendarTask
    /** Задача без учёта предпросмотра — источник исходных дат для действий. */
    baseTask: CalendarTask
    /** День, в чьей ячейке нарисована карточка. */
    iso: string
    priority: number
    color: TaskPriorityColor
    onTaskClick: (task: CalendarTask, iso: string) => void
    onMoveTask?: (task: CalendarTask, deltaDays: number) => void
    onResizeTask?: (task: CalendarTask, edge: TaskResizeEdge, date: string) => void
    /** Предпросмотр диапазона во время растягивания (или `null` — сброс). */
    onResizePreview: (dates: TaskDateRange | null) => void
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

    const colIndex = Math.min(
        Math.max(Math.floor((clientX - rect.left) / colWidth), 0),
        WEEKDAY_LABELS.length - 1
    )
    const dayEls = target.querySelectorAll<HTMLElement>('[data-day]')
    return dayEls[colIndex]?.getAttribute('data-day') ?? null
}

/**
 * Компактная карточка задачи внутри ячейки дня.
 * Поддерживает перетаскивание (сдвиг на дни) и растягивание краёв.
 */
function DayTaskChip({
    task,
    baseTask,
    iso,
    priority,
    color,
    onTaskClick,
    onMoveTask,
    onResizeTask,
    onResizePreview,
}: DayTaskChipProps) {
    const dragRef = useRef<DragState | null>(null)
    const suppressClickRef = useRef(false)
    const [isDragging, setIsDragging] = useState(false)
    const [moveOffset, setMoveOffset] = useState({ x: 0, y: 0 })

    const isStart = task.startDate === iso
    const isEnd = task.endDate === iso

    function beginDrag(mode: DragMode) {
        return (event: React.PointerEvent<HTMLElement>) => {
            if (event.button !== 0) return
            event.stopPropagation()
            const rowEl = event.currentTarget.closest<HTMLElement>('[data-week-row]')
            if (!rowEl) return
            const originDay =
                getDayUnderPointer(rowEl, event.clientX, event.clientY) ?? iso
            dragRef.current = {
                mode,
                startX: event.clientX,
                startY: event.clientY,
                rowEl,
                originDay,
                originalStartDate: baseTask.startDate,
                originalEndDate: baseTask.endDate,
            }
            suppressClickRef.current = false
            setMoveOffset({ x: 0, y: 0 })
            setIsDragging(true)
            event.currentTarget.setPointerCapture?.(event.pointerId)
        }
    }

    function handlePointerMove(event: React.PointerEvent<HTMLElement>) {
        const drag = dragRef.current
        if (!drag) return
        event.stopPropagation()

        if (drag.mode === 'move') {
            // Карточка «летит» за курсором.
            setMoveOffset({
                x: event.clientX - drag.startX,
                y: event.clientY - drag.startY,
            })
            return
        }

        const targetDay = getDayUnderPointer(drag.rowEl, event.clientX, event.clientY)
        if (!targetDay) return
        onResizePreview(
            drag.mode === 'start'
                ? resizeTaskStartDate(drag.originalStartDate, drag.originalEndDate, targetDay)
                : resizeTaskEndDate(drag.originalStartDate, drag.originalEndDate, targetDay)
        )
    }

    function resetDrag() {
        dragRef.current = null
        setIsDragging(false)
        setMoveOffset({ x: 0, y: 0 })
        onResizePreview(null)
    }

    function finishDrag(event: React.PointerEvent<HTMLElement>) {
        const drag = dragRef.current
        if (!drag) return
        event.stopPropagation()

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
                onMoveTask(baseTask, deltaDays)
            }
            return
        }

        if (!onResizeTask) return
        const final =
            drag.mode === 'start'
                ? resizeTaskStartDate(drag.originalStartDate, drag.originalEndDate, targetDay)
                : resizeTaskEndDate(drag.originalStartDate, drag.originalEndDate, targetDay)
        if (
            final.startDate !== drag.originalStartDate ||
            final.endDate !== drag.originalEndDate
        ) {
            onResizeTask(baseTask, drag.mode, targetDay)
        }
    }

    function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
        event.stopPropagation()
        if (suppressClickRef.current) {
            suppressClickRef.current = false
            return
        }
        onTaskClick(baseTask, iso)
    }

    return (
        <div
            data-task-id={task.id}
            data-task-day={iso}
            data-priority={priority}
            data-color={color}
            className={cn('relative', isDragging && 'z-30')}
            style={{ transform: `translate(${moveOffset.x}px, ${moveOffset.y}px)` }}
        >
            <button
                type="button"
                aria-label={`Открыть задачу «${task.title}»`}
                title={task.title}
                onClick={handleClick}
                onPointerDown={beginDrag('move')}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={resetDrag}
                className={cn(
                    'flex w-full items-center truncate rounded-md border px-1.5 py-0.5 text-left text-xs font-medium leading-5',
                    PRIORITY_TONE[color],
                    isDragging ? 'cursor-grabbing shadow-lg' : 'cursor-grab'
                )}
            >
                <span className="truncate">{task.title}</span>
            </button>

            {isStart ? (
                <span
                    role="button"
                    aria-label={`Изменить дату начала задачи «${task.title}»`}
                    onPointerDown={beginDrag('start')}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishDrag}
                    onPointerCancel={resetDrag}
                    onClick={(event) => event.stopPropagation()}
                    className="absolute inset-y-0 left-0 z-10 w-1.5 cursor-ew-resize rounded-l-md bg-foreground/20 opacity-0 transition-opacity hover:opacity-100"
                />
            ) : null}

            {isEnd ? (
                <span
                    role="button"
                    aria-label={`Изменить дату окончания задачи «${task.title}»`}
                    onPointerDown={beginDrag('end')}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishDrag}
                    onPointerCancel={resetDrag}
                    onClick={(event) => event.stopPropagation()}
                    className="absolute inset-y-0 right-0 z-10 w-1.5 cursor-ew-resize rounded-r-md bg-foreground/20 opacity-0 transition-opacity hover:opacity-100"
                />
            ) : null}
        </div>
    )
}

/**
 * Сетка месяца Пн–Вс.
 *
 * Десктоп: в ячейке дня видно до трёх задач, при большем числе — счётчик.
 * Мобильный: в ячейке только число и точки-индикаторы (или бейдж `4+`).
 */
export function CalendarGrid({
    year,
    month,
    todayIso,
    tasks,
    selectedDate,
    onDayClick,
    onTaskClick,
    onAddTask,
    onMoveTask,
    onResizeTask,
}: CalendarGridProps) {
    const grid = getMonthGrid(year, month)

    // Предпросмотр диапазона вынесен на уровень сетки, чтобы растягивание
    // на соседние недели отображалось во всех ячейках одновременно.
    const [resizePreview, setResizePreview] = useState<
        | { taskId: string; startDate: string; endDate: string }
        | null
    >(null)

    const displayTasks = resizePreview
        ? tasks.map((task) =>
              task.id === resizePreview.taskId
                  ? { ...task, startDate: resizePreview.startDate, endDate: resizePreview.endDate }
                  : task
          )
        : tasks

    const baseTaskById = new Map(tasks.map((task) => [task.id, task]))

    return (
        <Card data-calendar-grid className="overflow-hidden [--card-spacing:0px]">
            <div className="grid grid-cols-7 border-b bg-muted/40">
                {WEEKDAY_LABELS.map((label) => (
                    <div
                        key={label}
                        className="px-1 py-1.5 text-center text-xs font-medium text-muted-foreground"
                    >
                        {label}
                    </div>
                ))}
            </div>

            {grid.weeks.map((week) => (
                <div
                    key={week[0]}
                    data-week-row
                    className="grid grid-cols-7 border-b last:border-b-0"
                >
                    {week.map((iso) => {
                        const outside = !isDateInMonth(iso, year, month)
                        const today = iso === todayIso
                        const selected = iso === selectedDate
                        const dayTasks = getTasksForDay(displayTasks, iso)
                        const overflow = dayTasks.length > MAX_VISIBLE_DAY_TASKS

                        return (
                            <div
                                key={iso}
                                data-day={iso}
                                data-outside-month={outside ? 'true' : undefined}
                                data-today={today ? 'true' : undefined}
                                data-selected={selected ? 'true' : undefined}
                                role="button"
                                tabIndex={0}
                                aria-label={`${formatDateLabel(iso)}: ${dayTasks.length} задач`}
                                onClick={() => onDayClick(iso)}
                                onKeyDown={(event) => {
                                    // Не перехватываем Enter/Space у вложенных кнопок.
                                    if (event.target !== event.currentTarget) return
                                    if (event.key === 'Enter' || event.key === ' ') {
                                        event.preventDefault()
                                        onDayClick(iso)
                                    }
                                }}
                                className={cn(
                                    'group relative flex min-h-16 cursor-pointer flex-col gap-1 border-r p-1 last:border-r-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-28 md:p-1.5',
                                    outside && 'bg-muted/30 text-muted-foreground',
                                    today && 'bg-accent/50',
                                    selected && 'ring-2 ring-inset ring-primary/60'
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
                                        className="hidden opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 md:inline-flex"
                                        onClick={(event) => {
                                            event.stopPropagation()
                                            onAddTask(iso)
                                        }}
                                    >
                                        +
                                    </Button>
                                </div>

                                {/* Мобильный: точки-индикаторы или бейдж 4+. */}
                                <div
                                    data-mobile-indicators
                                    className="flex flex-wrap items-center gap-1 md:hidden"
                                >
                                    {overflow ? (
                                        <Badge
                                            variant="secondary"
                                            aria-label={`${dayTasks.length} задач`}
                                        >
                                            4+
                                        </Badge>
                                    ) : (
                                        dayTasks.map((task) => {
                                            const { color } = getTaskPriority(
                                                task.startDate,
                                                task.endDate,
                                                todayIso
                                            )
                                            return (
                                                <span
                                                    key={task.id}
                                                    data-indicator
                                                    aria-hidden="true"
                                                    className={cn(
                                                        'size-1.5 rounded-full',
                                                        DOT_TONE[color]
                                                    )}
                                                />
                                            )
                                        })
                                    )}
                                </div>

                                {/* Десктоп: до трёх задач или компактный счётчик. */}
                                <div className="hidden min-h-0 flex-col gap-1 md:flex">
                                    {overflow ? (
                                        <button
                                            type="button"
                                            onClick={(event) => {
                                                event.stopPropagation()
                                                onDayClick(iso)
                                            }}
                                            className="flex items-center justify-start rounded-md border border-dashed px-1.5 py-0.5 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
                                        >
                                            {formatTaskCount(dayTasks.length)}
                                        </button>
                                    ) : (
                                        dayTasks.map((task) => {
                                            const baseTask = baseTaskById.get(task.id) ?? task
                                            const { priority, color } = getTaskPriority(
                                                task.startDate,
                                                task.endDate,
                                                todayIso
                                            )
                                            return (
                                                <DayTaskChip
                                                    key={`${task.id}-${iso}`}
                                                    task={task}
                                                    baseTask={baseTask}
                                                    iso={iso}
                                                    priority={priority}
                                                    color={color}
                                                    onTaskClick={onTaskClick}
                                                    onMoveTask={onMoveTask}
                                                    onResizeTask={onResizeTask}
                                                    onResizePreview={(dates) =>
                                                        setResizePreview(
                                                            dates
                                                                ? { taskId: baseTask.id, ...dates }
                                                                : null
                                                        )
                                                    }
                                                />
                                            )
                                        })
                                    )}
                                </div>
                            </div>
                        )
                    })}
                </div>
            ))}
        </Card>
    )
}
