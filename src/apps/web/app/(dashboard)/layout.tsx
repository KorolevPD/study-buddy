import Link from 'next/link'
import { requireUser, ROLE_LABELS } from '@/lib/auth'
import { LogoutButton } from '@/components/logout-button'

export default async function DashboardLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    const user = await requireUser()

    return (
        <div className="flex min-h-svh flex-col bg-background">
            <header className="border-b">
                <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 p-4">
                    <div className="flex items-center gap-5">
                        <Link href="/dashboard" className="font-heading text-lg font-semibold">
                            Study-Buddy
                        </Link>
                        <nav aria-label="Основная навигация" className="flex gap-3 text-sm">
                            <Link
                                href="/dashboard"
                                className="text-muted-foreground transition-colors hover:text-foreground"
                            >
                                Календарь
                            </Link>
                            <Link
                                href="/profile"
                                className="text-muted-foreground transition-colors hover:text-foreground"
                            >
                                Профиль
                            </Link>
                        </nav>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="text-sm text-muted-foreground">
                            {user.name} · {ROLE_LABELS[user.role]}
                        </span>
                        <LogoutButton />
                    </div>
                </div>
            </header>
            <main className="mx-auto w-full max-w-5xl flex-1 p-6">{children}</main>
        </div>
    )
}
