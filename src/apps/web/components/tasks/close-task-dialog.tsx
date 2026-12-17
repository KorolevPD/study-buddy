'use client'

import { useState } from 'react'
import {
    CLOSE_TASK_NO_RECIPIENTS_ERROR,
    ROLE_LABELS,
    type CalendarTask,
    type PointRecipient,
} from '@workspace/lib'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@workspace/ui/components/dialog'

import { closeTaskAction } from '@/actions/task'

interface CloseTaskDialogProps {
    task: CalendarTask
    recipients: readonly PointRecipient[]
    onClose: () => void
    onClosed: () => void
}

/**
 * Закрытие группового задания с выбором получателей поинтов (Issue #88).
 * По умолчанию отмечены все участники; без единого выбранного студента
 * закрытие не отправляется.
 */
export function CloseTaskDialog({
    task,
    recipients,
    onClose,
    onClosed,
}: CloseTaskDialogProps) {
    const [selectedIds, setSelectedIds] = useState<string[]>(() =>
        recipients.map((recipient) => recipient.id)
    )
    const [isClosing, setIsClosing] = useState(false)
    const [formError, setFormError] = useState<string>()

    function toggleRecipient(id: string) {
        setFormError(undefined)
        setSelectedIds((current) =>
            current.includes(id)
                ? current.filter((recipientId) => recipientId !== id)
                : [...current, id]
        )
    }

    async function handleConfirm() {
        setFormError(undefined)
        if (selectedIds.length === 0) {
            setFormError(CLOSE_TASK_NO_RECIPIENTS_ERROR)
            return
        }

        setIsClosing(true)
        const result = await closeTaskAction({ id: task.id, recipientIds: selectedIds })
        setIsClosing(false)

        if (!result.ok) {
            setFormError(result.formError ?? 'Не удалось закрыть задание')
            return
        }

        onClosed()
        onClose()
    }

    return (
        <Dialog
            open
            onOpenChange={(nextOpen) => {
                if (!nextOpen && !isClosing) onClose()
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Закрыть задание</DialogTitle>
                    <DialogDescription>
                        Задание «{task.title}». Выберите, кому начислить{' '}
                        {task.points ?? 0} поинтов.
                    </DialogDescription>
                </DialogHeader>

                {recipients.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        В группе нет студентов и старосты.
                    </p>
                ) : (
                    <div
                        role="group"
                        aria-label="Получатели поинтов"
                        className="flex max-h-72 flex-col gap-2 overflow-y-auto"
                    >
                        {recipients.map((recipient) => (
                            <label
                                key={recipient.id}
                                htmlFor={`close-task-recipient-${recipient.id}`}
                                className="flex items-center gap-3 rounded-lg border p-2 text-sm"
                            >
                                <input
                                    id={`close-task-recipient-${recipient.id}`}
                                    type="checkbox"
                                    className="size-4 accent-primary"
                                    checked={selectedIds.includes(recipient.id)}
                                    onChange={() => toggleRecipient(recipient.id)}
                                />
                                <span>{recipient.name}</span>
                                <span className="text-muted-foreground">
                                    {ROLE_LABELS[recipient.role]}
                                </span>
                            </label>
                        ))}
                    </div>
                )}

                {formError ? (
                    <Alert
                        variant="destructive"
                        className="border-destructive/30 bg-destructive/10"
                    >
                        <AlertDescription>{formError}</AlertDescription>
                    </Alert>
                ) : null}

                <DialogFooter>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={isClosing}
                        onClick={onClose}
                    >
                        Отмена
                    </Button>
                    <Button
                        type="button"
                        disabled={isClosing}
                        onClick={() => void handleConfirm()}
                    >
                        {isClosing ? 'Закрываем…' : 'Подтвердить закрытие'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
