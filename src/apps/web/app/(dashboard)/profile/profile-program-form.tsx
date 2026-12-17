'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@workspace/ui/components/select'
import { updateStudentInfoAction } from '@/actions/profile'

export interface ProgramOption {
    id: string
    label: string
}

export interface GroupOption {
    id: string
    label: string
}

interface ProfileProgramFormProps {
    groups: GroupOption[]
    programs: ProgramOption[]
    currentGroupId: string | null
    currentProgramId: string | null
}

const SAVE_ERROR = 'Не удалось сохранить данные. Попробуйте снова.'

export function ProfileProgramForm({
    groups,
    programs,
    currentGroupId,
    currentProgramId,
}: ProfileProgramFormProps) {
    const router = useRouter()
    const availableGroupId =
        currentGroupId && groups.some((group) => group.id === currentGroupId)
            ? currentGroupId
            : null
    const availableProgramId =
        currentProgramId && programs.some((program) => program.id === currentProgramId)
            ? currentProgramId
            : null

    const [selectedGroupId, setSelectedGroupId] = useState<string | null>(availableGroupId)
    const [selectedProgramId, setSelectedProgramId] = useState<string | null>(
        availableProgramId
    )
    const [message, setMessage] = useState<string>()
    const [error, setError] = useState<string>()
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
    const [isSaving, setIsSaving] = useState(false)

    useEffect(() => {
        setSelectedGroupId(availableGroupId)
    }, [availableGroupId])

    useEffect(() => {
        setSelectedProgramId(availableProgramId)
    }, [availableProgramId])

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setIsSaving(true)
        setMessage(undefined)
        setError(undefined)
        setFieldErrors({})

        try {
            const result = await updateStudentInfoAction({
                groupId: selectedGroupId,
                programId: selectedProgramId,
            })

            if (!result.ok) {
                const nextFieldErrors = result.fieldErrors ?? {}
                setFieldErrors(nextFieldErrors)
                setError(
                    result.formError ??
                        nextFieldErrors.groupId ??
                        nextFieldErrors.programId ??
                        SAVE_ERROR
                )
                return
            }

            setMessage(result.message ?? 'Данные студента сохранены')
            router.refresh()
        } catch {
            setError(SAVE_ERROR)
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold">Информация о студенте</h2>
                <p className="text-sm text-muted-foreground">
                    Учебная группа и образовательная программа, на которой вы учитесь.
                </p>
            </div>

            {error ? (
                <Alert variant="destructive" className="border-destructive/30 bg-destructive/10">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            ) : null}
            {message ? (
                <Alert role="status">
                    <AlertDescription>{message}</AlertDescription>
                </Alert>
            ) : null}

            <FieldGroup className="gap-4">
                <Field data-invalid={Boolean(fieldErrors.groupId)}>
                    <FieldLabel htmlFor="profile-group">Группа</FieldLabel>
                    {groups.length === 0 ? (
                        <Empty className="items-start border border-dashed p-4 text-left">
                            <EmptyHeader className="items-start text-left">
                                <EmptyTitle>Группы ещё не заведены</EmptyTitle>
                                <EmptyDescription>
                                    Учебные группы ещё не заведены администратором. Выбор
                                    группы появится позже.
                                </EmptyDescription>
                            </EmptyHeader>
                        </Empty>
                    ) : (
                        <Select
                            value={selectedGroupId}
                            onValueChange={(value) => setSelectedGroupId(value)}
                            items={[
                                { value: null, label: 'Не назначена' },
                                ...groups.map((group) => ({
                                    value: group.id,
                                    label: group.label,
                                })),
                            ]}
                        >
                            <SelectTrigger
                                id="profile-group"
                                className="w-full"
                                aria-label="Группа"
                                aria-invalid={Boolean(fieldErrors.groupId)}
                            >
                                <SelectValue placeholder="Не назначена" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={null}>Не назначена</SelectItem>
                                {groups.map((group) => (
                                    <SelectItem key={group.id} value={group.id}>
                                        {group.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                    <FieldError>{fieldErrors.groupId}</FieldError>
                </Field>

                <Field data-invalid={Boolean(fieldErrors.programId)}>
                    <FieldLabel htmlFor="profile-program">Специальность</FieldLabel>
                    {programs.length === 0 ? (
                        <Empty className="items-start border border-dashed p-4 text-left">
                            <EmptyHeader className="items-start text-left">
                                <EmptyTitle>Программы ещё не загружены</EmptyTitle>
                                <EmptyDescription>
                                    Список образовательных программ пока не загружен.
                                    Выбор появится, когда администратор загрузит
                                    программы.
                                </EmptyDescription>
                            </EmptyHeader>
                        </Empty>
                    ) : (
                        <Select
                            value={selectedProgramId}
                            onValueChange={(value) => setSelectedProgramId(value)}
                            items={programs.map((program) => ({
                                value: program.id,
                                label: program.label,
                            }))}
                        >
                            <SelectTrigger
                                id="profile-program"
                                className="w-full"
                                aria-label="Специальность"
                                aria-invalid={Boolean(fieldErrors.programId)}
                            >
                                <SelectValue placeholder="Не выбрана" />
                            </SelectTrigger>
                            <SelectContent>
                                {programs.map((program) => (
                                    <SelectItem key={program.id} value={program.id}>
                                        {program.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                    <FieldError>{fieldErrors.programId}</FieldError>
                </Field>
            </FieldGroup>

            <div>
                <Button type="submit" disabled={isSaving}>
                    {isSaving ? 'Сохранение…' : 'Сохранить'}
                </Button>
            </div>
        </form>
    )
}
