import Link from 'next/link'
import { ResetPasswordForm } from './reset-password-form'

interface ResetPasswordPageProps {
    searchParams: Promise<{ token?: string }>
}

/** Заголовок вкладки: «Новый пароль». */
export const metadata = { title: 'Новый пароль' }

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
    const { token } = await searchParams

    if (!token) {
        return (
            <div className="flex flex-col gap-4">
                <h1 className="font-heading text-2xl font-semibold">Ссылка недействительна</h1>
                <p className="text-sm text-muted-foreground">
                    В ссылке отсутствует токен сброса пароля. Запросите новую ссылку.
                </p>
                <Link
                    href="/forgot-password"
                    className="text-sm text-foreground underline underline-offset-4"
                >
                    Запросить новую ссылку
                </Link>
            </div>
        )
    }

    return <ResetPasswordForm token={token} />
}
