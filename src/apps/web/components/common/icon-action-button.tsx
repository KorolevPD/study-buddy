'use client'

import type { ComponentProps, ReactNode } from 'react'
import { Button } from '@workspace/ui/components/button'
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@workspace/ui/components/tooltip'

interface IconActionButtonProps extends Omit<ComponentProps<typeof Button>, 'children'> {
    /** Действие: используется и как доступное имя (`aria-label`), и как текст подсказки. */
    label: string
    /** Декоративная иконка действия. */
    icon: ReactNode
}

/**
 * Кнопка-иконка с всплывающей подсказкой и доступным именем.
 *
 * По умолчанию оформлена как кнопка закрытия окна (`ghost` + `icon-sm`),
 * чтобы все действия в углу выглядели единообразно. Текст подписи не выводится,
 * но сохраняется в `aria-label` и в подсказке.
 */
export function IconActionButton({
    label,
    icon,
    variant = 'ghost',
    size = 'icon-sm',
    ...props
}: IconActionButtonProps) {
    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger
                    render={
                        <Button
                            type="button"
                            variant={variant}
                            size={size}
                            aria-label={label}
                            {...props}
                        >
                            {icon}
                        </Button>
                    }
                />
                <TooltipContent>{label}</TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}
