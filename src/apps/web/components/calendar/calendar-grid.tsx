'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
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
import { WINDOW_SURFACE_CLASS, WindowGlow } from '../common/window-glow'
import {
    getTasksForDay,
    layoutWeek,
    resizeTaskEndDate,
    resizeTaskStartDate,
    type TaskDateRange,
    type WeekSegment,
} from './calendar-layout'
import {
    PRIORITY_SEGMENT_TONE as PRIORITY_TONE,
    PRIORITY_SOLID_TONE as DOT_TONE,
} from './priority-tone'

/**
 * Высота шапки дня над дорожками задач (номер дня и кнопка «+») на десктопе.
 * Должна вмещать увеличенный номер дня (`md:size-7`) с отступами ячейки.
 */
const WEEK_HEADER_HEIGHT = 44
/** Высота одной дорожки с карточкой задачи на десктопе (>= 36px по Issue #83). */
const LANE_HEIGHT = 36
/** Минимальная высота недели на десктопе (>= 128px по Issue #83). */
const MIN_ROW_HEIGHT = 128
/**
 * Высота строки заголовков дней недели на десктопе: `text-sm` (20px)
 * и `py-2` (16px).
 */
const WEEKDAY_HEADER_HEIGHT = 36
/**
 * Минимальная доля высоты видимой области, которую сетка месяца занимает
 * на десктопе. Целевая доля — 75% (с запасом к требованию «не менее 70%»).
 */
const DESKTOP_GRID_VIEWPORT_PERCENT = 75
/** Смещение курсора (px), после которого жест считается перетаскиванием. */
const DRAG_THRESHOLD = 4

/**
 * Цвета отрезка задачи по её приоритету и точки-индикатора берутся из
 * единой палитры `priority-tone`, чтобы совпадать с дашбордом.
 */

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

interface TaskSegmentProps {
    segment: WeekSegment
    /** Задача без учёта предпросмотра — источник актуальных исходных дат. */
    baseTask: CalendarTask
    /** День, с которого начинается отрезок в этой неделе. */
    anchorIso: string
    /** Приоритет и цвет задачи, вычисленные от текущей даты. */
    priority: number
    color: TaskPriorityColor
    onTaskClick: (task: CalendarTask, iso: string) => void
    onMoveTask?: (task: CalendarTask, deltaDays: number) => void
    onResizeTask?: (task: CalendarTask, edge: TaskResizeEdge, date: string) => void
    /** Предпросмотр диапазона во время растягивания (или `null` — сброс). */
    onResizePreview: (dates: TaskDateRange | null) => void
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max)
}

/**
 * Определяет календарный день под курсором по всей сетке (включая другие недели).
 * Если по вертикали строку определить нельзя, используется исходная строка.
 */
function getDayUnderPointer(rowEl: HTMLElement, clientX: number, clientY: number): string | null {
    const root = rowEl.closest('[data-calendar-grid]') ?? rowEl.parentElement
    const rows = root ? Array.from(root.querySelectorAll<HTMLElement>('[data-week-row]')) : [rowEl]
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
    baseTask,
    anchorIso,
    priority,
    color,
    onTaskClick,
    onMoveTask,
    onResizeTask,
    onResizePreview,
}: TaskSegmentProps) {
    const dragRef = useRef<DragState | null>(null)
    const suppressClickRef = useRef(false)
    const [isDragging, setIsDragging] = useState(false)
    const [moveOffset, setMoveOffset] = useState({ x: 0, y: 0 })

    function beginDrag(mode: DragMode) {
        return (event: React.PointerEvent<HTMLElement>) => {
            if (event.button !== 0) return
            event.stopPropagation()
            const rowEl = event.currentTarget.closest<HTMLElement>('[data-week-row]')
            if (!rowEl) return
            const originDay = getDayUnderPointer(rowEl, event.clientX, event.clientY) ?? anchorIso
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

        // Растягивание края: диапазон скачет по дням вслед за курсором.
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
            Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > DRAG_THRESHOLD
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
        if (final.startDate !== drag.originalStartDate || final.endDate !== drag.originalEndDate) {
            onResizeTask(baseTask, drag.mode, targetDay)
        }
    }

    function handleOpen(event: React.MouseEvent<HTMLButtonElement>) {
        event.stopPropagation()
        if (suppressClickRef.current) {
            suppressClickRef.current = false
            return
        }
        const rowEl = event.currentTarget.closest<HTMLElement>('[data-week-row]')
        const clickedDay = rowEl ? getDayUnderPointer(rowEl, event.clientX, event.clientY) : null
        onTaskClick(baseTask, clickedDay ?? anchorIso)
    }

    const span = Math.max(1, segment.endCol - segment.startCol + 1)

    return (
        <div
            data-task-id={baseTask.id}
            data-lane={segment.lane}
            data-segment-start={segment.startCol}
            data-segment-end={segment.endCol}
            data-priority={priority}
            data-color={color}
            className={cn(
                'pointer-events-auto absolute flex h-7 items-center rounded-md border px-2 text-left text-sm leading-7 font-medium',
                PRIORITY_TONE[color],
                segment.continuesBefore ? 'rounded-l-none border-l-0' : 'rounded-l-md',
                segment.continuesAfter ? 'rounded-r-none border-r-0' : 'rounded-r-md',
                isDragging ? 'z-30 shadow-lg' : 'transition-transform duration-150'
            )}
            style={{
                left: `calc(${(segment.startCol / 7) * 100}% + 2px)`,
                width: `calc(${(span / 7) * 100}% - 4px)`,
                top: WEEK_HEADER_HEIGHT + segment.lane * LANE_HEIGHT,
                transform: `translate(${moveOffset.x}px, ${moveOffset.y}px)`,
            }}
        >
            <button
                type="button"
                aria-label={`${
                    baseTask.groupId ? 'Открыть групповое задание' : 'Открыть задачу'
                } «${baseTask.title}»`}
                onClick={handleOpen}
                onPointerDown={beginDrag('move')}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={resetDrag}
                className="absolute inset-0 cursor-grab rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing"
            />
            <span className="pointer-events-none relative z-10 flex min-w-0 items-center gap-1">
                {baseTask.groupId ? (
                    <span
                        aria-hidden="true"
                        title="Групповое задание"
                        className="shrink-0 rounded-sm bg-foreground/15 px-1 text-[10px] leading-4 font-semibold"
                    >
                        Г
                    </span>
                ) : null}
                <span className="truncate" title={baseTask.title}>
                    {baseTask.title}
                </span>
                {baseTask.points && baseTask.points > 0 ? (
                    <span
                        data-testid="calendar-task-points"
                        title={`Поинтов за задание: ${baseTask.points}`}
                        className="shrink-0 rounded-sm bg-background/60 px-1 text-[10px] leading-4 font-semibold"
                    >
                        {baseTask.points}
                    </span>
                ) : null}
            </span>

            {/*
             * Края рендерим всегда, даже если отрезок продолжается на соседней
             * неделе: элемент не должен размонтироваться во время растягивания,
             * иначе потеряется pointer capture и жест оборвётся.
             */}
            <span
                role="button"
                aria-label={`Изменить дату начала задачи «${baseTask.title}»`}
                onPointerDown={beginDrag('start')}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={resetDrag}
                className="group/edge absolute top-0 left-0 z-20 h-full w-[25px] max-w-[35%] cursor-ew-resize"

            >
                <span
                    aria-hidden="true"
                    data-resize-indicator
                    className="pointer-events-none absolute inset-y-0 left-0 w-2 rounded-l-md bg-foreground/20 opacity-0 transition-opacity group-hover/edge:opacity-100"
                />
            </span>

            <span
                role="button"
                aria-label={`Изменить дату окончания задачи «${baseTask.title}»`}
                onPointerDown={beginDrag('end')}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={resetDrag}
                className="group/edge absolute top-0 right-0 z-20 h-full w-[25px] max-w-[35%] cursor-ew-resize"

            >
                <span
                    aria-hidden="true"
                    data-resize-indicator
                    className="pointer-events-none absolute inset-y-0 right-0 w-2 rounded-r-md bg-foreground/20 opacity-0 transition-opacity group-hover/edge:opacity-100"
                />
            </span>
        </div>
    )
}

/**
 * Сетка месяца Пн–Вс.
 *
 * Десктоп: многодневная задача рисуется единым отрезком на весь диапазон
 * внутри недели; пересекающиеся задачи раскладываются по дорожкам.
 * Мобильный: в ячейке только число и точки-индикаторы (или бейдж `4+`),
 * а задачи выбранного дня показывает список под календарём.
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
    // на соседние недели отображалось во всех неделях одновременно.
    const [resizePreview, setResizePreview] = useState<{
        taskId: string
        startDate: string
        endDate: string
    } | null>(null)
    const [laneOverridesByWeek, setLaneOverridesByWeek] = useState<
        Map<string, Map<string, number>>
    >(() => new Map())
    /** Дорожки, зафиксированные после растягивания, чтобы задача не прыгала обратно. */
    const previewLanesRef = useRef<Map<string, Map<string, number>> | null>(null)
    /** Текущая дорожка растягиваемой задачи в каждой неделе. */
    const resizeLaneByWeekRef = useRef<Map<string, number>>(new Map())
    const resizeTaskIdRef = useRef<string | null>(null)
    const taskIdsRef = useRef<Set<string> | null>(null)

    const viewKey = `${year}-${month}`
    const previousViewKeyRef = useRef(viewKey)
    useEffect(() => {
        if (previousViewKeyRef.current === viewKey) return
        previousViewKeyRef.current = viewKey
        setResizePreview(null)
        setLaneOverridesByWeek(new Map())
        previewLanesRef.current = null
        resizeLaneByWeekRef.current = new Map()
        resizeTaskIdRef.current = null
        taskIdsRef.current = null
    }, [viewKey])

    useEffect(() => {
        const currentIds = new Set(tasks.map((task) => task.id))
        const previousIds = taskIdsRef.current
        taskIdsRef.current = currentIds
        if (!previousIds) return

        // Удалённая карточка не должна оставлять пустую дорожку: сбрасываем
        // зафиксированные при растягивании дорожки, чтобы остальные задачи
        // перестроились компактно по приоритету.
        const hasRemovedTask = [...previousIds].some((id) => !currentIds.has(id))
        if (!hasRemovedTask) return

        setLaneOverridesByWeek(new Map())
        previewLanesRef.current = null
        resizeLaneByWeekRef.current = new Map()
        resizeTaskIdRef.current = null
        setResizePreview((current) =>
            current && !currentIds.has(current.taskId) ? null : current
        )
    }, [tasks])

    const displayTasks = resizePreview
        ? tasks.map((task) =>
              task.id === resizePreview.taskId
                  ? {
                        ...task,
                        startDate: resizePreview.startDate,
                        endDate: resizePreview.endDate,
                    }
                  : task
          )
        : tasks

    const baseTaskById = new Map(tasks.map((task) => [task.id, task]))

    const weekLayouts = grid.weeks.map((week) => {
        const weekStart = week[0] ?? ''
        const storedOverrides = laneOverridesByWeek.get(weekStart)
        const baseLayout = layoutWeek(
            week,
            tasks,
            todayIso,
            storedOverrides ? { laneOverrides: storedOverrides } : undefined
        )
        if (!resizePreview) return { week, layout: baseLayout, baseLayout }

        // Во время растягивания все остальные задачи остаются на своих
        // дорожках. Растягиваемая задача тоже сохраняет дорожку, пока не
        // столкнётся с другой задачей — тогда выбирается ближайшая свободная.
        const previewOverrides = new Map<string, number>()
        for (const segment of baseLayout.segments) {
            previewOverrides.set(segment.task.id, segment.lane)
        }
        const preferredLane =
            resizeLaneByWeekRef.current.get(weekStart) ??
            previewOverrides.get(resizePreview.taskId)
        if (preferredLane !== undefined) {
            previewOverrides.set(resizePreview.taskId, preferredLane)
        }
        const layout = layoutWeek(week, displayTasks, todayIso, {
            laneOverrides: previewOverrides,
            deferTaskId: resizePreview.taskId,
        })
        const activeSegment = layout.segments.find(
            (segment) => segment.task.id === resizePreview.taskId
        )
        if (activeSegment) {
            resizeLaneByWeekRef.current.set(weekStart, activeSegment.lane)
        }
        return { week, layout, baseLayout }
    })

    if (resizePreview) {
        const snapshot = new Map<string, Map<string, number>>()
        for (const { week, layout, baseLayout } of weekLayouts) {
            const active = [...layout.segments, ...baseLayout.segments].some(
                (segment) => segment.task.id === resizePreview.taskId
            )
            if (!active) continue
            snapshot.set(
                week[0] ?? '',
                new Map(layout.segments.map((segment) => [segment.task.id, segment.lane]))
            )
        }
        previewLanesRef.current = snapshot
    }

    function handleResizePreview(taskId: string, dates: TaskDateRange | null) {
        if (dates) {
            if (resizeTaskIdRef.current !== taskId) {
                resizeTaskIdRef.current = taskId
                resizeLaneByWeekRef.current = new Map()
                previewLanesRef.current = null
            }
            setResizePreview({ taskId, ...dates })
            return
        }

        setResizePreview(null)
        const snapshot = previewLanesRef.current
        if (snapshot && snapshot.size > 0) {
            setLaneOverridesByWeek((previous) => {
                const next = new Map(previous)
                for (const [weekStart, lanes] of snapshot) {
                    next.set(weekStart, new Map(lanes))
                }
                return next
            })
        }
        previewLanesRef.current = null
        resizeLaneByWeekRef.current = new Map()
        resizeTaskIdRef.current = null
    }

    return (
        <div className="relative">
            <WindowGlow />
            <Card
                data-calendar-grid
                className={cn('overflow-hidden [--card-spacing:0px]', WINDOW_SURFACE_CLASS)}
            >
                <div className="grid grid-cols-7 border-b bg-muted/40">
                {WEEKDAY_LABELS.map((label) => (
                    <div
                        key={label}
                        className="px-1 py-1.5 text-center text-xs font-medium text-muted-foreground md:py-2 md:text-sm"
                    >
                        {label}
                    </div>
                ))}
            </div>

            {weekLayouts.map(({ week, layout }) => {
                const { segments, laneCount } = layout
                const rowHeight = Math.max(
                    MIN_ROW_HEIGHT,
                    WEEK_HEADER_HEIGHT + Math.max(1, laneCount) * LANE_HEIGHT + 10
                )
                // На десктопе высота строки — не меньше рассчитанной под дорожки,
                // но сетка месяца в целом занимает не менее 75% высоты видимой
                // области экрана: недели делят её поровну с учётом заголовка дней.
                const rowStyle = {
                    '--week-row-height': `max(${rowHeight}px, calc((${DESKTOP_GRID_VIEWPORT_PERCENT}svh - ${WEEKDAY_HEADER_HEIGHT}px) / ${grid.weeks.length}))`,
                } as CSSProperties

                return (
                    <div
                        key={week[0]}
                        data-week-row
                        style={rowStyle}
                        className="relative min-h-16 border-b last:border-b-0 md:h-[var(--week-row-height)]"
                    >
                        <div className="grid h-full grid-cols-7">
                            {week.map((iso) => {
                                const outside = !isDateInMonth(iso, year, month)
                                const today = iso === todayIso
                                const selected = iso === selectedDate
                                const dayTasks = getTasksForDay(displayTasks, iso, todayIso)
                                const overflow = dayTasks.length >= 4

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
                                            'group relative flex h-full min-h-16 cursor-pointer flex-col gap-1 border-r p-1 last:border-r-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:p-2',
                                            outside &&
                                                'bg-muted/60 text-muted-foreground dark:bg-muted/30',
                                            today && 'bg-accent/50',
                                            selected && 'ring-2 ring-primary/60 ring-inset'
                                        )}
                                    >
                                        <div className="flex items-center justify-between gap-1">
                                            <span
                                                className={cn(
                                                    'flex size-6 items-center justify-center rounded-full text-xs md:size-7 md:text-sm',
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
                                                className="hidden opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 md:inline-flex"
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
                                    </div>
                                )
                            })}
                        </div>

                        {/* Десктоп: единые отрезки задач поверх ячеек недели. */}
                        <div className="pointer-events-none absolute inset-0 hidden md:block">
                            {segments.map((segment) => {
                                const baseTask = baseTaskById.get(segment.task.id)
                                if (!baseTask) return null
                                const { priority, color } = getTaskPriority(
                                    segment.task.startDate,
                                    segment.task.endDate,
                                    todayIso
                                )
                                return (
                                    <TaskSegment
                                        key={`${segment.task.id}-${week[0]}`}
                                        segment={segment}
                                        baseTask={baseTask}
                                        anchorIso={week[segment.startCol] ?? baseTask.startDate}
                                        priority={priority}
                                        color={color}
                                        onTaskClick={onTaskClick}
                                        onMoveTask={onMoveTask}
                                        onResizeTask={onResizeTask}
                                        onResizePreview={(dates) =>
                                            handleResizePreview(baseTask.id, dates)
                                        }
                                    />
                                )
                            })}
                        </div>
                    </div>
                )
            })}
            </Card>
        </div>
    )
}
