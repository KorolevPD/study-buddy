'use client'

import { useEffect, useState } from 'react'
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

import { closeTaskAction, getPointRecipientsAction } from '@/actions/task'

interface CloseTaskDialogProps {
    task: CalendarTask
    /** Готовый список участников; если не передан — загружается по задаче. */
    recipients?: readonly PointRecipient[]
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
    const [loadedRecipients, setLoadedRecipients] = useState<readonly PointRecipient[] | null>(
        recipients ?? null
    )
    const [selectedIds, setSelectedIds] = useState<string[]>(() =>
        (recipients ?? []).map((recipient) => recipient.id)
    )
    const [isLoadingRecipients, setIsLoadingRecipients] = useState(recipients === undefined)
    const [loadError, setLoadError] = useState<string>()
    const [isClosing, setIsClosing] = useState(false)
    const [formError, setFormError] = useState<string>()

    useEffect(() => {
        if (recipients !== undefined) return

        let cancelled = false
        async function loadRecipients() {
            setIsLoadingRecipients(true)
            const result = await getPointRecipientsAction(task.id)
            if (cancelled) return
            setIsLoadingRecipients(false)

            if (!result.ok) {
                setLoadError(result.formError)
                return
            }

            setLoadedRecipients(result.recipients)
            setSelectedIds(result.recipients.map((recipient) => recipient.id))
        }

        void loadRecipients()
        return () => {
            cancelled = true
        }
    }, [recipients, task.id])

    const recipientList = loadedRecipients ?? []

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

                {isLoadingRecipients ? (
                    <p className="text-sm text-muted-foreground" role="status">
                        Загружаем участников…
                    </p>
                ) : recipientList.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        В группе нет студентов и старосты.
                    </p>
                ) : (
                    <div
                        role="group"
                        aria-label="Получатели поинтов"
                        className="flex max-h-72 flex-col gap-2 overflow-y-auto"
                    >
                        {recipientList.map((recipient) => (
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

                {formError || loadError ? (
                    <Alert
                        variant="destructive"
                        className="border-destructive/30 bg-destructive/10"
                    >
                        <AlertDescription>{formError ?? loadError}</AlertDescription>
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
                        disabled={isClosing || isLoadingRecipients || Boolean(loadError)}
                        onClick={() => void handleConfirm()}
                    >
                        {isClosing ? 'Закрываем…' : 'Подтвердить закрытие'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
