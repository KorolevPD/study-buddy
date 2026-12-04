'use client'

import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { createTaskSchema, type CalendarTask, type TaskFormInput } from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@workspace/ui/components/dialog'
import { Input } from '@workspace/ui/components/input'
import { Label } from '@workspace/ui/components/label'
import { Textarea } from '@workspace/ui/components/textarea'
import { createTaskAction, updateTaskAction } from '@/actions/task'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

export type TaskFormMode = 'create' | 'edit'

interface TaskFormDialogProps {
    open: boolean
    mode: TaskFormMode
    /** Заполняется в режиме редактирования. */
    task?: CalendarTask
    /** Дата по умолчанию для создания из ячейки дня. */
    defaultDate?: string
    /** Сегодняшняя дата — резервное значение для пустой формы. */
    todayIso: string
    onClose: () => void
    onSaved: (task: CalendarTask) => void
}

export function TaskFormDialog({
    open,
    mode,
    task,
    defaultDate,
    todayIso,
    onClose,
    onSaved,
}: TaskFormDialogProps) {
    const [formError, setFormError] = useState<string>()

    const defaultValues = useMemo<TaskFormInput>(
        () => ({
            title: task?.title ?? '',
            description: task?.description ?? '',
            startDate: task?.startDate ?? defaultDate ?? todayIso,
            endDate: task?.endDate ?? defaultDate ?? todayIso,
        }),
        [task, defaultDate, todayIso]
    )

    const {
        register,
        handleSubmit,
        reset,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<TaskFormInput>({
        resolver: createZodResolver<TaskFormInput>(createTaskSchema),
        defaultValues,
    })

    useEffect(() => {
        if (!open) return
        setFormError(undefined)
        reset(defaultValues)
    }, [open, defaultValues, reset])

    async function onSubmit(values: TaskFormInput) {
        setFormError(undefined)

        const result =
            mode === 'create'
                ? await createTaskAction(values)
                : await updateTaskAction({ id: task?.id, ...values })

        if (!result.ok) {
            applyServerErrors<TaskFormInput>(setError, result.fieldErrors)
            if (result.formError) setFormError(result.formError)
            return
        }

        if (result.task) onSaved(result.task)
        onClose()
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {mode === 'create' ? 'Новая задача' : 'Редактировать задачу'}
                    </DialogTitle>
                    <DialogDescription>
                        Укажите название, описание и период задачи.
                    </DialogDescription>
                </DialogHeader>

                <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
                    {formError ? (
                        <p className="text-sm text-destructive" role="alert">
                            {formError}
                        </p>
                    ) : null}

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="task-title">Название</Label>
                        <Input
                            id="task-title"
                            aria-invalid={Boolean(errors.title)}
                            {...register('title')}
                        />
                        {getFieldErrorMessage(errors, 'title') ? (
                            <p className="text-sm text-destructive" role="alert">
                                {getFieldErrorMessage(errors, 'title')}
                            </p>
                        ) : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="task-description">Описание</Label>
                        <Textarea
                            id="task-description"
                            aria-invalid={Boolean(errors.description)}
                            {...register('description')}
                        />
                        {getFieldErrorMessage(errors, 'description') ? (
                            <p className="text-sm text-destructive" role="alert">
                                {getFieldErrorMessage(errors, 'description')}
                            </p>
                        ) : null}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="task-start-date">Дата начала</Label>
                            <Input
                                id="task-start-date"
                                type="date"
                                aria-invalid={Boolean(errors.startDate)}
                                {...register('startDate')}
                            />
                            {getFieldErrorMessage(errors, 'startDate') ? (
                                <p className="text-sm text-destructive" role="alert">
                                    {getFieldErrorMessage(errors, 'startDate')}
                                </p>
                            ) : null}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="task-end-date">Дата окончания</Label>
                            <Input
                                id="task-end-date"
                                type="date"
                                aria-invalid={Boolean(errors.endDate)}
                                {...register('endDate')}
                            />
                            {getFieldErrorMessage(errors, 'endDate') ? (
                                <p className="text-sm text-destructive" role="alert">
                                    {getFieldErrorMessage(errors, 'endDate')}
                                </p>
                            ) : null}
                        </div>
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Отмена
                        </Button>
                        <Button type="submit" disabled={isSubmitting}>
                            {isSubmitting ? 'Сохранение…' : 'Сохранить'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
