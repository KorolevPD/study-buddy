'use client'

import { useState } from 'react'
import { formatDateLabel, getTaskPriority, type CalendarTask } from '@workspace/lib'
import { RiAddLine, RiArrowLeftLine } from '@remixicon/react'
import { Badge } from '@workspace/ui/components/badge'
import { Button } from '@workspace/ui/components/button'
import { cn } from '@workspace/ui/lib/utils'

import { formatTaskCount } from '../calendar/calendar-layout'
import { PRIORITY_SOLID_TONE as DOT_TONE } from '../calendar/priority-tone'
import { TaskForm } from '../calendar/task-form'

interface DayTasksPanelProps {
    /** Выбранный день, `YYYY-MM-DD`. */
    dateIso: string
    /** Задачи этого дня. */
    tasks: readonly CalendarTask[]
    /** Сегодняшняя дата — для расчёта приоритета. */
    todayIso: string
    /** Показывать ли переключатель «Для всей группы». */
    canCreateGroup?: boolean
    /** Может ли пользователь выбрать любую группу (Issue #81). */
    canChooseGroup?: boolean
    /** Может ли пользователь назначать поинты (Issue #81). */
    canManagePoints?: boolean
    /** Список всех учебных групп для выбора TEACHER/ADMIN (Issue #81). */
    groups?: readonly { id: string; name: string }[]
    onSaved: (task: CalendarTask) => void
    /** Клик по задаче открывает единое модальное окно задачи с описанием. */
    onTaskOpen: (task: CalendarTask) => void
}

type Mode = 'list' | 'create'

/**
 * Встроенный блок выбранного дня под полосой недели на десктопе.
 *
 * Повторяет содержимое окна дня, но без модальной обёртки: на широком экране
 * под календарём недели достаточно свободного места.
 */
export function DayTasksPanel({
    dateIso,
    tasks,
    todayIso,
    canCreateGroup = false,
    canChooseGroup = false,
    canManagePoints = false,
    groups = [],
    onSaved,
    onTaskOpen,
}: DayTasksPanelProps) {
    const [mode, setMode] = useState<Mode>('list')

    return (
        <section
            data-day-tasks-panel
            aria-label={`Задачи на ${formatDateLabel(dateIso)}`}
            className="flex flex-col gap-3 rounded-xl border bg-card p-4"
        >
            <div className="flex flex-col gap-1">
                <h3 className="font-heading text-lg font-semibold">
                    {formatDateLabel(dateIso)}
                </h3>
                <p className="text-sm text-muted-foreground">
                    {tasks.length > 0
                        ? `Задач на день: ${tasks.length}`
                        : 'На этот день задач пока нет'}
                </p>
            </div>

            {mode === 'list' ? (
                <div className="flex min-h-0 flex-col gap-3">
                    <Button
                        type="button"
                        onClick={() => setMode('create')}
                        className="self-start"
                    >
                        <RiAddLine aria-hidden="true" />
                        Добавить задачу
                    </Button>

                    <ul
                        data-slot="day-task-list"
                        aria-label="Список задач дня"
                        className="flex max-h-[55vh] flex-col gap-1 overflow-y-auto pe-1"
                    >
                        {tasks.length === 0 ? (
                            <li className="px-1 py-2 text-sm text-muted-foreground">
                                На этот день задач нет
                            </li>
                        ) : (
                            tasks.map((task) => {
                                const { color } = getTaskPriority(
                                    task.startDate,
                                    task.endDate,
                                    todayIso
                                )
                                return (
                                    <li key={task.id}>
                                        <button
                                            type="button"
                                            onClick={() => onTaskOpen(task)}
                                            className={cn(
                                                'flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-muted'
                                            )}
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
                                                    data-testid="day-task-points"
                                                    className="ms-auto shrink-0 text-xs font-medium text-muted-foreground"
                                                >
                                                    {task.points} поинтов
                                                </span>
                                            ) : null}
                                        </button>
                                    </li>
                                )
                            })
                        )}
                    </ul>

                    {tasks.length > 0 ? (
                        <Badge variant="secondary" className="self-start">
                            {formatTaskCount(tasks.length)}
                        </Badge>
                    ) : null}
                </div>
            ) : (
                <div className="flex flex-col gap-3">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="self-start"
                        onClick={() => setMode('list')}
                    >
                        <RiArrowLeftLine aria-hidden="true" />
                        Назад к списку дня
                    </Button>

                    <div className="flex flex-col gap-1">
                        <h4 className="font-heading text-lg font-semibold">Новая задача</h4>
                        <p className="text-sm text-muted-foreground">
                            Укажите название, описание и период задачи.
                        </p>
                    </div>

                    <TaskForm
                        mode="create"
                        defaultDate={dateIso}
                        todayIso={todayIso}
                        canCreateGroup={canCreateGroup}
                        canChooseGroup={canChooseGroup}
                        canManagePoints={canManagePoints}
                        groups={groups}
                        onClose={() => setMode('list')}
                        onSaved={(task) => {
                            onSaved(task)
                            setMode('list')
                        }}
                    />
                </div>
            )}
        </section>
    )
}
