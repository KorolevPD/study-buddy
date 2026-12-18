import Link from 'next/link'
import { Badge } from '@workspace/ui/components/badge'
import { buttonVariants } from '@workspace/ui/components/button'

/** Заголовок вкладки: «Доступ запрещён». */
export const metadata = { title: 'Доступ запрещён' }

export default function ForbiddenPage() {
    return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
            <Badge variant="secondary">403</Badge>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">Доступ запрещён</h1>
            <p className="max-w-md text-muted-foreground">
                У вашей роли нет доступа к этому разделу. Если это ошибка, обратитесь к
                администратору.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
                <Link href="/dashboard" className={buttonVariants({ size: 'sm' })}>
                    На главную
                </Link>
                <Link
                    href="/login"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                    Войти под другим аккаунтом
                </Link>
            </div>
        </main>
    )
}
