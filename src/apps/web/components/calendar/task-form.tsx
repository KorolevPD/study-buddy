'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import {
    TASK_ATTACHMENT_MAX_COUNT,
    TASK_DESCRIPTION_MAX_LENGTH,
    TASK_POINTS_MAX,
    TASK_POINTS_MIN,
    createTaskSchema,
    validateTaskAttachmentBatch,
    type CalendarTask,
    type TaskAttachmentMeta,
    type TaskFormInput,
} from '@workspace/lib'
import { RiDeleteBin6Line } from '@remixicon/react'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Field,
    FieldDescription,
    FieldError,
    FieldGroup,
    FieldLabel,
} from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@workspace/ui/components/select'
import { Textarea } from '@workspace/ui/components/textarea'
import {
    createTaskAction,
    deleteTaskAttachmentAction,
    estimateTaskPointsAction,
    recognizeTaskImageAction,
    updateTaskAction,
} from '@/actions/task'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'
import { taskAttachmentUrl } from '@/components/tasks/task-attachments'

export type TaskFormMode = 'create' | 'edit'

export interface TaskFormProps {
    mode: TaskFormMode
    /** Заполняется в режиме редактирования. */
    task?: CalendarTask
    /** Дата по умолчанию для создания из ячейки дня. */
    defaultDate?: string
    /** Сегодняшняя дата — резервное значение для пустой формы. */
    todayIso: string
    /** Показывать ли переключатель «Для всей группы» (TEACHER/HEADMAN/ADMIN). */
    canCreateGroup?: boolean
    /** Может ли пользователь выбрать любую группу для задания (TEACHER/ADMIN, Issue #81). */
    canChooseGroup?: boolean
    /** Может ли пользователь назначать поинты и запускать ИИ-оценку (Issue #81). */
    canManagePoints?: boolean
    /** Список всех учебных групп для выбора TEACHER/ADMIN (Issue #81). */
    groups?: readonly { id: string; name: string }[]
    onClose: () => void
    onSaved: (task: CalendarTask) => void
    /** Текст кнопки отмены. */
    cancelLabel?: string
}

interface SelectedAttachment {
    id: string
    file: File
    previewUrl: string
}

function createPreviewUrl(file: File): string {
    if (typeof URL.createObjectURL === 'function') {
        return URL.createObjectURL(file)
    }
    return ''
}

function revokePreviewUrl(url: string): void {
    if (url && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(url)
    }
}

/**
 * Форма задачи без собственного модального окна.
 *
 * Используется и в отдельном `TaskFormDialog`, и встроенно внутри модального
 * окна дня, чтобы не открывать вложенные окна. Изображения прикладываются
 * через `FormData` одной Server Action: вместе с заданием, без частично
 * записанных файлов (Issue #59).
 */
export function TaskForm({
    mode,
    task,
    defaultDate,
    todayIso,
    canCreateGroup = false,
    canChooseGroup = false,
    canManagePoints = false,
    groups = [],
    onClose,
    onSaved,
    cancelLabel = 'Отмена',
}: TaskFormProps) {
    const [formError, setFormError] = useState<string>()
    const [attachmentError, setAttachmentError] = useState<string>()
    const [recognitionError, setRecognitionError] = useState<string>()
    const [recognitionWarning, setRecognitionWarning] = useState<string>()
    const [isRecognizing, setIsRecognizing] = useState(false)
    const [pointsError, setPointsError] = useState<string>()
    const [pointsReasoning, setPointsReasoning] = useState<string>()
    const [isEstimatingPoints, setIsEstimatingPoints] = useState(false)
    const [existingAttachments, setExistingAttachments] = useState<TaskAttachmentMeta[]>(
        () => task?.attachments ?? []
    )
    const [newFiles, setNewFiles] = useState<SelectedAttachment[]>([])
    const newFilesRef = useRef<SelectedAttachment[]>([])

    const defaultValues = useMemo<TaskFormInput>(
        () => ({
            title: task?.title ?? '',
            description: task?.description ?? '',
            startDate: task?.startDate ?? defaultDate ?? todayIso,
            endDate: task?.endDate ?? defaultDate ?? todayIso,
            groupForAll: Boolean(task?.groupId),
            groupId: task?.groupId ?? '',
            points: task?.points ?? undefined,
        }),
        [task, defaultDate, todayIso]
    )

    const {
        register,
        control,
        handleSubmit,
        reset,
        setError,
        setValue,
        getValues,
        formState: { errors, isSubmitting },
    } = useForm<TaskFormInput>({
        resolver: createZodResolver<TaskFormInput>(createTaskSchema),
        defaultValues,
    })

    useEffect(() => {
        setFormError(undefined)
        setAttachmentError(undefined)
        setRecognitionError(undefined)
        setRecognitionWarning(undefined)
        setPointsError(undefined)
        setPointsReasoning(undefined)
        setExistingAttachments(task?.attachments ?? [])
        setNewFiles([])
        reset(defaultValues)
    }, [defaultValues, reset, task?.attachments])

    // Освобождаем blob-URL превью при размонтировании формы.
    useEffect(() => {
        newFilesRef.current = newFiles
    }, [newFiles])
    useEffect(
        () => () => {
            for (const entry of newFilesRef.current) revokePreviewUrl(entry.previewUrl)
        },
        []
    )

    function appendRecognizedText(text: string) {
        const current = getValues('description') ?? ''
        const separator = current.trim().length > 0 ? '\n\n' : ''
        const combined = `${current}${separator}${text}`

        if (combined.length > TASK_DESCRIPTION_MAX_LENGTH) {
            setRecognitionWarning(
                `Распознанный текст усечён до ${TASK_DESCRIPTION_MAX_LENGTH} символов`
            )
            setValue('description', combined.slice(0, TASK_DESCRIPTION_MAX_LENGTH), {
                shouldValidate: true,
                shouldDirty: true,
            })
            return
        }

        setRecognitionWarning(undefined)
        setValue('description', combined, { shouldValidate: true, shouldDirty: true })
    }

    async function recognizeFiles(entries: SelectedAttachment[]) {
        setRecognitionError(undefined)
        setIsRecognizing(true)

        try {
            // Последовательно, чтобы порядок текстов совпал с порядком
            // прикрепления изображений.
            for (const entry of entries) {
                const formData = new FormData()
                formData.append('file', entry.file)
                if (task?.id) formData.append('taskId', task.id)

                const result = await recognizeTaskImageAction(formData)
                if (!result.ok) {
                    setRecognitionError(result.formError)
                    continue
                }
                appendRecognizedText(result.text)
            }
        } finally {
            setIsRecognizing(false)
        }
    }

    async function handleEstimatePoints() {
        setPointsError(undefined)
        setIsEstimatingPoints(true)

        try {
            const title = (getValues('title') ?? '').trim()
            const description = (getValues('description') ?? '').trim()
            if (title.length === 0) {
                setPointsError('Укажите название задания перед ИИ-оценкой')
                return
            }

            const result = await estimateTaskPointsAction({ title, description })
            if (!result.ok) {
                setPointsError(result.formError)
                return
            }

            setPointsReasoning(result.reasoning)
            setValue('points', result.points, {
                shouldValidate: true,
                shouldDirty: true,
            })
        } finally {
            setIsEstimatingPoints(false)
        }
    }

    async function handleFilesChange(event: React.ChangeEvent<HTMLInputElement>) {
        const selected = Array.from(event.target.files ?? [])
        // Позволяет повторно выбрать тот же файл после удаления.
        event.target.value = ''
        if (selected.length === 0) return

        setAttachmentError(undefined)
        const existingTotalBytes =
            existingAttachments.reduce((total, item) => total + item.sizeBytes, 0) +
            newFiles.reduce((total, item) => total + item.file.size, 0)

        const validation = validateTaskAttachmentBatch({
            files: selected,
            existingCount: existingAttachments.length + newFiles.length,
            existingTotalBytes,
        })
        if (!validation.ok) {
            setAttachmentError(validation.message)
            return
        }

        const entries: SelectedAttachment[] = selected.map((file, index) => ({
            id: `${Date.now()}-${index}-${file.name}`,
            file,
            previewUrl: createPreviewUrl(file),
        }))
        setNewFiles((current) => [...current, ...entries])
        await recognizeFiles(entries)
    }

    function removeNewFile(entry: SelectedAttachment) {
        revokePreviewUrl(entry.previewUrl)
        setNewFiles((current) => current.filter((item) => item.id !== entry.id))
    }

    async function removeExistingAttachment(attachment: TaskAttachmentMeta) {
        if (!task) return
        setAttachmentError(undefined)

        const result = await deleteTaskAttachmentAction({
            taskId: task.id,
            attachmentId: attachment.id,
        })
        if (!result.ok) {
            setAttachmentError(result.formError ?? 'Не удалось удалить вложение')
            return
        }

        setExistingAttachments((current) =>
            current.filter((item) => item.id !== attachment.id)
        )
    }

    async function onSubmit(values: TaskFormInput) {
        setFormError(undefined)

        const formData = new FormData()
        if (mode === 'edit' && task) formData.append('id', task.id)
        formData.append('title', values.title)
        formData.append('description', values.description ?? '')
        formData.append('startDate', values.startDate)
        formData.append('endDate', values.endDate)
        if (canChooseGroup) {
            formData.append('groupId', values.groupId ?? '')
        } else if (values.groupForAll) {
            formData.append('groupForAll', 'true')
        }
        if (canManagePoints) {
            const pointsValue = values.points
            formData.append(
                'points',
                pointsValue === null || pointsValue === undefined
                    ? ''
                    : String(pointsValue)
            )
        }
        for (const entry of newFiles) formData.append('attachments', entry.file)

        const result =
            mode === 'create'
                ? await createTaskAction(formData)
                : await updateTaskAction(formData)

        if (!result.ok) {
            applyServerErrors<TaskFormInput>(setError, result.fieldErrors)
            if (result.formError) setFormError(result.formError)
            return
        }

        if (result.task) onSaved(result.task)
        onClose()
    }

    const titleError = getFieldErrorMessage(errors, 'title')
    const descriptionError = getFieldErrorMessage(errors, 'description')
    const startDateError = getFieldErrorMessage(errors, 'startDate')
    const endDateError = getFieldErrorMessage(errors, 'endDate')
    const groupIdError = getFieldErrorMessage(errors, 'groupId')
    const pointsFieldError = getFieldErrorMessage(errors, 'points')
    const totalAttachmentCount = existingAttachments.length + newFiles.length
    const attachmentHintId = 'task-attachments-hint'
    const attachmentErrorId = 'task-attachments-error'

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
                        aria-describedby={titleError ? 'task-title-error' : undefined}
                        {...register('title')}
                    />
                    <FieldError id="task-title-error">{titleError}</FieldError>
                </Field>

                <Field data-invalid={Boolean(errors.description)}>
                    <FieldLabel htmlFor="task-description">Описание</FieldLabel>
                    <Textarea
                        id="task-description"
                        aria-invalid={Boolean(errors.description)}
                        aria-describedby={
                            descriptionError ? 'task-description-error' : undefined
                        }
                        {...register('description')}
                    />
                    <FieldError id="task-description-error">{descriptionError}</FieldError>
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                    <Field data-invalid={Boolean(errors.startDate)}>
                        <FieldLabel htmlFor="task-start-date">Дата начала</FieldLabel>
                        <Input
                            id="task-start-date"
                            type="date"
                            aria-invalid={Boolean(errors.startDate)}
                            aria-describedby={
                                startDateError ? 'task-start-date-error' : undefined
                            }
                            {...register('startDate')}
                        />
                        <FieldError id="task-start-date-error">{startDateError}</FieldError>
                    </Field>

                    <Field data-invalid={Boolean(errors.endDate)}>
                        <FieldLabel htmlFor="task-end-date">Дата окончания</FieldLabel>
                        <Input
                            id="task-end-date"
                            type="date"
                            aria-invalid={Boolean(errors.endDate)}
                            aria-describedby={endDateError ? 'task-end-date-error' : undefined}
                            {...register('endDate')}
                        />
                        <FieldError id="task-end-date-error">{endDateError}</FieldError>
                    </Field>
                </div>

                {canChooseGroup ? (
                    <Field data-invalid={Boolean(errors.groupId)}>
                        <FieldLabel htmlFor="task-group">Группа</FieldLabel>
                        <Controller
                            control={control}
                            name="groupId"
                            render={({ field }) => (
                                <Select
                                    value={field.value ? field.value : null}
                                    onValueChange={(value) => field.onChange(value ?? '')}
                                    items={[
                                        { value: null, label: 'Личная задача' },
                                        ...groups.map((group) => ({
                                            value: group.id,
                                            label: group.name,
                                        })),
                                    ]}
                                >
                                    <SelectTrigger
                                        id="task-group"
                                        className="w-full"
                                        aria-label="Группа"
                                        aria-invalid={Boolean(errors.groupId)}
                                        aria-describedby={
                                            groupIdError ? 'task-group-error' : undefined
                                        }
                                        onBlur={field.onBlur}
                                    >
                                        <SelectValue placeholder="Личная задача" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value={null}>
                                            Личная задача
                                        </SelectItem>
                                        {groups.map((group) => (
                                            <SelectItem key={group.id} value={group.id}>
                                                {group.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        <FieldDescription>
                            Выберите любую учебную группу или оставьте личную задачу.
                        </FieldDescription>
                        <FieldError id="task-group-error">{groupIdError}</FieldError>
                    </Field>
                ) : canCreateGroup ? (
                    <Field orientation="horizontal">
                        <input
                            id="task-group-for-all"
                            type="checkbox"
                            className="size-4 accent-primary"
                            {...register('groupForAll')}
                        />
                        <div className="flex flex-col gap-1">
                            <FieldLabel htmlFor="task-group-for-all">Для всей группы</FieldLabel>
                            <FieldDescription>
                                Задание и изображения увидят все студенты вашей группы.
                            </FieldDescription>
                        </div>
                    </Field>
                ) : null}

                {canManagePoints ? (
                    <Field data-invalid={Boolean(pointsFieldError || pointsError)}>
                        <FieldLabel htmlFor="task-points">Поинты за задание</FieldLabel>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                            <Input
                                id="task-points"
                                type="number"
                                min={TASK_POINTS_MIN}
                                max={TASK_POINTS_MAX}
                                step={1}
                                inputMode="numeric"
                                aria-invalid={Boolean(pointsFieldError || pointsError)}
                                aria-describedby={
                                    pointsFieldError
                                        ? 'task-points-error'
                                        : 'task-points-ai-error'
                                }
                                {...register('points')}
                            />
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isEstimatingPoints}
                                onClick={() => void handleEstimatePoints()}
                            >
                                {isEstimatingPoints
                                    ? 'Оцениваем…'
                                    : 'Оценить поинты с ИИ'}
                            </Button>
                        </div>
                        <FieldDescription>
                            Укажите целое число поинтов для группового задания. ИИ
                            предложит оценку с обоснованием, её можно изменить перед
                            сохранением.
                        </FieldDescription>
                        <FieldError id="task-points-error">{pointsFieldError}</FieldError>
                        {pointsError ? (
                            <Alert
                                id="task-points-ai-error"
                                variant="destructive"
                                className="border-destructive/30 bg-destructive/10"
                            >
                                <AlertDescription>{pointsError}</AlertDescription>
                            </Alert>
                        ) : null}
                        {pointsReasoning ? (
                            <Alert data-testid="ai-points-reasoning">
                                <AlertDescription>
                                    Предложение ИИ: {pointsReasoning}
                                </AlertDescription>
                            </Alert>
                        ) : null}
                    </Field>
                ) : null}

                <Field data-invalid={Boolean(attachmentError)}>
                    <FieldLabel htmlFor="task-attachments">Изображения задания</FieldLabel>
                    <Input
                        id="task-attachments"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={isRecognizing}
                        aria-invalid={Boolean(attachmentError)}
                        aria-describedby={`${attachmentHintId}${
                            attachmentError ? ` ${attachmentErrorId}` : ''
                        }`}
                        onChange={handleFilesChange}
                    />
                    <FieldDescription id={attachmentHintId}>
                        JPG, PNG или WebP до 5 МБ. Не больше{' '}
                        {TASK_ATTACHMENT_MAX_COUNT} изображений и 15 МБ суммарно. Прикреплено:{' '}
                        {totalAttachmentCount}.
                    </FieldDescription>

                    {attachmentError ? (
                        <Alert
                            id={attachmentErrorId}
                            variant="destructive"
                            className="border-destructive/30 bg-destructive/10"
                        >
                            <AlertDescription>{attachmentError}</AlertDescription>
                        </Alert>
                    ) : null}

                    {isRecognizing ? (
                        <p role="status" className="text-sm text-muted-foreground">
                            Распознаём текст с изображения…
                        </p>
                    ) : null}

                    {recognitionError ? (
                        <Alert variant="destructive" className="border-destructive/30 bg-destructive/10">
                            <AlertDescription>{recognitionError}</AlertDescription>
                        </Alert>
                    ) : null}

                    {recognitionWarning ? (
                        <Alert>
                            <AlertDescription>{recognitionWarning}</AlertDescription>
                        </Alert>
                    ) : null}

                    {existingAttachments.length > 0 ? (
                        <ul className="flex flex-col gap-2" aria-label="Сохранённые изображения">
                            {existingAttachments.map((attachment, index) => (
                                <li
                                    key={attachment.id}
                                    className="flex items-center gap-3 rounded-lg border p-2"
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={taskAttachmentUrl(task?.id ?? '', attachment.id)}
                                        alt={`Вложение задания ${index + 1}`}
                                        className="size-12 rounded object-cover"
                                    />
                                    <span className="min-w-0 flex-1 truncate text-sm">
                                        Изображение {index + 1}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        aria-label={`Удалить вложение ${index + 1}`}
                                        onClick={() => void removeExistingAttachment(attachment)}
                                    >
                                        <RiDeleteBin6Line aria-hidden="true" />
                                        Удалить
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    ) : null}

                    {newFiles.length > 0 ? (
                        <ul className="flex flex-col gap-2" aria-label="Новые изображения">
                            {newFiles.map((entry, index) => (
                                <li
                                    key={entry.id}
                                    className="flex items-center gap-3 rounded-lg border p-2"
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={entry.previewUrl}
                                        alt={`Превью ${entry.file.name}`}
                                        className="size-12 rounded object-cover"
                                    />
                                    <span className="min-w-0 flex-1 truncate text-sm">
                                        {entry.file.name || `Изображение ${index + 1}`}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        aria-label={`Удалить вложение ${entry.file.name}`}
                                        onClick={() => removeNewFile(entry)}
                                    >
                                        <RiDeleteBin6Line aria-hidden="true" />
                                        Удалить
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </Field>
            </FieldGroup>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" onClick={onClose}>
                    {cancelLabel}
                </Button>
                <Button type="submit" disabled={isSubmitting || isRecognizing}>
                    {isSubmitting ? 'Сохранение…' : 'Сохранить'}
                </Button>
            </div>
        </form>
    )
}
