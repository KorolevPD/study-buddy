'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { updateNameSchema, type UpdateNameInput } from '@workspace/lib'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Field,
    FieldError,
    FieldGroup,
    FieldLabel,
} from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
import { updateNameAction } from '@/actions/profile'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

interface ProfileNameFormProps {
    defaultName: string
}

export function ProfileNameForm({ defaultName }: ProfileNameFormProps) {
    const router = useRouter()
    const [message, setMessage] = useState<string>()
    const [formError, setFormError] = useState<string>()

    const {
        register,
        handleSubmit,
        reset,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<UpdateNameInput>({
        resolver: createZodResolver<UpdateNameInput>(updateNameSchema),
        defaultValues: { name: defaultName },
    })

    useEffect(() => {
        reset({ name: defaultName })
    }, [defaultName, reset])

    async function onSubmit(values: UpdateNameInput) {
        setMessage(undefined)
        setFormError(undefined)
        const result = await updateNameAction(values)
        if (!result.ok) {
            applyServerErrors<UpdateNameInput>(setError, result.fieldErrors)
            if (result.formError) setFormError(result.formError)
            return
        }
        setMessage(result.message ?? 'Имя сохранено')
        router.refresh()
    }

    return (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold">Имя</h2>
                <p className="text-sm text-muted-foreground">Как вас называть в сервисе.</p>
            </div>

            {formError ? (
                <Alert
                    variant="destructive"
                    className="border-destructive/30 bg-destructive/10"
                >
                    <AlertDescription>{formError}</AlertDescription>
                </Alert>
            ) : null}
            {message ? (
                <Alert role="status">
                    <AlertDescription>{message}</AlertDescription>
                </Alert>
            ) : null}

            <FieldGroup className="gap-4">
                <Field data-invalid={Boolean(errors.name)}>
                    <FieldLabel htmlFor="profile-name">Имя</FieldLabel>
                    <Input
                        id="profile-name"
                        autoComplete="name"
                        aria-invalid={Boolean(errors.name)}
                        {...register('name')}
                    />
                    <FieldError>{getFieldErrorMessage(errors, 'name')}</FieldError>
                </Field>
            </FieldGroup>

            <div>
                <Button type="submit" disabled={isSubmitting}>
                    Сохранить имя
                </Button>
            </div>
        </form>
    )
}
