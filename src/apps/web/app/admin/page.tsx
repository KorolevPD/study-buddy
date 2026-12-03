import Link from 'next/link'
import { requireRole, ROLE_LABELS } from '@/lib/auth'

export default async function AdminPage() {
    const user = await requireRole(['ADMIN'], '/admin')

    return (
        <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 p-6">
            <div className="flex items-center justify-between gap-4">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">
                    Администрирование
                </h1>
                <Link
                    href="/dashboard"
                    className="text-sm text-muted-foreground underline-offset-4 hover:underline"
                >
                    На главную
                </Link>
            </div>
            <p className="text-muted-foreground">
                {user.name}, роль {ROLE_LABELS[user.role]}. Управление пользователями появится в
                следующих задачах.
            </p>
            <section className="rounded-2xl border bg-card p-6 text-card-foreground">
                <p className="text-sm text-muted-foreground">Раздел пока пуст.</p>
            </section>
        </main>
    )
}
