import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'

/** Заголовок вкладки: «Регистрация». */
export const metadata = { title: 'Регистрация' }

/**
 * Страница регистрации объединена с входом на корневом маршруте `/`.
 * `mode=register` сразу открывает вкладку «Зарегистрироваться».
 */
export default async function RegisterPage() {
    const user = await getCurrentUser()
    if (user) {
        redirect('/dashboard')
    }

    redirect('/?mode=register')
}
