import { requireUser } from '@/lib/auth'

export default async function DashboardPage() {
    await requireUser('/dashboard')

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">
                    Календарь заданий
                </h1>
            </div>
            <section className="rounded-2xl border bg-card p-6 text-card-foreground">
                <p className="text-sm text-muted-foreground">
                    Календарь, задания и дедлайны появятся в следующих задачах.
                </p>
            </section>
        </div>
    )
}
