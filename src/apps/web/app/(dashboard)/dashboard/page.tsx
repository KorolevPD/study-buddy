import { requireUser, ROLE_LABELS } from '@/lib/auth'

export default async function DashboardPage() {
    const user = await requireUser('/dashboard')

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">
                    Календарь заданий
                </h1>
                <p className="text-muted-foreground">
                    {user.name}, ваша роль — {ROLE_LABELS[user.role]}.
                </p>
            </div>
            <section className="rounded-2xl border bg-card p-6 text-card-foreground">
                <p className="text-sm text-muted-foreground">
                    Календарь, задания и дедлайны появятся в следующих задачах.
                </p>
            </section>
        </div>
    )
}
