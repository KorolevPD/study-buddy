'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { loginSchema, type LoginInput } from '@workspace/lib'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Field,
    FieldError,
    FieldGroup,
    FieldLabel,
} from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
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
                <Alert
                    variant="destructive"
                    className="border-destructive/30 bg-destructive/10"
                >
                    <AlertDescription>{formError}</AlertDescription>
                </Alert>
            ) : null}

            <FieldGroup className="gap-5">
                <Field data-invalid={Boolean(errors.email)}>
                    <FieldLabel htmlFor="email">Email</FieldLabel>
                    <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        aria-invalid={Boolean(errors.email)}
                        {...register('email')}
                    />
                    <FieldError>{getFieldErrorMessage(errors, 'email')}</FieldError>
                </Field>

                <Field data-invalid={Boolean(errors.password)}>
                    <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor="password">Пароль</FieldLabel>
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
                    <FieldError>{getFieldErrorMessage(errors, 'password')}</FieldError>
                </Field>
            </FieldGroup>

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
