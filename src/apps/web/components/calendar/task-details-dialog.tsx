'use client'

import { formatDateRangeLabel, type CalendarTask } from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@workspace/ui/components/dialog'

interface TaskDetailsDialogProps {
    task: CalendarTask
    onClose: () => void
    onEdit: (task: CalendarTask) => void
    onDelete: (task: CalendarTask) => void
}

/** Карточка задачи: полное описание, период и действия. */
export function TaskDetailsDialog({ task, onClose, onEdit, onDelete }: TaskDetailsDialogProps) {
    return (
        <Dialog
            open
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="break-words">{task.title}</DialogTitle>
                    <DialogDescription>
                        {formatDateRangeLabel(task.startDate, task.endDate)}
                    </DialogDescription>
                </DialogHeader>

                <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                    {task.description ? task.description : (
                        <span className="text-muted-foreground">Описание не добавлено</span>
                    )}
                </div>

                <DialogFooter>
                    <Button type="button" variant="destructive" onClick={() => onDelete(task)}>
                        Удалить
                    </Button>
                    <Button type="button" onClick={() => onEdit(task)}>
                        Редактировать
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
