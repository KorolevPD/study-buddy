import { redirect } from 'next/navigation'
import { resolveRedirectPath } from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import { LoginForm } from './login-form'

interface LoginPageProps {
    searchParams: Promise<{ next?: string; reset?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
    const params = await searchParams
    const user = await getCurrentUser()
    if (user) {
        redirect('/dashboard')
    }

    return (
        <div className="flex flex-col gap-4">
            {params.reset === '1' ? (
                <p
                    className="rounded-lg bg-muted px-3 py-2 text-sm text-foreground"
                    role="status"
                >
                    Пароль изменён. Войдите с новым паролем.
                </p>
            ) : null}
            <LoginForm next={resolveRedirectPath(params.next)} />
        </div>
    )
}
