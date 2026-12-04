import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { LogoutButton } from '@/components/logout-button'
import { UserAvatar } from '@/components/user-avatar'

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
                                href="/calendar"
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
                        <div className="flex items-center gap-2">
                            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} />
                            <span className="text-sm font-medium">{user.name}</span>
                        </div>
                        <LogoutButton iconOnly />
                    </div>
                </div>
            </header>
            <main className="mx-auto w-full max-w-5xl flex-1 p-6">{children}</main>
        </div>
    )
}
