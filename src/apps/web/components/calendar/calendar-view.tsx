'use client'

import { useRef, useState } from 'react'
import {
    formatMonthTitle,
    getMonthGrid,
    getMonthOfIsoDate,
    type CalendarTask,
} from '@workspace/lib'
import { Alert, AlertAction, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import { getTasksAction, updateTaskPeriodAction } from '@/actions/task'
import { CalendarGrid, type TaskResizeEdge } from './calendar-grid'
import {
    moveTaskDates,
    resizeTaskEndDate,
    resizeTaskStartDate,
    type TaskDateRange,
} from './calendar-layout'
import { DeleteTaskDialog } from './task-delete-dialog'
import { TaskDetailsDialog } from './task-details-dialog'
import { TaskFormDialog } from './task-form-dialog'

type LoadStatus = 'idle' | 'loading' | 'error'

type FormState =
    | { mode: 'create'; date: string }
    | { mode: 'edit'; task: CalendarTask }

interface CalendarViewProps {
    initialYear: number
    /** 0–11. */
    initialMonth: number
    todayIso: string
    initialTasks: CalendarTask[]
    initialError?: string
}

/** Клиентская часть календаря: навигация по месяцам, задачи, диалоги. */
export function CalendarView({
    initialYear,
    initialMonth,
    todayIso,
    initialTasks,
    initialError,
}: CalendarViewProps) {
    const [view, setView] = useState({ year: initialYear, month: initialMonth })
    const [tasks, setTasks] = useState<CalendarTask[]>(initialTasks)
    const [status, setStatus] = useState<LoadStatus>(initialError ? 'error' : 'idle')
    const [errorMessage, setErrorMessage] = useState<string | undefined>(initialError)
    const [formState, setFormState] = useState<FormState | null>(null)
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

    return (
        <section className="flex flex-col gap-4" aria-busy={status === 'loading'}>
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
                    onAddTask={(iso) => setFormState({ mode: 'create', date: iso })}
                    onOpenTask={(task) => setDetailsTask(task)}
                    onMoveTask={handleMoveTask}
                    onResizeTask={handleResizeTask}
                />
            </div>

            {formState ? (
                <TaskFormDialog
                    open
                    mode={formState.mode}
                    task={formState.mode === 'edit' ? formState.task : undefined}
                    defaultDate={formState.mode === 'create' ? formState.date : undefined}
                    todayIso={todayIso}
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
