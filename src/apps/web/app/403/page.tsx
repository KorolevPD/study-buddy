import Link from 'next/link'

export default function ForbiddenPage() {
    return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="text-sm font-medium text-muted-foreground">403</p>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">Доступ запрещён</h1>
            <p className="max-w-md text-muted-foreground">
                У вашей роли нет доступа к этому разделу. Если это ошибка, обратитесь к
                администратору.
            </p>
            <div className="flex gap-3">
                <Link
                    href="/dashboard"
                    className="text-sm text-foreground underline underline-offset-4"
                >
                    На главную
                </Link>
                <Link
                    href="/login"
                    className="text-sm text-muted-foreground underline underline-offset-4"
                >
                    Войти под другим аккаунтом
                </Link>
            </div>
        </main>
    )
}
