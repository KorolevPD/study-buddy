'use client'

import { useState } from 'react'
import {
    formatDateLabel,
    formatDateRangeLabel,
    getTaskPriority,
    type CalendarTask,
    type TaskPriorityColor,
} from '@workspace/lib'
import {
    RiAddLine,
    RiArrowLeftLine,
    RiDeleteBin6Line,
    RiEditLine,
    RiExternalLinkLine,
} from '@remixicon/react'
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

/** Цвет точки-индикатора задачи по её приоритету. */
const DOT_TONE: Record<TaskPriorityColor, string> = {
    red: 'bg-destructive',
    yellow: 'bg-chart-1',
    green: 'bg-primary',
}

interface DayDialogProps {
    /** Выбранный день, `YYYY-MM-DD`. */
    dateIso: string
    /** Задачи этого дня. */
    tasks: readonly CalendarTask[]
    /** Сегодняшняя дата — для расчёта приоритета. */
    todayIso: string
    /** Задача, которую нужно сразу показать в деталях (клик по карточке). */
    initialTaskId?: string
    onClose: () => void
    onSaved: (task: CalendarTask) => void
    onDelete: (task: CalendarTask) => void
    onOpenPage: (task: CalendarTask) => void
}

type Mode = 'list' | 'create' | 'edit'

/**
 * Единое модальное окно дня.
 *
 * Внутри одного окна объединены список задач дня, быстрое создание задачи и
 * просмотр/редактирование выбранной задачи — без вложенных модальных окон.
 * Для глубокой работы с ИИ-чатом остаётся переход на полную страницу задачи.
 */
export function DayDialog({
    dateIso,
    tasks,
    todayIso,
    initialTaskId,
    onClose,
    onSaved,
    onDelete,
    onOpenPage,
}: DayDialogProps) {
    const [mode, setMode] = useState<Mode>('list')
    const [selectedId, setSelectedId] = useState<string | null>(initialTaskId ?? null)

    const selected = tasks.find((task) => task.id === selectedId) ?? tasks[0] ?? null

    function handleSaved(task: CalendarTask) {
        onSaved(task)
        setSelectedId(task.id)
        setMode('list')
    }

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
                    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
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
                                        const active = selected?.id === task.id
                                        return (
                                            <li key={task.id}>
                                                <button
                                                    type="button"
                                                    aria-pressed={active}
                                                    onClick={() => setSelectedId(task.id)}
                                                    className={cn(
                                                        'flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-muted',
                                                        active && 'bg-muted'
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
                                                </button>
                                            </li>
                                        )
                                    })
                                )}
                            </ul>
                        </div>

                        <div className="flex min-h-0 flex-col gap-3 border-t pt-4 md:border-l md:border-t-0 md:ps-4 md:pt-0">
                            {selected ? (
                                <>
                                    <div className="flex flex-col gap-1">
                                        <h3 className="break-words font-heading text-lg font-semibold">
                                            {selected.title}
                                        </h3>
                                        <p className="text-sm text-muted-foreground">
                                            {formatDateRangeLabel(
                                                selected.startDate,
                                                selected.endDate
                                            )}
                                        </p>
                                    </div>

                                    <div className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                                        {selected.description ? (
                                            selected.description
                                        ) : (
                                            <span className="text-muted-foreground">
                                                Описание не добавлено
                                            </span>
                                        )}
                                    </div>

                                    <div className="mt-auto flex flex-wrap gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setMode('edit')}
                                        >
                                            <RiEditLine aria-hidden="true" />
                                            Редактировать
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="destructive"
                                            size="sm"
                                            onClick={() => onDelete(selected)}
                                        >
                                            <RiDeleteBin6Line aria-hidden="true" />
                                            Удалить
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => onOpenPage(selected)}
                                        >
                                            <RiExternalLinkLine aria-hidden="true" />
                                            Открыть страницу
                                        </Button>
                                    </div>
                                </>
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    Выберите задачу, чтобы увидеть детали.
                                </p>
                            )}
                        </div>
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
                            <h3 className="font-heading text-lg font-semibold">
                                {mode === 'create' ? 'Новая задача' : 'Редактировать задачу'}
                            </h3>
                            <p className="text-sm text-muted-foreground">
                                Укажите название, описание и период задачи.
                            </p>
                        </div>

                        <TaskForm
                            mode={mode}
                            task={mode === 'edit' ? (selected ?? undefined) : undefined}
                            defaultDate={dateIso}
                            todayIso={todayIso}
                            onClose={() => setMode('list')}
                            onSaved={handleSaved}
                        />
                    </div>
                )}

                {tasks.length > 0 && mode === 'list' ? (
                    <Badge variant="secondary" className="self-start">
                        {formatTaskCount(tasks.length)}
                    </Badge>
                ) : null}
            </DialogContent>
        </Dialog>
    )
}
