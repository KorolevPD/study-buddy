import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'

interface LoginPageProps {
    searchParams: Promise<{ next?: string; reset?: string }>
}

/**
 * Страница входа объединена с регистрацией на корневом маршруте `/`.
 * Сохраняем параметры `next` и `reset`, чтобы не ломать существующие сценарии.
 */
export default async function LoginPage({ searchParams }: LoginPageProps) {
    const params = await searchParams

    const user = await getCurrentUser()
    if (user) {
        redirect('/dashboard')
    }

    const query = new URLSearchParams()
    if (params.next) query.set('next', params.next)
    if (params.reset) query.set('reset', params.reset)

    const search = query.toString()
    redirect(search ? `/?${search}` : '/')
}
