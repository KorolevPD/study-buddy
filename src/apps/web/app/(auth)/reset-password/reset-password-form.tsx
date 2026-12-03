'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { resetPasswordSchema, type ResetPasswordInput } from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import { Input } from '@workspace/ui/components/input'
import { Label } from '@workspace/ui/components/label'
import { resetPasswordAction } from '@/actions/auth'
import { applyServerErrors, getFieldErrorMessage } from '@/lib/form'
import { createZodResolver } from '@/lib/zod-resolver'

interface ResetPasswordFormProps {
    token: string
}

type ResetPasswordValues = Omit<ResetPasswordInput, 'token'>

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
    const router = useRouter()
    const [formError, setFormError] = useState<string>()

    const schema = {
        safeParse: (input: unknown) =>
            resetPasswordSchema.safeParse({ ...(input as object), token }),
    }

    const {
        register,
        handleSubmit,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<ResetPasswordValues>({
        resolver: createZodResolver<ResetPasswordValues>(schema),
        defaultValues: { password: '' },
    })

    async function onSubmit(values: ResetPasswordValues) {
        setFormError(undefined)
        const result = await resetPasswordAction({ token, password: values.password })
        if (!result.ok) {
            applyServerErrors<ResetPasswordValues>(setError, result.fieldErrors)
            if (result.formError) setFormError(result.formError)
            return
        }
        router.replace(result.redirectTo ?? '/login')
        router.refresh()
    }

    return (
        <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-2xl font-semibold">Новый пароль</h1>
                <p className="text-sm text-muted-foreground">
                    Придумайте новый пароль. Ссылка одноразовая и действует 1 час.
                </p>
            </div>

            {formError ? (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                    {formError}
                </p>
            ) : null}

            <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">Новый пароль</Label>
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
                Сохранить пароль
            </Button>

            <p className="text-center text-sm text-muted-foreground">
                <Link href="/login" className="text-foreground underline underline-offset-4">
                    Вернуться к входу
                </Link>
            </p>
        </form>
    )
}
