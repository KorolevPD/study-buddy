'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { RiMenuLine } from '@remixicon/react'

import { buttonVariants } from '@workspace/ui/components/button'
import { Sheet, SheetContent, SheetTitle } from '@workspace/ui/components/sheet'
import { cn } from '@workspace/ui/lib/utils'

import { LogoutButton } from '@/components/logout-button'
import { ThemeToggle } from '@/components/theme-toggle'
import { UserAvatar } from '@/components/user-avatar'
import { useIsLargeScreen } from '@/lib/use-media-query'

import { SidebarNav, type ChatNavItem } from './sidebar-nav'

/** Логотип Study-Buddy с текстом (развёрнутый сайдбар и мобильная шапка). */
const LOGO_SRC = '/study-buddy-logo.png'
/** Маскот без текста (свёрнутый сайдбар). */
const MASCOT_SRC = '/study-buddy-mascot.png'

const linkFocusStyles = 'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'

export interface AppShellUser {
    name: string
    email: string
    avatarUrl: string | null
}

interface AppShellProps {
    user: AppShellUser
    chats: ChatNavItem[]
    children: React.ReactNode
}

/**
 * Верхняя зона сайдбара: логотип-ссылка на `/dashboard`.
 * В свёрнутом виде остаётся только маскот без текста.
 */
function SidebarBrand({ collapsed }: { collapsed: boolean }) {
    return (
        <div
            className={cn(
                'flex h-14 shrink-0 items-center border-b border-sidebar-border',
                collapsed ? 'justify-center px-2' : 'px-4'
            )}
        >
            <Link
                href="/dashboard"
                aria-label="Study-Buddy"
                title="Study-Buddy"
                className={cn('flex items-center rounded-md', linkFocusStyles)}
            >
                {collapsed ? (
                    <Image
                        src={MASCOT_SRC}
                        alt="Study-Buddy"
                        width={28}
                        height={23}
                        priority
                        className="h-7 w-auto max-w-full"
                    />
                ) : (
                    <Image
                        src={LOGO_SRC}
                        alt="Study-Buddy"
                        width={132}
                        height={36}
                        priority
                        className="h-9 w-auto"
                    />
                )}
            </Link>
        </div>
    )
}

/**
 * Нижняя зона сайдбара: переключатель темы, профиль (аватар, имя, email)
 * и выход. В свёрнутом виде подписи скрыты, остаются только иконки
 * с `aria-label`/`title`.
 */
function SidebarAccount({ user, collapsed }: { user: AppShellUser; collapsed: boolean }) {
    return (
        <div
            className={cn(
                'flex shrink-0 flex-col gap-1 border-t border-sidebar-border p-2',
                collapsed && 'items-center'
            )}
        >
            <ThemeToggle variant={collapsed ? 'icon' : 'row'} />

            <div
                className={cn(
                    'flex items-center gap-2',
                    collapsed ? 'flex-col justify-center' : 'rounded-xl px-2 py-1.5'
                )}
            >
                <Link
                    href="/profile"
                    aria-label={`Профиль: ${user.name}`}
                    title="Профиль"
                    className={cn(
                        'shrink-0 rounded-full transition-opacity hover:opacity-80',
                        linkFocusStyles
                    )}
                >
                    <UserAvatar name={user.name} avatarUrl={user.avatarUrl} />
                </Link>

                {!collapsed ? (
                    <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">{user.name}</span>
                        <span className="truncate text-xs text-muted-foreground">
                            {user.email}
                        </span>
                    </div>
                ) : null}

                <LogoutButton iconOnly />
            </div>
        </div>
    )
}

/**
 * Оболочка защищённых разделов: постоянная боковая панель навигации на десктопе
 * и выезжающая шторка с компактной шапкой на мобильном.
 *
 * На десктопе верхней шапки нет: логотип расположен вверху сайдбара, а
 * переключатель темы, профиль и выход — в его нижней зоне. На мобильном
 * остаётся прежняя шапка с гамбургером, логотипом и действиями аккаунта.
 */
export function AppShell({ user, chats, children }: AppShellProps) {
    const pathname = usePathname() ?? '/dashboard'
    const isDesktop = useIsLargeScreen()
    const [collapsed, setCollapsed] = useState(false)
    const [mobileOpen, setMobileOpen] = useState(false)

    // При переходе к десктопной ширине мобильная шторка не должна оставаться открытой.
    useEffect(() => {
        if (isDesktop) setMobileOpen(false)
    }, [isDesktop])

    const closeMobile = useCallback(() => setMobileOpen(false), [])
    const toggleCollapsed = useCallback(() => setCollapsed((value) => !value), [])
    const expandSidebar = useCallback(() => setCollapsed(false), [])

    return (
        <div className="flex min-h-svh w-full bg-background">
            <aside
                data-testid="app-sidebar"
                className={cn(
                    'sticky top-0 hidden h-svh shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex',
                    collapsed ? 'w-16' : 'w-64'
                )}
            >
                <SidebarBrand collapsed={collapsed} />

                <div className="flex min-h-0 flex-1 flex-col">
                    <SidebarNav
                        chats={chats}
                        activePath={pathname}
                        collapsed={collapsed}
                        collapsible
                        onToggleCollapse={toggleCollapsed}
                        onExpand={expandSidebar}
                    />
                </div>

                <SidebarAccount user={user} collapsed={collapsed} />
            </aside>

            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetContent side="left" className="w-1/2 min-w-64 gap-0 p-0 sm:max-w-sm">
                    <SheetTitle className="sr-only">Меню навигации</SheetTitle>
                    <SidebarNav chats={chats} activePath={pathname} onNavigate={closeMobile} />
                </SheetContent>
            </Sheet>

            <div className="flex min-w-0 flex-1 flex-col">
                {!isDesktop ? (
                    <header className="border-b">
                        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 p-4">
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    aria-label="Открыть меню"
                                    title="Открыть меню"
                                    onClick={() => setMobileOpen(true)}
                                    className={cn(
                                        buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
                                        'lg:hidden'
                                    )}
                                >
                                    <RiMenuLine aria-hidden="true" />
                                </button>
                                <Link
                                    href="/dashboard"
                                    aria-label="Study-Buddy"
                                    className={cn(
                                        'flex items-center rounded-md',
                                        linkFocusStyles
                                    )}
                                >
                                    <Image
                                        src={LOGO_SRC}
                                        alt="Study-Buddy"
                                        width={132}
                                        height={36}
                                        priority
                                        className="h-9 w-auto"
                                    />
                                </Link>
                            </div>

                            <div className="flex items-center gap-2 sm:gap-3">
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
                                <ThemeToggle />
                                <LogoutButton iconOnly />
                            </div>
                        </div>
                    </header>
                ) : null}

                {/*
                 * Обычные страницы ограничены `max-w-5xl`. Дашборд с общим ИИ-чатом
                 * помечает контент атрибутом `data-dashboard-wide`, а календарь —
                 * `data-calendar-wide`: в обоих случаях ограничение ширины снимается
                 * и контент разворачивается на всю колонку; мобильная шапка при этом
                 * не меняется.
                 */}
                <main className="mx-auto w-full max-w-5xl flex-1 p-6 has-[[data-dashboard-wide]]:max-w-none has-[[data-calendar-wide]]:max-w-none">
                    {children}
                </main>
            </div>
        </div>
    )
}
