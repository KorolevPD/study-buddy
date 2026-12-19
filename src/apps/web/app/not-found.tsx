import Link from 'next/link'
import { Badge } from '@workspace/ui/components/badge'
import { buttonVariants } from '@workspace/ui/components/button'

/** Заголовок вкладки 404: шаблон корневого layout добавит `| Study-Buddy`. */
export const metadata = { title: 'Страница не найдена' }

export default function NotFound() {
    return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
            <Badge variant="secondary">404</Badge>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
                Страница не найдена
            </h1>
            <p className="max-w-md text-muted-foreground">
                Возможно, страница была удалена или адрес указан с ошибкой.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
                <Link href="/" className={buttonVariants({ size: 'sm' })}>
                    На главную
                </Link>
                <Link
                    href="/login"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                    Войти
                </Link>
            </div>
        </main>
    )
}
