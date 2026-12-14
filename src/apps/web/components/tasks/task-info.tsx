'use client'

import type { ReactNode } from 'react'
import { formatDateRangeLabel, type CalendarTask } from '@workspace/lib'
import { RiDeleteBin6Line, RiEditLine } from '@remixicon/react'
import { cn } from '@workspace/ui/lib/utils'

import { IconActionButton } from '../common/icon-action-button'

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
}: TaskInfoProps) {
    return (
        <div
            data-slot="task-info"
            className={cn('relative flex h-full min-h-0 flex-col gap-4', className)}
        >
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

            <header className="flex flex-col gap-1.5 pe-20">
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

            {children}
        </div>
    )
}
