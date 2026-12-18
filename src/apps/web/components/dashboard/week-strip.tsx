'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatDateLabel, getDayOfMonth, WEEKDAY_LABELS, type CalendarTask } from '@workspace/lib'
import { cn } from '@workspace/ui/lib/utils'
import { useIsDesktop } from '@/lib/use-media-query'
import { WINDOW_SURFACE_CLASS, WindowGlow } from '../common/window-glow'
import { DayDialog } from '../calendar/day-dialog'
import { formatTaskCount, getTasksForDay } from '../calendar/calendar-layout'
import { TaskModal } from '../calendar/task-modal'
import { DayTasksPanel } from './day-tasks-panel'
import type { WeekDayCount } from './dashboard-stats'

interface WeekStripProps {
    days: readonly WeekDayCount[]
    /** Задачи пользователя за текущую неделю (и за её пределами — фильтруются по дню). */
    tasks: readonly CalendarTask[]
    /** Сегодняшняя дата пользователя, `YYYY-MM-DD`. */
    todayIso: string
    /** Показывать ли переключатель «Для всей группы» в форме. */
    canCreateGroup?: boolean
    /** Может ли пользователь выбрать любую группу (Issue #81). */
    canChooseGroup?: boolean
    /** Может ли пользователь назначать поинты (Issue #81). */
    canManagePoints?: boolean
    /** Список всех учебных групп для выбора TEACHER/ADMIN (Issue #81). */
    groups?: readonly { id: string; name: string }[]
}

/**
 * Компактная полоса из семи дней текущей недели (Пн–Вс).
 *
 * Сегодняшний день постоянно выделен лаймовым акцентом (`--primary`).
 * Все дни интерактивны: на десктопе клик выбирает день и показывает список
 * задач под полосой недели, на мобильном открывает модальное окно выбранного
 * дня. В пустом дне по центру ячейки выводится «+Добавить задачу» (на
 * мобильном — «+»).
 */
export function WeekStrip({
    days,
    tasks,
    todayIso,
    canCreateGroup = false,
    canChooseGroup = false,
    canManagePoints = false,
    groups = [],
}: WeekStripProps) {
    const router = useRouter()
    const isDesktop = useIsDesktop()
    const [currentTasks, setCurrentTasks] = useState<CalendarTask[]>(() => [...tasks])
    const [selectedDate, setSelectedDate] = useState<string | null>(null)
    const [dayDialogDate, setDayDialogDate] = useState<string | null>(null)
    const [taskModal, setTaskModal] = useState<CalendarTask | null>(null)

    useEffect(() => {
        setCurrentTasks([...tasks])
    }, [tasks])

    function applyTask(task: CalendarTask) {
        setCurrentTasks((previous) => {
            const withoutTask = previous.filter((item) => item.id !== task.id)
            return [...withoutTask, task]
        })
        router.refresh()
    }

    function removeTask(id: string) {
        setCurrentTasks((previous) => previous.filter((task) => task.id !== id))
        setTaskModal((current) => (current?.id === id ? null : current))
        router.refresh()
    }

    function handleDayClick(iso: string) {
        setSelectedDate(iso)
        if (!isDesktop) setDayDialogDate(iso)
    }

    return (
        <section
            className="flex flex-col gap-3"
            aria-labelledby="week-strip-heading"
            data-week-strip-mode={isDesktop ? 'desktop' : 'mobile'}
        >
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
                {days.map(({ iso }, index) => {
                    const isToday = iso === todayIso
                    const dayTasks = getTasksForDay(currentTasks, iso, todayIso)
                    const count = dayTasks.length
                    const hasTasks = count > 0

                    // Оформление окна как у остальных блоков дашборда (Issue #93):
                    // у «сегодня» сохраняется лаймовая заливка и её собственная граница,
                    // у остальных дней — тонкая лаймовая рамка и внешнее кольцо.
                    // `bg-background` делают ячейку непрозрачной, чтобы свечение
                    // читалось только по краю и не тонировало ячейку изнутри.
                    const cellClassName = cn(
                        'flex min-h-20 min-w-0 cursor-pointer flex-col items-center gap-1 rounded-xl border bg-background px-1 py-2 text-center transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none sm:px-2 sm:py-3 motion-reduce:transition-none',
                        isToday ? 'relative ring-1 ring-primary/10' : WINDOW_SURFACE_CLASS,
                        isToday && 'border-primary bg-primary text-primary-foreground',
                        !isToday && 'hover:bg-muted/60',
                        isToday && 'hover:bg-primary/90'
                    )

                    return (
                        // Свечение уменьшено относительно крупных блоков, чтобы на
                        // плотной сетке (`gap-1`) оно не перекрывало соседние ячейки.
                        <div key={iso} className="relative">
                            <WindowGlow className="-inset-1 rounded-xl blur-md" />
                            <button
                                type="button"
                                data-date={iso}
                                data-today={isToday ? 'true' : undefined}
                                aria-label={
                                    hasTasks
                                        ? `Задачи на ${formatDateLabel(iso)}, ${formatTaskCount(count)}`
                                        : `Добавить задачу на ${formatDateLabel(iso)}`
                                }
                                onClick={() => handleDayClick(iso)}
                                className={cn(cellClassName, 'h-full w-full')}
                            >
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
                                ) : (
                                    <span
                                        className={cn(
                                            'flex flex-1 items-center justify-center text-center text-[10px] leading-tight',
                                            isToday
                                                ? 'text-primary-foreground'
                                                : 'text-muted-foreground'
                                        )}
                                    >
                                        <span className="sm:hidden">+</span>
                                        <span className="hidden sm:inline">+Добавить задачу</span>
                                    </span>
                                )}
                            </button>
                        </div>
                    )
                })}
            </div>

            {isDesktop && selectedDate ? (
                <DayTasksPanel
                    key={selectedDate}
                    dateIso={selectedDate}
                    tasks={getTasksForDay(currentTasks, selectedDate, todayIso)}
                    todayIso={todayIso}
                    canCreateGroup={canCreateGroup}
                    canChooseGroup={canChooseGroup}
                    canManagePoints={canManagePoints}
                    groups={groups}
                    onSaved={applyTask}
                    onTaskOpen={(task) => setTaskModal(task)}
                />
            ) : null}

            {!isDesktop && dayDialogDate ? (
                <DayDialog
                    key={dayDialogDate}
                    dateIso={dayDialogDate}
                    tasks={getTasksForDay(currentTasks, dayDialogDate, todayIso)}
                    todayIso={todayIso}
                    canCreateGroup={canCreateGroup}
                    canChooseGroup={canChooseGroup}
                    canManagePoints={canManagePoints}
                    groups={groups}
                    onClose={() => setDayDialogDate(null)}
                    onSaved={applyTask}
                    onTaskOpen={(task) => setTaskModal(task)}
                />
            ) : null}

            {taskModal ? (
                <TaskModal
                    task={taskModal}
                    todayIso={todayIso}
                    canCreateGroup={canCreateGroup}
                    canChooseGroup={canChooseGroup}
                    canManagePoints={canManagePoints}
                    groups={groups}
                    onClose={() => setTaskModal(null)}
                    onSaved={applyTask}
                    onDeleted={removeTask}
                />
            ) : null}
        </section>
    )
}
