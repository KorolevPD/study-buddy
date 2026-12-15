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

/** Логотип Study-Buddy в шапке. */
const LOGO_SRC = '/study-buddy-logo.jpg'

const linkFocusStyles = 'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'

export interface AppShellUser {
    name: string
    avatarUrl: string | null
}

interface AppShellProps {
    user: AppShellUser
    chats: ChatNavItem[]
    children: React.ReactNode
}

/**
 * Оболочка защищённых разделов: постоянная боковая панель навигации на десктопе,
 * выезжающая шторка на мобильном и компактная шапка.
 *
 * В шапке слева — логотип (и гамбургер на мобильном), справа — только действия
 * аккаунта: профиль, переключатель темы и выход. Навигация по страницам живёт
 * исключительно в боковой панели.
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
                    'hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex',
                    collapsed ? 'w-16' : 'w-64'
                )}
            >
                <SidebarNav
                    chats={chats}
                    activePath={pathname}
                    collapsed={collapsed}
                    collapsible
                    onToggleCollapse={toggleCollapsed}
                    onExpand={expandSidebar}
                />
            </aside>

            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetContent side="left" className="w-1/2 min-w-64 gap-0 p-0 sm:max-w-sm">
                    <SheetTitle className="sr-only">Меню навигации</SheetTitle>
                    <SidebarNav chats={chats} activePath={pathname} onNavigate={closeMobile} />
                </SheetContent>
            </Sheet>

            <div className="flex min-w-0 flex-1 flex-col">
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
                                className={cn('flex items-center rounded-md', linkFocusStyles)}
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

                {/*
                 * Обычные страницы ограничены `max-w-5xl`. Дашборд с общим ИИ-чатом
                 * помечает контент атрибутом `data-dashboard-wide` и разворачивается
                 * на 80% ширины колонки контента; шапка при этом не меняется.
                 */}
                <main className="mx-auto w-full max-w-5xl flex-1 p-6 has-[[data-dashboard-wide]]:max-w-none has-[[data-dashboard-wide]]:lg:w-4/5">
                    {children}
                </main>
            </div>
        </div>
    )
}
