import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { LogoutButton } from '@/components/logout-button'
import { ThemeToggle } from '@/components/theme-toggle'
import { UserAvatar } from '@/components/user-avatar'
import { cn } from '@workspace/ui/lib/utils'
import { buttonVariants } from '@workspace/ui/components/button'

/**
 * Двухцветная иконка календаря для шапки.
 *
 * Заливка корпуса берётся из семантического токена `background`, поэтому
 * она автоматически светлая в светлой теме и тёмная в тёмной. Контур
 * календаря окрашен основным акцентом сайта (`primary` — лаймовый).
 */
function CalendarIcon({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            data-testid="calendar-icon"
            className={cn('size-5', className)}
        >
            <rect
                data-testid="calendar-icon-outline"
                x="3"
                y="5"
                width="18"
                height="16"
                rx="3"
                strokeWidth={1.75}
                className="fill-background stroke-primary"
            />
            <path
                d="M8 3v4M16 3v4"
                strokeWidth={1.75}
                strokeLinecap="round"
                className="stroke-primary"
            />
            <path d="M3 10h18" strokeWidth={1.75} className="stroke-primary" />
        </svg>
    )
}

/**
 * Двухцветная иконка магазина для шапки: минималистичный контур витрины.
 *
 * Оформлена в том же стиле, что и иконка календаря: навес залит семантическим
 * токеном `background` (меняется вместе с темой), а контур витрины — основным
 * акцентом сайта (`primary` — лаймовый).
 */
function StoreIcon({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            data-testid="store-icon"
            className={cn('size-5', className)}
        >
            <rect
                data-testid="store-icon-outline"
                x="3"
                y="4"
                width="18"
                height="4"
                rx="1"
                strokeWidth={1.75}
                className="fill-background stroke-primary"
            />
            <path
                d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"
                strokeWidth={1.75}
                strokeLinejoin="round"
                className="stroke-primary"
            />
            <path
                d="M10 20v-5h4v5"
                strokeWidth={1.75}
                strokeLinejoin="round"
                className="stroke-primary"
            />
        </svg>
    )
}

const linkFocusStyles =
    'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'

export default async function DashboardLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    const user = await requireUser()

    return (
        <div className="flex min-h-svh flex-col bg-background">
            <header className="border-b">
                <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 p-4">
                    <Link href="/dashboard" className="font-heading text-lg font-semibold">
                        Study-Buddy
                    </Link>
                    <div className="flex items-center gap-2 sm:gap-3">
                        <Link
                            href="/calendar"
                            aria-label="Календарь"
                            title="Календарь"
                            className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                        >
                            <CalendarIcon />
                        </Link>
                        <Link
                            href="/store"
                            aria-label="Магазин"
                            title="Магазин"
                            className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                        >
                            <StoreIcon />
                        </Link>
                        <Link
                            href="/profile"
                            aria-label={`Профиль: ${user.name}`}
                            title="Профиль"
                            className={cn(
                                'rounded-full transition-opacity hover:opacity-80',
                                linkFocusStyles
                            )}
                        >
                            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} />
                        </Link>
                        <Link
                            href="/profile"
                            title="Профиль"
                            className={cn(
                                'hidden text-sm font-medium transition-colors hover:text-primary sm:inline',
                                linkFocusStyles
                            )}
                        >
                            {user.name}
                        </Link>
                        <ThemeToggle />
                        <LogoutButton iconOnly />
                    </div>
                </div>
            </header>
            {/*
             * Обычные страницы ограничены `max-w-5xl`. Дашборд с общим ИИ-чатом
             * помечает контент атрибутом `data-dashboard-wide` и разворачивается
             * на 80% ширины вьюпорта; шапка при этом не меняется.
             */}
            <main className="mx-auto w-full max-w-5xl flex-1 p-6 has-[[data-dashboard-wide]]:max-w-none has-[[data-dashboard-wide]]:lg:w-4/5">
                {children}
            </main>
        </div>
    )
}
