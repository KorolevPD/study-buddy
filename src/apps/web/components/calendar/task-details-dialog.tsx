'use client'

import { useRouter } from 'next/navigation'
import { formatDateRangeLabel, type CalendarTask } from '@workspace/lib'
import {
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

import { TaskAttachments } from '../tasks/task-attachments'

interface TaskDetailsDialogProps {
    task: CalendarTask
    onClose: () => void
    onEdit: (task: CalendarTask) => void
    onDelete: (task: CalendarTask) => void
}

/** Мобильная карточка задачи: вертикальное описание, период и действия. */
export function TaskDetailsDialog({ task, onClose, onEdit, onDelete }: TaskDetailsDialogProps) {
    const router = useRouter()
    // Студент группы видит групповое задание только на чтение (Issue #59).
    const canEdit = task.canEdit !== false

    function handleOpenPage() {
        onClose()
        router.push(`/tasks/${task.id}`)
    }

    return (
        <Dialog
            open
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <DialogContent className="sm:max-w-6xl">
                <div data-slot="task-details-info" className="flex flex-col gap-4">
                    <DialogHeader>
                        <DialogTitle className="break-words text-xl">{task.title}</DialogTitle>
                        <DialogDescription className="flex flex-wrap items-center gap-2">
                            {formatDateRangeLabel(task.startDate, task.endDate)}
                            {task.groupId ? (
                                <Badge variant="secondary">Для всей группы</Badge>
                            ) : null}
                            {task.points && task.points > 0 ? (
                                <Badge variant="secondary">{task.points} поинтов</Badge>
                            ) : null}
                            {task.status === 'CLOSED' ? <Badge>Закрыта</Badge> : null}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                        {task.description ? (
                            task.description
                        ) : (
                            <span className="text-muted-foreground">Описание не добавлено</span>
                        )}
                    </div>

                    <TaskAttachments taskId={task.id} attachments={task.attachments} />

                    {canEdit ? (
                        <div className="mt-auto flex flex-wrap gap-2 sm:justify-end">
                            <Button
                                type="button"
                                variant="destructive"
                                onClick={() => onDelete(task)}
                            >
                                <RiDeleteBin6Line aria-hidden="true" />
                                Удалить
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onEdit(task)}
                            >
                                <RiEditLine aria-hidden="true" />
                                Редактировать
                            </Button>
                        </div>
                    ) : null}

                    <Button type="button" className="w-full" onClick={handleOpenPage}>
                        <RiExternalLinkLine aria-hidden="true" />
                        Открыть страницу с заданием
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
