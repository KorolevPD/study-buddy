'use client'

import type { ReactNode } from 'react'
import { formatDateRangeLabel, type CalendarTask } from '@workspace/lib'
import { RiDeleteBin6Line, RiEditLine } from '@remixicon/react'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Badge } from '@workspace/ui/components/badge'
import { Button } from '@workspace/ui/components/button'
import { cn } from '@workspace/ui/lib/utils'

import { IconActionButton } from '../common/icon-action-button'
import { TaskAttachments } from './task-attachments'

export interface TaskInfoProps {
    task: CalendarTask
    /** Открыть форму редактирования (родитель решает, где её показать). */
    onEdit: () => void
    /** Открыть подтверждение удаления. */
    onDelete: () => void
    /**
     * Заголовок задачи. По умолчанию рендерится `h1`. В модальном окне
     * передаётся `DialogTitle`, чтобы диалог оставался доступным.
     */
    title?: ReactNode
    /** Дополнительные действия под командами (например, «Помощь ИИ»). */
    children?: ReactNode
    className?: string
    /** Закрыть задание с начислением поинтов (Issue #81). */
    onCloseTask?: () => void
    /** Идёт закрытие задания. */
    isClosingTask?: boolean
    /** Ошибка закрытия задания. */
    closeTaskError?: string
}

/**
 * Общий блок «информация о задаче + команды».
 *
 * Используется и на полноценной странице `/tasks/<id>`, и в модальном окне
 * задачи, чтобы разметка не дублировалась. Родитель решает, как обрабатывать
 * редактирование и удаление. Действия оформлены иконками в правом верхнем
 * углу блока, единообразно в обоих сценариях.
 */
export function TaskInfo({
    task,
    onEdit,
    onDelete,
    title,
    children,
    className,
    onCloseTask,
    isClosingTask = false,
    closeTaskError,
}: TaskInfoProps) {
    // Групповое задание читают все студенты группы, но менять его могут
    // только автор, TEACHER и ADMIN (Issue #59).
    const canEdit = task.canEdit !== false

    return (
        <div
            data-slot="task-info"
            className={cn('relative flex h-full min-h-0 flex-col gap-4', className)}
        >
            {canEdit ? (
                <div className="absolute end-0 top-0 z-10 flex gap-1">
                    <IconActionButton
                        label="Редактировать"
                        icon={<RiEditLine aria-hidden="true" />}
                        onClick={onEdit}
                    />
                    <IconActionButton
                        label="Удалить"
                        icon={<RiDeleteBin6Line aria-hidden="true" />}
                        onClick={onDelete}
                    />
                </div>
            ) : null}

            <header className="flex flex-col gap-1.5 pe-20">
                {title ?? (
                    <h1 className="break-words font-heading text-xl font-semibold tracking-tight">
                        {task.title}
                    </h1>
                )}
                <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm text-muted-foreground">
                        {formatDateRangeLabel(task.startDate, task.endDate)}
                    </p>
                    {task.groupId ? (
                        <Badge variant="secondary">Для всей группы</Badge>
                    ) : null}
                    {task.points && task.points > 0 ? (
                        <Badge variant="secondary" data-testid="task-points">
                            {task.points} поинтов
                        </Badge>
                    ) : null}
                    {task.status === 'CLOSED' ? (
                        <Badge data-testid="task-status">Закрыта</Badge>
                    ) : task.points && task.points > 0 ? (
                        <Badge variant="outline" data-testid="task-status">
                            Открыта
                        </Badge>
                    ) : null}
                </div>
            </header>

            {closeTaskError ? (
                <Alert
                    variant="destructive"
                    className="border-destructive/30 bg-destructive/10"
                >
                    <AlertDescription>{closeTaskError}</AlertDescription>
                </Alert>
            ) : null}

            {task.canClose && onCloseTask ? (
                <Button
                    type="button"
                    size="sm"
                    disabled={isClosingTask}
                    onClick={onCloseTask}
                >
                    {isClosingTask ? 'Закрываем…' : 'Закрыть задание'}
                </Button>
            ) : null}

            <div className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                {task.description ? (
                    task.description
                ) : (
                    <span className="text-muted-foreground">Описание не добавлено</span>
                )}
            </div>

            <TaskAttachments taskId={task.id} attachments={task.attachments} />

            {children}
        </div>
    )
}
