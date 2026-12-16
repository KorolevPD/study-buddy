'use client'

import { RiSparkling2Line } from '@remixicon/react'

import { buttonVariants } from '@workspace/ui/components/button'
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from '@workspace/ui/components/sheet'
import { cn } from '@workspace/ui/lib/utils'

import { WINDOW_SURFACE_CLASS, WindowGlow } from '../common/window-glow'
import { GeneralAIChatPanel } from './general-chat-panel'

/**
 * Общий ИИ-чат на дашборде.
 *
 * На десктопе это постоянная панель в правой колонке, на мобильном — та же
 * панель внутри шторки: чат скрыт, пока пользователь не нажмёт кнопку
 * «ИИ-помощник». Закрытие шторки возвращает фокус на кнопку (поведение `Sheet`).
 */
export function DashboardAIChat() {
    return (
        <>
            <div className="relative hidden min-w-0 lg:sticky lg:top-6 lg:block lg:self-start">
                <WindowGlow />
                {/*
                 * Высота учитывает верхний отступ main (`p-6`), строку приветствия
                 * (`text-3xl` — 2.25rem), зазор `gap-8` до сетки и нижний отступ
                 * `p-6`: 1.5 + 2.25 + 2 + 1.5 = 7.25rem. Так чат вместе с
                 * выравниванием по карточкам статистики целиком помещается в экран.
                 */}
                <GeneralAIChatPanel
                    idPrefix="dashboard"
                    className={cn(
                        'rounded-2xl lg:h-[calc(100svh-7.25rem)]',
                        WINDOW_SURFACE_CLASS
                    )}
                />
            </div>

            <div className="lg:hidden">
                <Sheet>
                    <SheetTrigger
                        className={cn(
                            buttonVariants({ variant: 'outline', size: 'lg' }),
                            'w-full'
                        )}
                    >
                        <RiSparkling2Line aria-hidden="true" />
                        ИИ-помощник
                    </SheetTrigger>
                    <SheetContent
                        side="right"
                        showCloseButton
                        className="w-full gap-0 p-0 sm:max-w-md"
                    >
                        <SheetHeader className="border-b pe-14">
                            <SheetTitle>ИИ-помощник</SheetTitle>
                        </SheetHeader>
                        <GeneralAIChatPanel
                            idPrefix="sheet"
                            withHeader={false}
                            className="min-h-0 flex-1 ring-0"
                        />
                    </SheetContent>
                </Sheet>
            </div>
        </>
    )
}
