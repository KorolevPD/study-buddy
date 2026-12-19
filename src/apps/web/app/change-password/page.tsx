import { redirect } from 'next/navigation'
import { Card, CardContent } from '@workspace/ui/components/card'
import { LogoutButton } from '@/components/logout-button'
import { CHANGE_PASSWORD_PATH, getCurrentUser } from '@/lib/auth'
import { ChangePasswordForm } from '@/app/(dashboard)/profile/change-password-form'

/** Заголовок вкладки: «Смена пароля». */
export const metadata = { title: 'Смена пароля' }

export default async function ChangePasswordPage() {
    const user = await getCurrentUser()
    if (!user) {
        redirect(`/login?next=${encodeURIComponent(CHANGE_PASSWORD_PATH)}`)
    }

    // Страница нужна только при обязательной смене пароля после развёртывания.
    if (!user.mustChangePassword) {
        redirect('/dashboard')
    }

    return (
        <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 p-6">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">
                    Смена пароля
                </h1>
                <p className="text-muted-foreground">
                    Чтобы продолжить, смените пароль, установленный при развёртывании.
                </p>
            </div>

            <Card>
                <CardContent>
                    <ChangePasswordForm redirectTo="/dashboard" />
                </CardContent>
            </Card>

            <div className="flex justify-center">
                <LogoutButton />
            </div>
        </main>
    )
}
