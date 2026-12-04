"use client"

import * as React from "react"
import { useTheme } from "next-themes"
import { RiComputerLine, RiMoonLine, RiSunLine } from "@remixicon/react"

import { Button } from "@workspace/ui/components/button"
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
 * Видимый переключатель темы («Светлая» / «Тёмная» / «Системная»).
 *
 * Клиентский компонент: сохраняет выбор через `next-themes` (localStorage),
 * отражает активную тему иконкой на кнопке и даёт доступный по клавиатуре
 * и скринридеру доступ к вариантам.
 */
export function ThemeToggle({ className }: { className?: string }) {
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

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className={className}
                        title="Тема оформления"
                        aria-label={`Тема оформления: ${activeOption.label}`}
                    />
                }
            >
                <ActiveIcon aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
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
