'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { changePasswordSchema, type ChangePasswordInput } from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import { Input } from '@workspace/ui/components/input'
import { Label } from '@workspace/ui/components/label'
import { changePasswordAction } from '@/actions/profile'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

export function ChangePasswordForm() {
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
                <p className="text-sm text-destructive" role="alert">
                    {formError}
                </p>
            ) : null}
            {message ? (
                <p className="text-sm text-foreground" role="status">
                    {message}
                </p>
            ) : null}

            <div className="flex flex-col gap-1.5">
                <Label htmlFor="current-password">Текущий пароль</Label>
                <Input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    aria-invalid={Boolean(errors.currentPassword)}
                    {...register('currentPassword')}
                />
                {getFieldErrorMessage(errors, 'currentPassword') ? (
                    <p className="text-sm text-destructive" role="alert">
                        {getFieldErrorMessage(errors, 'currentPassword')}
                    </p>
                ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
                <Label htmlFor="new-password">Новый пароль</Label>
                <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={Boolean(errors.newPassword)}
                    {...register('newPassword')}
                />
                {getFieldErrorMessage(errors, 'newPassword') ? (
                    <p className="text-sm text-destructive" role="alert">
                        {getFieldErrorMessage(errors, 'newPassword')}
                    </p>
                ) : null}
            </div>

            <div>
                <Button type="submit" disabled={isSubmitting}>
                    Сменить пароль
                </Button>
            </div>
        </form>
    )
}
