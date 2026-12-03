'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { forgotPasswordSchema, type ForgotPasswordInput } from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import { Input } from '@workspace/ui/components/input'
import { Label } from '@workspace/ui/components/label'
import { requestPasswordResetAction } from '@/actions/auth'
import { getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

export function ForgotPasswordForm() {
    const [message, setMessage] = useState<string>()
    const [devResetUrl, setDevResetUrl] = useState<string>()

    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm<ForgotPasswordInput>({
        resolver: createZodResolver<ForgotPasswordInput>(forgotPasswordSchema),
        defaultValues: { email: '' },
    })

    async function onSubmit(values: ForgotPasswordInput) {
        const result = await requestPasswordResetAction(values)
        if (!result.ok) {
            setMessage(result.formError)
            return
        }
        setMessage(result.message)
        setDevResetUrl(result.devResetUrl)
    }

    return (
        <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-2xl font-semibold">Сброс пароля</h1>
                <p className="text-sm text-muted-foreground">
                    Укажите email — мы отправим ссылку для установки нового пароля.
                </p>
            </div>

            {message ? (
                <p
                    className="rounded-lg bg-muted px-3 py-2 text-sm text-foreground"
                    role="status"
                >
                    {message}
                </p>
            ) : null}

            {devResetUrl ? (
                <p className="rounded-lg border border-dashed px-3 py-2 text-xs break-all text-muted-foreground">
                    Для проверки в dev:{' '}
                    <Link href={devResetUrl} className="underline underline-offset-4">
                        открыть ссылку сброса
                    </Link>
                </p>
            ) : null}

            <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    {...register('email')}
                />
                {getFieldErrorMessage(errors, 'email') ? (
                    <p className="text-sm text-destructive" role="alert">
                        {getFieldErrorMessage(errors, 'email')}
                    </p>
                ) : null}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
                Отправить ссылку
            </Button>

            <p className="text-center text-sm text-muted-foreground">
                Вспомнили пароль?{' '}
                <Link href="/login" className="text-foreground underline underline-offset-4">
                    Войти
                </Link>
            </p>
        </form>
    )
}
