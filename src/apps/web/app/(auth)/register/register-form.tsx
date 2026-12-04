'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { registerSchema, type RegisterInput } from '@workspace/lib'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import {
    Field,
    FieldDescription,
    FieldError,
    FieldGroup,
    FieldLabel,
} from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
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
                <Alert
                    variant="destructive"
                    className="border-destructive/30 bg-destructive/10"
                >
                    <AlertDescription>{formError}</AlertDescription>
                </Alert>
            ) : null}

            <FieldGroup className="gap-5">
                <Field data-invalid={Boolean(errors.name)}>
                    <FieldLabel htmlFor="name">Имя</FieldLabel>
                    <Input
                        id="name"
                        autoComplete="name"
                        aria-invalid={Boolean(errors.name)}
                        {...register('name')}
                    />
                    <FieldError>{getFieldErrorMessage(errors, 'name')}</FieldError>
                </Field>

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
                    <FieldLabel htmlFor="password">Пароль</FieldLabel>
                    <Input
                        id="password"
                        type="password"
                        autoComplete="new-password"
                        aria-invalid={Boolean(errors.password)}
                        {...register('password')}
                    />
                    <FieldDescription>Не короче 8 символов.</FieldDescription>
                    <FieldError>{getFieldErrorMessage(errors, 'password')}</FieldError>
                </Field>
            </FieldGroup>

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
