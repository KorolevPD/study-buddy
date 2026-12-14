'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { changePasswordSchema, type ChangePasswordInput } from '@workspace/lib'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Field,
    FieldError,
    FieldGroup,
    FieldLabel,
} from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
import { changePasswordAction } from '@/actions/profile'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

export function ChangePasswordForm({ redirectTo }: { redirectTo?: string } = {}) {
    const router = useRouter()
    const [message, setMessage] = useState<string>()
    const [formError, setFormError] = useState<string>()

    const {
        register,
        handleSubmit,
        reset,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<ChangePasswordInput>({
        resolver: createZodResolver<ChangePasswordInput>(changePasswordSchema),
        defaultValues: { currentPassword: '', newPassword: '' },
    })

    async function onSubmit(values: ChangePasswordInput) {
        setMessage(undefined)
        setFormError(undefined)
        const result = await changePasswordAction(values)
        if (!result.ok) {
            applyServerErrors<ChangePasswordInput>(setError, result.fieldErrors)
            if (result.formError) setFormError(result.formError)
            return
        }
        setMessage(result.message ?? 'Пароль изменён')
        reset({ currentPassword: '', newPassword: '' })
        if (redirectTo) {
            router.replace(redirectTo)
        } else {
            router.refresh()
        }
    }

    return (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold">Пароль</h2>
                <p className="text-sm text-muted-foreground">
                    Для смены пароля подтвердите текущий.
                </p>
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
                <Field data-invalid={Boolean(errors.currentPassword)}>
                    <FieldLabel htmlFor="current-password">Текущий пароль</FieldLabel>
                    <Input
                        id="current-password"
                        type="password"
                        autoComplete="current-password"
                        aria-invalid={Boolean(errors.currentPassword)}
                        {...register('currentPassword')}
                    />
                    <FieldError>
                        {getFieldErrorMessage(errors, 'currentPassword')}
                    </FieldError>
                </Field>

                <Field data-invalid={Boolean(errors.newPassword)}>
                    <FieldLabel htmlFor="new-password">Новый пароль</FieldLabel>
                    <Input
                        id="new-password"
                        type="password"
                        autoComplete="new-password"
                        aria-invalid={Boolean(errors.newPassword)}
                        {...register('newPassword')}
                    />
                    <FieldError>{getFieldErrorMessage(errors, 'newPassword')}</FieldError>
                </Field>
            </FieldGroup>

            <div>
                <Button type="submit" disabled={isSubmitting}>
                    Сменить пароль
                </Button>
            </div>
        </form>
    )
}
