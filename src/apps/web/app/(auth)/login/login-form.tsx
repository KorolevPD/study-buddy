'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { loginSchema, type LoginInput } from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import { Input } from '@workspace/ui/components/input'
import { Label } from '@workspace/ui/components/label'
import { loginAction } from '@/actions/auth'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

interface LoginFormProps {
    /** Куда вернуть пользователя после входа. */
    next: string
}

export function LoginForm({ next }: LoginFormProps) {
    const router = useRouter()
    const [formError, setFormError] = useState<string>()

    const {
        register,
        handleSubmit,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<LoginInput>({
        resolver: createZodResolver<LoginInput>(loginSchema),
        defaultValues: { email: '', password: '' },
    })

    async function onSubmit(values: LoginInput) {
        setFormError(undefined)
        const result = await loginAction({ ...values, next })
        if (!result.ok) {
            applyServerErrors<LoginInput>(setError, result.fieldErrors)
            if (result.formError) setFormError(result.formError)
            return
        }
        router.replace(result.redirectTo ?? '/dashboard')
        router.refresh()
    }

    return (
        <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-2xl font-semibold">Вход</h1>
                <p className="text-sm text-muted-foreground">
                    Войдите, чтобы открыть календарь заданий.
                </p>
            </div>

            {formError ? (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                    {formError}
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

            <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="password">Пароль</Label>
                    <Link
                        href="/forgot-password"
                        className="text-sm text-muted-foreground underline-offset-4 hover:underline"
                    >
                        Забыли пароль?
                    </Link>
                </div>
                <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    aria-invalid={Boolean(errors.password)}
                    {...register('password')}
                />
                {getFieldErrorMessage(errors, 'password') ? (
                    <p className="text-sm text-destructive" role="alert">
                        {getFieldErrorMessage(errors, 'password')}
                    </p>
                ) : null}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
                Войти
            </Button>

            <p className="text-center text-sm text-muted-foreground">
                Нет аккаунта?{' '}
                <Link href="/register" className="text-foreground underline underline-offset-4">
                    Зарегистрироваться
                </Link>
            </p>
        </form>
    )
}
