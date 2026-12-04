'use client'

import { useState } from 'react'
import type { CalendarTask } from '@workspace/lib'
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@workspace/ui/components/alert-dialog'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import { deleteTaskAction } from '@/actions/task'

interface DeleteTaskDialogProps {
    task: CalendarTask
    onClose: () => void
    onDeleted: (id: string) => void
}

/** Подтверждение удаления задачи. */
export function DeleteTaskDialog({ task, onClose, onDeleted }: DeleteTaskDialogProps) {
    const [isDeleting, setIsDeleting] = useState(false)
    const [formError, setFormError] = useState<string>()

    async function handleDelete() {
        setFormError(undefined)
        setIsDeleting(true)
        const result = await deleteTaskAction({ id: task.id })
        setIsDeleting(false)

        if (!result.ok) {
            setFormError(result.formError ?? 'Не удалось удалить задачу')
            return
        }

        onDeleted(task.id)
        onClose()
    }

    return (
        <AlertDialog
            open
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Удалить задачу?</AlertDialogTitle>
                    <AlertDialogDescription>
                        Задача «{task.title}» будет удалена без возможности восстановления.
                    </AlertDialogDescription>
                </AlertDialogHeader>

                {formError ? (
                    <Alert
                        variant="destructive"
                        className="border-destructive/30 bg-destructive/10"
                    >
                        <AlertDescription>{formError}</AlertDescription>
                    </Alert>
                ) : null}

                <AlertDialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        Отмена
                    </Button>
                    <Button
                        type="button"
                        variant="destructive"
                        disabled={isDeleting}
                        onClick={handleDelete}
                    >
                        {isDeleting ? 'Удаление…' : 'Удалить'}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
