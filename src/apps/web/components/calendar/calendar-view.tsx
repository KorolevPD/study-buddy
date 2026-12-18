'use client'

import { useRef, useState } from 'react'
import {
    formatDateLabel,
    formatMonthTitle,
    getMonthGrid,
    getMonthOfIsoDate,
    getTaskPriority,
    type CalendarTask,
} from '@workspace/lib'
import { RiAddLine } from '@remixicon/react'
import { Alert, AlertAction, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import { cn } from '@workspace/ui/lib/utils'
import { getTasksAction, updateTaskPeriodAction } from '@/actions/task'
import { useIsDesktop } from '@/lib/use-media-query'
import { CalendarGrid, type TaskResizeEdge } from './calendar-grid'
import {
    getTasksForDay,
    moveTaskDates,
    resizeTaskEndDate,
    resizeTaskStartDate,
    type TaskDateRange,
} from './calendar-layout'
import { DayDialog } from './day-dialog'
import { PRIORITY_SOLID_TONE as DOT_TONE } from './priority-tone'
import { DeleteTaskDialog } from './task-delete-dialog'
import { TaskDetailsDialog } from './task-details-dialog'
import { TaskFormDialog } from './task-form-dialog'
import { TaskModal } from './task-modal'

type LoadStatus = 'idle' | 'loading' | 'error'

type FormState =
    | { mode: 'create'; date: string }
    | { mode: 'edit'; task: CalendarTask }

type DayDialogState = { date: string }

interface CalendarViewProps {
    initialYear: number
    /** 0–11. */
    initialMonth: number
    todayIso: string
    /** Выбранный день при открытии (например, из дашборда). По умолчанию — сегодня. */
    initialSelectedDate?: string
    initialTasks: CalendarTask[]
    initialError?: string
    /** Роли TEACHER/HEADMAN/ADMIN могут создавать задания для всей группы. */
    canCreateGroup?: boolean
    /** TEACHER/ADMIN могут выбрать любую группу (Issue #81). */
    canChooseGroup?: boolean
    /** TEACHER/ADMIN могут назначать поинты (Issue #81). */
    canManagePoints?: boolean
    /** Список всех учебных групп для выбора (Issue #81). */
    groups?: readonly { id: string; name: string }[]
}

/** Клиентская часть календаря: навигация по месяцам, задачи, окно дня. */
export function CalendarView({
    initialYear,
    initialMonth,
    todayIso,
    initialSelectedDate,
    initialTasks,
    initialError,
    canCreateGroup = false,
    canChooseGroup = false,
    canManagePoints = false,
    groups = [],
}: CalendarViewProps) {
    const isDesktop = useIsDesktop()

    const [view, setView] = useState({ year: initialYear, month: initialMonth })
    const [tasks, setTasks] = useState<CalendarTask[]>(initialTasks)
    const [status, setStatus] = useState<LoadStatus>(initialError ? 'error' : 'idle')
    const [errorMessage, setErrorMessage] = useState<string | undefined>(initialError)
    const [selectedDate, setSelectedDate] = useState(initialSelectedDate ?? todayIso)
    const [formState, setFormState] = useState<FormState | null>(null)
    const [dayDialog, setDayDialog] = useState<DayDialogState | null>(null)
    const [taskModal, setTaskModal] = useState<CalendarTask | null>(null)
    const [detailsTask, setDetailsTask] = useState<CalendarTask | null>(null)
    const [deleteTask, setDeleteTask] = useState<CalendarTask | null>(null)

    const requestIdRef = useRef(0)

    async function loadMonth(year: number, month: number) {
        const requestId = requestIdRef.current + 1
        requestIdRef.current = requestId
        setStatus('loading')
        setErrorMessage(undefined)

        const { startIso, endIso } = getMonthGrid(year, month)
        const result = await getTasksAction({ startDate: startIso, endDate: endIso })

        // Пока запрос выполнялся, пользователь мог переключить месяц ещё раз.
        if (requestId !== requestIdRef.current) return

        if (!result.ok) {
            setStatus('error')
            setErrorMessage(result.formError)
            return
        }

        setTasks(result.tasks)
        setStatus('idle')
    }

    function navigate(delta: number) {
        const date = new Date(Date.UTC(view.year, view.month + delta, 1))
        const next = { year: date.getUTCFullYear(), month: date.getUTCMonth() }
        setView(next)
        void loadMonth(next.year, next.month)
    }

    function goToToday() {
        const today = getMonthOfIsoDate(todayIso)
        const next = { year: today.year, month: today.monthIndex }
        setView(next)
        setSelectedDate(todayIso)
        void loadMonth(next.year, next.month)
    }

    /** Обновляет задачу локально, не дожидаясь перезагрузки страницы. */
    function applyTask(task: CalendarTask) {
        const { startIso, endIso } = getMonthGrid(view.year, view.month)
        const visible = task.startDate <= endIso && task.endDate >= startIso

        setTasks((previous) => {
            const withoutTask = previous.filter((item) => item.id !== task.id)
            return visible ? [...withoutTask, task] : withoutTask
        })
    }

    function removeTask(id: string) {
        setTasks((previous) => previous.filter((task) => task.id !== id))
    }

    /**
     * Сохраняет новый период задачи через отдельный Server Action.
     * Сначала обновляет календарь оптимистично, при ошибке откатывает даты.
     */
    async function persistDates(task: CalendarTask, dates: TaskDateRange) {
        const previous = task
        applyTask({ ...task, ...dates })

        const result = await updateTaskPeriodAction({ id: task.id, ...dates })
        if (!result.ok) {
            applyTask(previous)
            setStatus('error')
            setErrorMessage(result.formError ?? 'Не удалось сохранить даты задачи')
            return
        }

        if (result.task) applyTask(result.task)
        setStatus('idle')
        setErrorMessage(undefined)
    }

    function handleMoveTask(task: CalendarTask, deltaDays: number) {
        const dates = moveTaskDates(task.startDate, task.endDate, deltaDays)
        void persistDates(task, dates)
    }

    function handleResizeTask(task: CalendarTask, edge: TaskResizeEdge, date: string) {
        const dates =
            edge === 'start'
                ? resizeTaskStartDate(task.startDate, task.endDate, date)
                : resizeTaskEndDate(task.startDate, task.endDate, date)
        void persistDates(task, dates)
    }

    const selectedDayTasks = getTasksForDay(tasks, selectedDate, todayIso)

    function handleDayClick(iso: string) {
        setSelectedDate(iso)
        if (isDesktop) setDayDialog({ date: iso })
    }

    function handleTaskClick(task: CalendarTask, iso: string) {
        setSelectedDate(iso)
        if (isDesktop) {
            setTaskModal(task)
        } else {
            setDetailsTask(task)
        }
    }

    return (
        <section
            className="flex flex-col gap-4"
            aria-busy={status === 'loading'}
            data-calendar-mode={isDesktop ? 'desktop' : 'mobile'}
        >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label="Предыдущий месяц"
                        onClick={() => navigate(-1)}
                    >
                        &lt;
                    </Button>
                    <h2
                        className="min-w-40 text-center text-lg font-semibold"
                        aria-live="polite"
                    >
                        {formatMonthTitle(view.year, view.month)}
                    </h2>
                    <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label="Следующий месяц"
                        onClick={() => navigate(1)}
                    >
                        &gt;
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={goToToday}>
                        Сегодня
                    </Button>
                </div>

                {status === 'loading' ? (
                    <span className="text-sm text-muted-foreground" role="status">
                        Загрузка…
                    </span>
                ) : null}
            </div>

            {status === 'error' ? (
                <Alert variant="destructive" className="border-destructive/30 bg-destructive/10">
                    <AlertDescription className="text-destructive">
                        {errorMessage ?? 'Не удалось загрузить задачи'}
                    </AlertDescription>
                    <AlertAction>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void loadMonth(view.year, view.month)}
                        >
                            Повторить
                        </Button>
                    </AlertAction>
                </Alert>
            ) : null}

            <div className={status === 'loading' ? 'opacity-60 transition-opacity' : undefined}>
                <CalendarGrid
                    year={view.year}
                    month={view.month}
                    todayIso={todayIso}
                    tasks={tasks}
                    selectedDate={selectedDate}
                    onDayClick={handleDayClick}
                    onTaskClick={handleTaskClick}
                    onAddTask={(iso) => setFormState({ mode: 'create', date: iso })}
                    onMoveTask={handleMoveTask}
                    onResizeTask={handleResizeTask}
                />
            </div>

            {/* Мобильный: список задач выбранного дня под календарём. */}
            <section
                aria-label="Задачи выбранного дня"
                className="flex flex-col gap-3 md:hidden"
            >
                <div className="flex items-center justify-between gap-3">
                    <h3 className="font-heading text-base font-semibold">
                        {formatDateLabel(selectedDate)}
                    </h3>
                    <Button
                        type="button"
                        size="sm"
                        onClick={() => setFormState({ mode: 'create', date: selectedDate })}
                    >
                        <RiAddLine aria-hidden="true" />
                        Добавить задачу
                    </Button>
                </div>

                {selectedDayTasks.length === 0 ? (
                    <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                        На этот день задач нет
                    </p>
                ) : (
                    <ul className="flex flex-col divide-y rounded-xl border">
                        {selectedDayTasks.map((task) => {
                            const { color } = getTaskPriority(
                                task.startDate,
                                task.endDate,
                                todayIso
                            )
                            return (
                                <li key={task.id}>
                                    <button
                                        type="button"
                                        onClick={() => setDetailsTask(task)}
                                        className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm hover:bg-muted"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={cn(
                                                'size-2 shrink-0 rounded-full',
                                                DOT_TONE[color]
                                            )}
                                        />
                                        <span className="truncate">{task.title}</span>
                                        {task.points && task.points > 0 ? (
                                            <span
                                                data-testid="mobile-task-points"
                                                className="shrink-0 text-xs font-medium text-muted-foreground"
                                            >
                                                {task.points} поинтов
                                            </span>
                                        ) : null}
                                        {task.groupId ? (
                                            <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                                                Группа
                                            </span>
                                        ) : null}
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </section>

            {dayDialog ? (
                <DayDialog
                    key={dayDialog.date}
                    dateIso={dayDialog.date}
                    tasks={getTasksForDay(tasks, dayDialog.date, todayIso)}
                    todayIso={todayIso}
                    canCreateGroup={canCreateGroup}
                    canChooseGroup={canChooseGroup}
                    canManagePoints={canManagePoints}
                    groups={groups}
                    onClose={() => setDayDialog(null)}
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

            {formState ? (
                <TaskFormDialog
                    open
                    mode={formState.mode}
                    task={formState.mode === 'edit' ? formState.task : undefined}
                    defaultDate={formState.mode === 'create' ? formState.date : undefined}
                    todayIso={todayIso}
                    canCreateGroup={canCreateGroup}
                    canChooseGroup={canChooseGroup}
                    canManagePoints={canManagePoints}
                    groups={groups}
                    onClose={() => setFormState(null)}
                    onSaved={applyTask}
                />
            ) : null}

            {detailsTask ? (
                <TaskDetailsDialog
                    task={detailsTask}
                    onClose={() => setDetailsTask(null)}
                    onEdit={(task) => {
                        setDetailsTask(null)
                        setFormState({ mode: 'edit', task })
                    }}
                    onDelete={(task) => {
                        setDetailsTask(null)
                        setDeleteTask(task)
                    }}
                />
            ) : null}

            {deleteTask ? (
                <DeleteTaskDialog
                    task={deleteTask}
                    onClose={() => setDeleteTask(null)}
                    onDeleted={removeTask}
                />
            ) : null}
        </section>
    )
}
