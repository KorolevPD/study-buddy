'use client'

import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { createTaskSchema, type CalendarTask, type TaskFormInput } from '@workspace/lib'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Field,
    FieldError,
    FieldGroup,
    FieldLabel,
} from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
import { Textarea } from '@workspace/ui/components/textarea'
import { createTaskAction, updateTaskAction } from '@/actions/task'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

export type TaskFormMode = 'create' | 'edit'

export interface TaskFormProps {
    mode: TaskFormMode
    /** Заполняется в режиме редактирования. */
    task?: CalendarTask
    /** Дата по умолчанию для создания из ячейки дня. */
    defaultDate?: string
    /** Сегодняшняя дата — резервное значение для пустой формы. */
    todayIso: string
    onClose: () => void
    onSaved: (task: CalendarTask) => void
    /** Текст кнопки отмены. */
    cancelLabel?: string
}

/**
 * Форма задачи без собственного модального окна.
 *
 * Используется и в отдельном `TaskFormDialog`, и встроенно внутри модального
 * окна дня, чтобы не открывать вложенные окна.
 */
export function TaskForm({
    mode,
    task,
    defaultDate,
    todayIso,
    onClose,
    onSaved,
    cancelLabel = 'Отмена',
}: TaskFormProps) {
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
        setFormError(undefined)
        reset(defaultValues)
    }, [defaultValues, reset])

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
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            {formError ? (
                <Alert variant="destructive" className="border-destructive/30 bg-destructive/10">
                    <AlertDescription>{formError}</AlertDescription>
                </Alert>
            ) : null}

            <FieldGroup className="gap-4">
                <Field data-invalid={Boolean(errors.title)}>
                    <FieldLabel htmlFor="task-title">Название</FieldLabel>
                    <Input
                        id="task-title"
                        aria-invalid={Boolean(errors.title)}
                        {...register('title')}
                    />
                    <FieldError>{getFieldErrorMessage(errors, 'title')}</FieldError>
                </Field>

                <Field data-invalid={Boolean(errors.description)}>
                    <FieldLabel htmlFor="task-description">Описание</FieldLabel>
                    <Textarea
                        id="task-description"
                        aria-invalid={Boolean(errors.description)}
                        {...register('description')}
                    />
                    <FieldError>{getFieldErrorMessage(errors, 'description')}</FieldError>
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                    <Field data-invalid={Boolean(errors.startDate)}>
                        <FieldLabel htmlFor="task-start-date">Дата начала</FieldLabel>
                        <Input
                            id="task-start-date"
                            type="date"
                            aria-invalid={Boolean(errors.startDate)}
                            {...register('startDate')}
                        />
                        <FieldError>{getFieldErrorMessage(errors, 'startDate')}</FieldError>
                    </Field>

                    <Field data-invalid={Boolean(errors.endDate)}>
                        <FieldLabel htmlFor="task-end-date">Дата окончания</FieldLabel>
                        <Input
                            id="task-end-date"
                            type="date"
                            aria-invalid={Boolean(errors.endDate)}
                            {...register('endDate')}
                        />
                        <FieldError>{getFieldErrorMessage(errors, 'endDate')}</FieldError>
                    </Field>
                </div>
            </FieldGroup>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" onClick={onClose}>
                    {cancelLabel}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Сохранение…' : 'Сохранить'}
                </Button>
            </div>
        </form>
    )
}
