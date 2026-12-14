'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@workspace/ui/components/select'
import { updateProgramAction } from '@/actions/programs'

export interface ProgramOption {
    id: string
    label: string
}

interface ProfileProgramFormProps {
    programs: ProgramOption[]
    currentProgramId: string | null
}

export function ProfileProgramForm({ programs, currentProgramId }: ProfileProgramFormProps) {
    const router = useRouter()
    const [selected, setSelected] = useState<string | null>(currentProgramId)
    const [message, setMessage] = useState<string>()
    const [error, setError] = useState<string>()
    const [isSaving, setIsSaving] = useState(false)

    if (programs.length === 0) {
        return (
            <div className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold">Специальность</h2>
                <p className="text-sm text-muted-foreground">
                    Список образовательных программ пока не загружен. Выбор появится, когда
                    администратор загрузит программы.
                </p>
            </div>
        )
    }

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setIsSaving(true)
        setMessage(undefined)
        setError(undefined)

        const result = await updateProgramAction(selected)
        setIsSaving(false)

        if (!result.ok) {
            setError(result.formError ?? 'Не удалось сохранить специальность')
            return
        }

        setMessage(result.message ?? 'Специальность сохранена')
        router.refresh()
    }

    return (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold">Специальность</h2>
                <p className="text-sm text-muted-foreground">
                    Образовательная программа, на которой вы учитесь.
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

            <Select
                value={selected}
                onValueChange={(value) => setSelected(value)}
                items={programs.map((program) => ({
                    value: program.id,
                    label: program.label,
                }))}
            >
                <SelectTrigger className="w-full" aria-label="Специальность">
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

            <div>
                <Button type="submit" disabled={isSaving}>
                    {isSaving ? 'Сохранение…' : 'Сохранить специальность'}
                </Button>
            </div>
        </form>
    )
}
