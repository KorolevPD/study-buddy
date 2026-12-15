'use client'

import Link from 'next/link'
import {
    RiCalendarLine,
    RiChatAiLine,
    RiDashboardLine,
    RiMessage2Line,
    RiSideBarLine,
    RiStore2Line,
} from '@remixicon/react'

import { Separator } from '@workspace/ui/components/separator'
import { cn } from '@workspace/ui/lib/utils'

/** «Чат» — задача с историей сообщений пользователя. */
export interface ChatNavItem {
    /** Идентификатор задачи: открывается на `/tasks/[id]`. */
    taskId: string
    /** Название задачи — подпись пункта. */
    title: string
}

interface SidebarNavProps {
    /** Задачи с историей ИИ-диалога — «чаты» пользователя. */
    chats: ChatNavItem[]
    /** Текущий путь для подсветки активного раздела. */
    activePath: string
    /** Свёрнута ли панель (только десктоп; на мобильном всегда развёрнута). */
    collapsed?: boolean
    /** Показывать кнопку сворачивания. `false` для мобильной шторки. */
    collapsible?: boolean
    onToggleCollapse?: () => void
    /** Разворачивает свёрнутую панель (нажатие на иконку «Чаты»). */
    onExpand?: () => void
    /** Вызывается после перехода по ссылке — закрывает мобильную шторку. */
    onNavigate?: () => void
}

const PRIMARY_LINKS = [
    { href: '/dashboard', label: 'Дашборд', icon: RiDashboardLine },
    { href: '/calendar', label: 'Календарь', icon: RiCalendarLine },
] as const

const itemBase =
    'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50'
const itemInteractive =
    'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
const itemActive = 'bg-sidebar-accent text-sidebar-accent-foreground'
const itemDisabled = 'cursor-not-allowed text-sidebar-foreground/40'

/** Открыт ли раздел: точное совпадение или вложенный маршрут. */
function isActivePath(activePath: string, href: string): boolean {
    return activePath === href || activePath.startsWith(`${href}/`)
}

/**
 * Содержимое боковой панели навигации: пункты разделов и список чатов.
 *
 * Один и тот же компонент используется в постоянной панели на десктопе и внутри
 * выезжающей шторки на мобильном. В свёрнутом виде остаются только иконки, а
 * заголовок «Чаты» и список скрыты — иконка «Чаты» разворачивает панель.
 */
export function SidebarNav({
    chats,
    activePath,
    collapsed = false,
    collapsible = false,
    onToggleCollapse,
    onExpand,
    onNavigate,
}: SidebarNavProps) {
    return (
        <div className="flex h-full flex-col gap-2 overflow-y-auto p-2">
            {collapsible ? (
                <button
                    type="button"
                    onClick={onToggleCollapse}
                    aria-label={collapsed ? 'Развернуть панель' : 'Свернуть панель'}
                    title={collapsed ? 'Развернуть панель' : 'Свернуть панель'}
                    className={cn(
                        'inline-flex h-9 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-sidebar-foreground/80 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50',
                        collapsed && 'justify-center px-0'
                    )}
                >
                    <RiSideBarLine aria-hidden="true" className="size-5 shrink-0" />
                    {!collapsed ? <span className="truncate">Свернуть</span> : null}
                </button>
            ) : null}

            <nav aria-label="Основная навигация" className="flex flex-col gap-1">
                {PRIMARY_LINKS.map((item) => {
                    const Icon = item.icon
                    const active = isActivePath(activePath, item.href)
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            aria-label={collapsed ? item.label : undefined}
                            aria-current={active ? 'page' : undefined}
                            title={collapsed ? item.label : undefined}
                            onClick={onNavigate}
                            className={cn(
                                itemBase,
                                itemInteractive,
                                active && itemActive,
                                collapsed && 'justify-center px-0'
                            )}
                        >
                            <Icon aria-hidden="true" className="size-5 shrink-0" />
                            {!collapsed ? <span className="truncate">{item.label}</span> : null}
                        </Link>
                    )
                })}

                {/*
                 * Магазин — неактивная заглушка: страницы ещё нет, поэтому это
                 * disabled-кнопка без перехода, с подсказкой о скором появлении.
                 */}
                <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    aria-label={collapsed ? 'Магазин' : undefined}
                    title="Раздел «Магазин» скоро появится"
                    className={cn(itemBase, itemDisabled, collapsed && 'justify-center px-0')}
                >
                    <RiStore2Line aria-hidden="true" className="size-5 shrink-0" />
                    {!collapsed ? <span className="truncate">Магазин</span> : null}
                </button>
            </nav>

            {collapsed ? (
                <button
                    type="button"
                    onClick={onExpand}
                    aria-label="Чаты"
                    title="Чаты"
                    className={cn(itemBase, itemInteractive, 'justify-center px-0')}
                >
                    <RiChatAiLine aria-hidden="true" className="size-5 shrink-0" />
                </button>
            ) : (
                <div className="mt-1 flex flex-col gap-2">
                    <Separator />
                    <h2 className="px-3 text-sm font-semibold text-muted-foreground">Чаты</h2>
                    <ul aria-label="Список чатов" className="flex flex-col gap-1">
                        {chats.map((chat) => {
                            const active = activePath === `/tasks/${chat.taskId}`
                            return (
                                <li key={chat.taskId}>
                                    <Link
                                        href={`/tasks/${chat.taskId}`}
                                        aria-current={active ? 'page' : undefined}
                                        onClick={onNavigate}
                                        className={cn(
                                            itemBase,
                                            itemInteractive,
                                            active && itemActive
                                        )}
                                    >
                                        <RiMessage2Line
                                            aria-hidden="true"
                                            className="size-5 shrink-0"
                                        />
                                        <span className="truncate">{chat.title}</span>
                                    </Link>
                                </li>
                            )
                        })}
                    </ul>
                    {chats.length === 0 ? (
                        <p className="px-3 pb-1 text-sm text-muted-foreground">Пока нет чатов</p>
                    ) : null}
                </div>
            )}
        </div>
    )
}
