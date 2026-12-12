'use client'

import type { ReactNode } from 'react'
import { formatDateRangeLabel, type CalendarTask } from '@workspace/lib'
import {
    RiDeleteBin6Line,
    RiEditLine,
    RiExternalLinkLine,
} from '@remixicon/react'
import { Button } from '@workspace/ui/components/button'
import { cn } from '@workspace/ui/lib/utils'

export interface TaskInfoProps {
    task: CalendarTask
    /** Открыть форму редактирования (родитель решает, где её показать). */
    onEdit: () => void
    /** Открыть подтверждение удаления. */
    onDelete: () => void
    /** Показать ссылку на полную страницу задачи (в модальном окне). */
    onOpenPage?: () => void
    /**
     * Заголовок задачи. По умолчанию рендерится `h2`. В модальном окне
     * передаётся `DialogTitle`, чтобы диалог оставался доступным.
     */
    title?: ReactNode
    /** Дополнительные действия под командами (например, «Помощь ИИ»). */
    children?: ReactNode
    className?: string
}

/**
 * Общий блок «информация о задаче + команды».
 *
 * Используется и на полноценной странице `/tasks/<id>`, и в модальном окне
 * задачи, чтобы разметка не дублировалась. Родитель решает, как обрабатывать
 * редактирование и удаление.
 */
export function TaskInfo({
    task,
    onEdit,
    onDelete,
    onOpenPage,
    title,
    children,
    className,
}: TaskInfoProps) {
    return (
        <div
            data-slot="task-info"
            className={cn('flex h-full min-h-0 flex-col gap-4', className)}
        >
            <header className="flex flex-col gap-1.5">
                {title ?? (
                    <h1 className="break-words font-heading text-xl font-semibold tracking-tight">
                        {task.title}
                    </h1>
                )}
                <p className="text-sm text-muted-foreground">
                    {formatDateRangeLabel(task.startDate, task.endDate)}
                </p>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                {task.description ? (
                    task.description
                ) : (
                    <span className="text-muted-foreground">Описание не добавлено</span>
                )}
            </div>

            <div className="mt-auto flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                <Button type="button" variant="outline" onClick={onEdit}>
                    <RiEditLine aria-hidden="true" />
                    Редактировать
                </Button>
                <Button type="button" variant="destructive" onClick={onDelete}>
                    <RiDeleteBin6Line aria-hidden="true" />
                    Удалить
                </Button>
                {onOpenPage ? (
                    <Button type="button" variant="secondary" onClick={onOpenPage}>
                        <RiExternalLinkLine aria-hidden="true" />
                        Открыть страницу
                    </Button>
                ) : null}
            </div>

            {children}
        </div>
    )
}
