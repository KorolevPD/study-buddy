'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import {
    createGroupSchema,
    updateGroupSchema,
    type CreateGroupInput,
} from '@workspace/lib'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from '@workspace/ui/components/empty'
import {
    Field,
    FieldError,
    FieldGroup,
    FieldLabel,
} from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
import {
    createGroupAction,
    deleteGroupAction,
    renameGroupAction,
} from '@/actions/groups'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

export interface GroupRow {
    id: string
    name: string
}

interface Feedback {
    kind: 'ok' | 'error'
    text: string
}

interface GroupsAdminProps {
    groups: GroupRow[]
}

export function GroupsAdmin({ groups }: GroupsAdminProps) {
    const router = useRouter()
    const [feedback, setFeedback] = useState<Feedback | null>(null)
    const [formError, setFormError] = useState<string>()
    const [editingId, setEditingId] = useState<string | null>(null)
    const [editName, setEditName] = useState('')
    const [editError, setEditError] = useState<string>()
    const [pendingId, setPendingId] = useState<string | null>(null)

    const {
        register,
        handleSubmit,
        reset,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<CreateGroupInput>({
        resolver: createZodResolver<CreateGroupInput>(createGroupSchema),
        defaultValues: { name: '' },
    })

    async function onCreate(values: CreateGroupInput) {
        setFormError(undefined)
        const result = await createGroupAction(values)

        if (!result.ok) {
            applyServerErrors<CreateGroupInput>(setError, result.fieldErrors)
            if (result.formError) setFormError(result.formError)
            return
        }

        reset({ name: '' })
        setFeedback({ kind: 'ok', text: result.message ?? 'Группа создана' })
        router.refresh()
    }

    function startRename(group: GroupRow) {
        setEditingId(group.id)
        setEditName(group.name)
        setEditError(undefined)
    }

    function cancelRename() {
        setEditingId(null)
        setEditName('')
        setEditError(undefined)
    }

    async function submitRename(event: React.FormEvent<HTMLFormElement>, group: GroupRow) {
        event.preventDefault()
        setEditError(undefined)
        setFeedback(null)

        const parsed = updateGroupSchema.safeParse({ id: group.id, name: editName })
        if (!parsed.success) {
            setEditError(parsed.error.issues[0]?.message ?? 'Некорректное название группы')
            return
        }

        setPendingId(group.id)
        const result = await renameGroupAction(parsed.data)
        setPendingId(null)

        if (!result.ok) {
            setEditError(
                result.fieldErrors?.name ??
                    result.formError ??
                    'Не удалось переименовать группу'
            )
            return
        }

        setFeedback({ kind: 'ok', text: result.message ?? 'Группа переименована' })
        cancelRename()
        router.refresh()
    }

    async function handleDelete(group: GroupRow) {
        setPendingId(group.id)
        setFeedback(null)

        const result = await deleteGroupAction({ id: group.id })
        setPendingId(null)

        if (!result.ok) {
            setFeedback({
                kind: 'error',
                text:
                    result.fieldErrors?.id ??
                    result.formError ??
                    'Не удалось удалить группу',
            })
            return
        }

        if (editingId === group.id) cancelRename()
        setFeedback({ kind: 'ok', text: result.message ?? 'Группа удалена' })
        router.refresh()
    }

    return (
        <div className="flex flex-col gap-6">
            <form
                className="flex flex-col gap-3"
                onSubmit={handleSubmit(onCreate)}
                noValidate
            >
                {formError ? (
                    <Alert
                        variant="destructive"
                        className="border-destructive/30 bg-destructive/10"
                    >
                        <AlertDescription>{formError}</AlertDescription>
                    </Alert>
                ) : null}
                <FieldGroup className="gap-3">
                    <Field data-invalid={Boolean(errors.name)}>
                        <FieldLabel htmlFor="new-group-name">Название группы</FieldLabel>
                        <Input
                            id="new-group-name"
                            placeholder="Например, РИ-101"
                            aria-invalid={Boolean(errors.name)}
                            {...register('name')}
                        />
                        <FieldError>{getFieldErrorMessage(errors, 'name')}</FieldError>
                    </Field>
                </FieldGroup>
                <div>
                    <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? 'Создание…' : 'Добавить группу'}
                    </Button>
                </div>
            </form>

            {feedback ? (
                <Alert
                    role={feedback.kind === 'ok' ? 'status' : 'alert'}
                    variant={feedback.kind === 'error' ? 'destructive' : undefined}
                    className={
                        feedback.kind === 'error'
                            ? 'border-destructive/30 bg-destructive/10'
                            : undefined
                    }
                >
                    <AlertDescription>{feedback.text}</AlertDescription>
                </Alert>
            ) : null}

            {groups.length === 0 ? (
                <Empty className="border border-dashed p-6">
                    <EmptyHeader>
                        <EmptyTitle>Группы ещё не заведены</EmptyTitle>
                        <EmptyDescription>
                            Добавьте первую учебную группу, чтобы студенты могли выбрать её
                            в профиле.
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : (
                <ul className="flex flex-col divide-y divide-border/60" aria-label="Список групп">
                    {groups.map((group) => {
                        const isEditing = editingId === group.id
                        const isPending = pendingId === group.id

                        return (
                            <li
                                key={group.id}
                                className="flex flex-wrap items-center justify-between gap-3 py-3"
                            >
                                {isEditing ? (
                                    <form
                                        className="flex w-full flex-col gap-2"
                                        onSubmit={(event) => submitRename(event, group)}
                                        noValidate
                                    >
                                        <Field data-invalid={Boolean(editError)}>
                                            <FieldLabel htmlFor={`group-name-${group.id}`}>
                                                Новое название группы
                                            </FieldLabel>
                                            <Input
                                                id={`group-name-${group.id}`}
                                                aria-label={`Новое название группы ${group.name}`}
                                                value={editName}
                                                onChange={(event) =>
                                                    setEditName(event.target.value)
                                                }
                                                aria-invalid={Boolean(editError)}
                                            />
                                            <FieldError>{editError}</FieldError>
                                        </Field>
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                type="submit"
                                                size="sm"
                                                disabled={isPending}
                                            >
                                                Сохранить
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={cancelRename}
                                                disabled={isPending}
                                            >
                                                Отмена
                                            </Button>
                                        </div>
                                    </form>
                                ) : (
                                    <>
                                        <span className="font-medium">{group.name}</span>
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => startRename(group)}
                                                disabled={isPending}
                                                aria-label={`Переименовать группу ${group.name}`}
                                            >
                                                Переименовать
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="destructive"
                                                onClick={() => handleDelete(group)}
                                                disabled={isPending}
                                                aria-label={`Удалить группу ${group.name}`}
                                            >
                                                Удалить
                                            </Button>
                                        </div>
                                    </>
                                )}
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}
