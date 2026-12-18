"use client"

import * as React from "react"
import { useTheme } from "next-themes"
import { RiComputerLine, RiMoonLine, RiSunLine } from "@remixicon/react"

import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

const THEME_OPTIONS = [
    { value: "light", label: "Светлая", icon: RiSunLine },
    { value: "dark", label: "Тёмная", icon: RiMoonLine },
    { value: "system", label: "Системная", icon: RiComputerLine },
] as const

type ThemeValue = (typeof THEME_OPTIONS)[number]["value"]

const SYSTEM_OPTION = THEME_OPTIONS[2]

function getOption(theme: string | undefined) {
    return THEME_OPTIONS.find((option) => option.value === theme) ?? SYSTEM_OPTION
}

/**
 * Вид триггера переключателя:
 * - `icon` — компактная кнопка-иконка (шапка, свёрнутый сайдбар);
 * - `row` — полноширинная строка с подписью «Тема» (развёрнутый сайдбар).
 */
export type ThemeToggleVariant = "icon" | "row"

export interface ThemeToggleProps {
    className?: string
    variant?: ThemeToggleVariant
}

/**
 * Видимый переключатель темы («Светлая» / «Тёмная» / «Системная»).
 *
 * Клиентский компонент: сохраняет выбор через `next-themes` (localStorage),
 * отражает активную тему иконкой на кнопке и даёт доступный по клавиатуре
 * и скринридеру доступ к вариантам.
 */
export function ThemeToggle({ className, variant = "icon" }: ThemeToggleProps) {
    const { theme, setTheme } = useTheme()
    const [mounted, setMounted] = React.useState(false)

    React.useEffect(() => {
        setMounted(true)
    }, [])

    // До гидратации рендерим нейтральный (системный) вариант, чтобы серверная
    // и клиентская разметки совпадали и не возникало предупреждений гидратации.
    const activeTheme: ThemeValue = mounted
        ? ((theme as ThemeValue) ?? "system")
        : "system"
    const activeOption = getOption(activeTheme)
    const ActiveIcon = activeOption.icon
    const isRow = variant === "row"

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={
                    <Button
                        type="button"
                        variant="ghost"
                        size={isRow ? "default" : "icon-sm"}
                        className={
                            isRow
                                ? cn(
                                      "h-9 w-full justify-start gap-3 rounded-xl px-3 text-sm font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                                      className
                                  )
                                : className
                        }
                        title={isRow ? "Тема" : "Тема оформления"}
                        aria-label={
                            isRow ? "Тема" : `Тема оформления: ${activeOption.label}`
                        }
                    />
                }
            >
                <ActiveIcon aria-hidden="true" />
                {isRow ? <span className="truncate">Тема</span> : null}
            </DropdownMenuTrigger>
            <DropdownMenuContent align={isRow ? "start" : "end"}>
                <DropdownMenuRadioGroup
                    value={activeTheme}
                    onValueChange={(value) => setTheme(String(value))}
                >
                    {THEME_OPTIONS.map((option) => {
                        const Icon = option.icon
                        return (
                            <DropdownMenuRadioItem
                                key={option.value}
                                value={option.value}
                            >
                                <Icon aria-hidden="true" />
                                {option.label}
                            </DropdownMenuRadioItem>
                        )
                    })}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
