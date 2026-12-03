'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { registerSchema, type RegisterInput } from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import { Input } from '@workspace/ui/components/input'
import { Label } from '@workspace/ui/components/label'
import { registerAction } from '@/actions/auth'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

export function RegisterForm() {
    const router = useRouter()
    const [formError, setFormError] = useState<string>()

    const {
        register,
        handleSubmit,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<RegisterInput>({
        resolver: createZodResolver<RegisterInput>(registerSchema),
        defaultValues: { name: '', email: '', password: '' },
    })

    async function onSubmit(values: RegisterInput) {
        setFormError(undefined)
        const result = await registerAction(values)
        if (!result.ok) {
            applyServerErrors<RegisterInput>(setError, result.fieldErrors)
            if (result.formError) setFormError(result.formError)
            return
        }
        router.replace(result.redirectTo ?? '/dashboard')
        router.refresh()
    }

    return (
        <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-2xl font-semibold">Регистрация</h1>
                <p className="text-sm text-muted-foreground">
                    Создайте аккаунт студента — доступ откроется сразу.
                </p>
            </div>

            {formError ? (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                    {formError}
                </p>
            ) : null}

            <div className="flex flex-col gap-1.5">
                <Label htmlFor="name">Имя</Label>
                <Input
                    id="name"
                    autoComplete="name"
                    aria-invalid={Boolean(errors.name)}
                    {...register('name')}
                />
                {getFieldErrorMessage(errors, 'name') ? (
                    <p className="text-sm text-destructive" role="alert">
                        {getFieldErrorMessage(errors, 'name')}
                    </p>
                ) : null}
            </div>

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
                <Label htmlFor="password">Пароль</Label>
                <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={Boolean(errors.password)}
                    {...register('password')}
                />
                <p className="text-xs text-muted-foreground">Не короче 8 символов.</p>
                {getFieldErrorMessage(errors, 'password') ? (
                    <p className="text-sm text-destructive" role="alert">
                        {getFieldErrorMessage(errors, 'password')}
                    </p>
                ) : null}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
                Зарегистрироваться
            </Button>

            <p className="text-center text-sm text-muted-foreground">
                Уже есть аккаунт?{' '}
                <Link href="/login" className="text-foreground underline underline-offset-4">
                    Войти
                </Link>
            </p>
        </form>
    )
}
