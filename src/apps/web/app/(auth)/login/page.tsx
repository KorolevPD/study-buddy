import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'

interface LoginPageProps {
    searchParams: Promise<{ next?: string; reset?: string }>
}

/** Заголовок вкладки: «Вход». */
export const metadata = { title: 'Вход' }

/**
 * Страница входа объединена с регистрацией на корневом маршруте `/`.
 * Сохраняем параметры `next` и `reset`, чтобы не ломать существующие сценарии.
 * `mode=login` нужен, чтобы после перенаправления вкладка получила заголовок
 * «Вход | Study-Buddy» (Issue #98).
 */
export default async function LoginPage({ searchParams }: LoginPageProps) {
    const params = await searchParams

    const user = await getCurrentUser()
    if (user) {
        redirect('/dashboard')
    }

    const query = new URLSearchParams()
    query.set('mode', 'login')
    if (params.next) query.set('next', params.next)
    if (params.reset) query.set('reset', params.reset)

    redirect(`/?${query.toString()}`)
}
