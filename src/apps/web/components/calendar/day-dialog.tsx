'use client'

import { useState } from 'react'
import { formatDateLabel, getTaskPriority, type CalendarTask } from '@workspace/lib'
import { RiAddLine, RiArrowLeftLine } from '@remixicon/react'
import { Badge } from '@workspace/ui/components/badge'
import { Button } from '@workspace/ui/components/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@workspace/ui/components/dialog'
import { cn } from '@workspace/ui/lib/utils'

import { TaskForm } from './task-form'
import { formatTaskCount } from './calendar-layout'
import { PRIORITY_SOLID_TONE as DOT_TONE } from './priority-tone'

interface DayDialogProps {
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
    /** Список всех групп для выбора TEACHER/ADMIN (Issue #81). */
    groups?: readonly { id: string; name: string }[]
    onClose: () => void
    onSaved: (task: CalendarTask) => void
    /** Клик по задаче открывает единое модальное окно задачи. */
    onTaskOpen: (task: CalendarTask) => void
}

type Mode = 'list' | 'create'

/**
 * Окно выбранного дня на десктопе.
 *
 * Показывает список задач дня и позволяет создать задачу. Детали задачи и
 * переход на страницу здесь больше не дублируются: клик по задаче открывает
 * единое модальное окно задачи с ИИ-чатом.
 */
export function DayDialog({
    dateIso,
    tasks,
    todayIso,
    canCreateGroup = false,
    canChooseGroup = false,
    canManagePoints = false,
    groups = [],
    onClose,
    onSaved,
    onTaskOpen,
}: DayDialogProps) {
    const [mode, setMode] = useState<Mode>('list')

    return (
        <Dialog
            open
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <DialogContent data-day-dialog className="sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>{formatDateLabel(dateIso)}</DialogTitle>
                    <DialogDescription>
                        {tasks.length > 0
                            ? `Задач на день: ${tasks.length}`
                            : 'На этот день задач пока нет'}
                    </DialogDescription>
                </DialogHeader>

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
                            <h3 className="font-heading text-lg font-semibold">Новая задача</h3>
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
            </DialogContent>
        </Dialog>
    )
}
