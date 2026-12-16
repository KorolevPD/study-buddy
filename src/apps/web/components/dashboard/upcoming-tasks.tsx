'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatDateLabel, getTaskPriority, type CalendarTask } from '@workspace/lib'
import { Card, CardContent } from '@workspace/ui/components/card'
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from '@workspace/ui/components/empty'
import { cn } from '@workspace/ui/lib/utils'

import { useIsDesktop } from '@/lib/use-media-query'
import { WINDOW_SURFACE_CLASS, WindowGlow } from '../common/window-glow'
import { PRIORITY_SOLID_TONE, PRIORITY_SR_LABEL } from '../calendar/priority-tone'
import { DeleteTaskDialog } from '../calendar/task-delete-dialog'
import { TaskDetailsDialog } from '../calendar/task-details-dialog'
import { TaskFormDialog } from '../calendar/task-form-dialog'
import { TaskModal } from '../calendar/task-modal'

type FormState = { mode: 'edit'; task: CalendarTask }

interface UpcomingTasksProps {
    tasks: readonly CalendarTask[]
    /** Сегодняшняя дата — для расчёта цвета приоритета. */
    todayIso: string
    /** Показывать ли переключатель «Для всей группы» в форме. */
    canCreateGroup?: boolean
}

/**
 * Ближайшие задачи: до пяти штук, отсортированы по сроку по возрастанию.
 *
 * Строки интерактивны: клик, Enter или Space открывают карточку задачи —
 * на десктопе единое модальное окно календаря, на мобильном компактную
 * карточку. После сохранения или удаления дашборд пересчитывается через
 * `router.refresh()` без полной перезагрузки страницы.
 *
 * Слева от названия — полоска цвета приоритета (та же палитра, что в
 * календаре), а её словесное обозначение доступно скринридеру.
 */
export function UpcomingTasks({
    tasks,
    todayIso,
    canCreateGroup = false,
}: UpcomingTasksProps) {
    const router = useRouter()
    const isDesktop = useIsDesktop()

    // Локальные правки поверх серверных данных: сразу после сохранения/удаления,
    // не дожидаясь ответа `router.refresh()`.
    const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(() => new Set())
    const [updatedTasks, setUpdatedTasks] = useState<Record<string, CalendarTask>>({})

    const [taskModal, setTaskModal] = useState<CalendarTask | null>(null)
    const [detailsTask, setDetailsTask] = useState<CalendarTask | null>(null)
    const [formState, setFormState] = useState<FormState | null>(null)
    const [deleteTask, setDeleteTask] = useState<CalendarTask | null>(null)

    const headingRef = useRef<HTMLHeadingElement>(null)
    const rowRefs = useRef(new Map<string, HTMLButtonElement>())
    const lastOpenedIdRef = useRef<string | null>(null)
    // Куда вернуть фокус после закрытия окна: на строку задачи или на заголовок.
    const [focusRequest, setFocusRequest] = useState<{ id: string | null } | null>(null)

    const visibleTasks = tasks
        .filter((task) => !removedIds.has(task.id))
        .map((task) => updatedTasks[task.id] ?? task)

    const isOverlayOpen = Boolean(taskModal || detailsTask || formState || deleteTask)

    useEffect(() => {
        if (!focusRequest || isOverlayOpen) return
        const row = focusRequest.id ? rowRefs.current.get(focusRequest.id) : null
        ;(row ?? headingRef.current)?.focus()
        setFocusRequest(null)
    }, [focusRequest, isOverlayOpen])

    function openTask(task: CalendarTask) {
        lastOpenedIdRef.current = task.id
        if (isDesktop) setTaskModal(task)
        else setDetailsTask(task)
    }

    /** Закрывает окно и возвращает фокус на строку, с которой оно открыто. */
    function closeModal() {
        setFocusRequest({ id: lastOpenedIdRef.current })
        setTaskModal(null)
        setDetailsTask(null)
    }

    function handleSaved(task: CalendarTask) {
        setUpdatedTasks((previous) => ({ ...previous, [task.id]: task }))
        router.refresh()
    }

    function handleDeleted(id: string) {
        setRemovedIds((previous) => new Set(previous).add(id))
        router.refresh()
    }

    return (
        <section className="flex flex-col gap-3" aria-labelledby="upcoming-tasks-heading">
            <h2
                id="upcoming-tasks-heading"
                ref={headingRef}
                tabIndex={-1}
                className="font-heading text-xl font-semibold tracking-tight outline-none"
            >
                Ближайшие задачи
            </h2>

            {visibleTasks.length === 0 ? (
                <Empty className="border border-dashed">
                    <EmptyHeader>
                        <EmptyTitle>Ближайших задач нет</EmptyTitle>
                        <EmptyDescription>
                            Добавьте задачу в календаре — она появится здесь.
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : (
                <div className="relative">
                    <WindowGlow />
                    <Card className={cn('[--card-spacing:0px]', WINDOW_SURFACE_CLASS)}>
                        <CardContent>
                            <ul className="flex flex-col divide-y">
                                {visibleTasks.map((task) => {
                                    const { color } = getTaskPriority(
                                        task.startDate,
                                        task.endDate,
                                        todayIso
                                    )
                                    return (
                                        <li key={task.id} className="flex">
                                            <button
                                                type="button"
                                                data-task-id={task.id}
                                                data-priority-color={color}
                                                ref={(element) => {
                                                    if (element)
                                                        rowRefs.current.set(task.id, element)
                                                    else rowRefs.current.delete(task.id)
                                                }}
                                                onClick={() => openTask(task)}
                                                className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none motion-reduce:transition-none"
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className={cn(
                                                        'h-8 w-1 shrink-0 rounded-full',
                                                        PRIORITY_SOLID_TONE[color]
                                                    )}
                                                />
                                                <span className="min-w-0 flex-1 truncate font-medium">
                                                    {task.title}
                                                </span>
                                                <span className="sr-only">
                                                    {PRIORITY_SR_LABEL[color]}.
                                                </span>
                                                <span className="shrink-0 text-sm text-muted-foreground">
                                                    до {formatDateLabel(task.endDate)}
                                                </span>
                                            </button>
                                        </li>
                                    )
                                })}
                            </ul>
                        </CardContent>
                    </Card>
                </div>
            )}

            {isDesktop && taskModal ? (
                <TaskModal
                    task={taskModal}
                    todayIso={todayIso}
                    canCreateGroup={canCreateGroup}
                    onClose={closeModal}
                    onSaved={handleSaved}
                    onDeleted={handleDeleted}
                />
            ) : null}

            {!isDesktop && detailsTask ? (
                <TaskDetailsDialog
                    task={detailsTask}
                    onClose={closeModal}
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

            {formState ? (
                <TaskFormDialog
                    open
                    mode="edit"
                    task={updatedTasks[formState.task.id] ?? formState.task}
                    todayIso={todayIso}
                    canCreateGroup={canCreateGroup}
                    onClose={() => {
                        setFocusRequest({ id: lastOpenedIdRef.current })
                        setFormState(null)
                    }}
                    onSaved={handleSaved}
                />
            ) : null}

            {deleteTask ? (
                <DeleteTaskDialog
                    task={deleteTask}
                    onClose={() => {
                        setFocusRequest({ id: null })
                        setDeleteTask(null)
                    }}
                    onDeleted={handleDeleted}
                />
            ) : null}
        </section>
    )
}
