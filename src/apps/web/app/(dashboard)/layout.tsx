import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { LogoutButton } from '@/components/logout-button'
import { ThemeToggle } from '@/components/theme-toggle'
import { UserAvatar } from '@/components/user-avatar'
import { buttonVariants } from '@workspace/ui/components/button'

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
                        <nav aria-label="Основная навигация" className="flex items-center gap-1">
                            <Link
                                href="/calendar"
                                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                            >
                                Календарь
                            </Link>
                            <Link
                                href="/profile"
                                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                            >
                                Профиль
                            </Link>
                        </nav>
                    </div>
                    <div className="flex items-center gap-3">
                        <UserAvatar name={user.name} avatarUrl={user.avatarUrl} />
                        <span className="text-sm font-medium">{user.name}</span>
                        <ThemeToggle />
                        <LogoutButton iconOnly />
                    </div>
                </div>
            </header>
            <main className="mx-auto w-full max-w-5xl flex-1 p-6">{children}</main>
        </div>
    )
}
