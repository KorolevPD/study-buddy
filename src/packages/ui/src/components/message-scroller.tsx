'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { RiArrowDownLine } from '@remixicon/react'
import { cn } from 'cn'

import { Button } from '@workspace/ui/components/button'

/** Расстояние до нижней границы, при котором считаем, что пользователь «внизу». */
export const MESSAGE_SCROLLER_BOTTOM_THRESHOLD = 32

/**
 * Проверяет, находится ли область прокрутки у нижней границы.
 * Вынесено отдельно, чтобы поведение можно было проверить без layout в jsdom.
 */
export function isNearBottom(
    metrics: { scrollHeight: number; scrollTop: number; clientHeight: number },
    threshold = MESSAGE_SCROLLER_BOTTOM_THRESHOLD
): boolean {
    return metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight <= threshold
}

interface MessageScrollerProps extends React.ComponentProps<'div'> {
    /** Классы для области прокрутки. */
    viewportClassName?: string
    /** Классы для контейнера сообщений. */
    contentClassName?: string
    /** Подпись кнопки «К последнему сообщению». */
    scrollButtonLabel?: string
    /** Прячется ли кнопка перехода вниз. */
    hideScrollButton?: boolean
}

/**
 * Лента сообщений с автопрокруткой.
 *
 * Пока пользователь у нижней границы, новые сообщения и дельты стрима
 * прокручивают ленту вниз. Если пользователь отлистал выше, автопрокрутка
 * отключается и появляется кнопка «К последнему сообщению».
 */
function MessageScroller({
    children,
    className,
    viewportClassName,
    contentClassName,
    scrollButtonLabel = 'К последнему сообщению',
    hideScrollButton = false,
    ...props
}: MessageScrollerProps) {
    const viewportRef = useRef<HTMLDivElement>(null)
    const stickToBottomRef = useRef(true)
    const [isAtBottom, setIsAtBottom] = useState(true)

    const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
        const viewport = viewportRef.current
        stickToBottomRef.current = true
        setIsAtBottom(true)
        if (!viewport) return
        viewport.scrollTo?.({ top: viewport.scrollHeight, behavior })
        viewport.scrollTop = viewport.scrollHeight
    }, [])

    const handleScroll = useCallback(() => {
        const viewport = viewportRef.current
        if (!viewport) return
        const nearBottom = isNearBottom({
            scrollHeight: viewport.scrollHeight,
            scrollTop: viewport.scrollTop,
            clientHeight: viewport.clientHeight,
        })
        stickToBottomRef.current = nearBottom
        setIsAtBottom(nearBottom)
    }, [])

    useLayoutEffect(() => {
        if (!stickToBottomRef.current) return
        const viewport = viewportRef.current
        if (!viewport) return
        viewport.scrollTop = viewport.scrollHeight
    }, [children])

    return (
        <div
            data-slot="message-scroller"
            className={cn(
                'group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden',
                className
            )}
            {...props}
        >
            <div
                ref={viewportRef}
                data-slot="message-scroller-viewport"
                className={cn(
                    'size-full min-h-0 min-w-0 overflow-y-auto overscroll-contain scroll-smooth',
                    viewportClassName
                )}
                onScroll={handleScroll}
            >
                <div
                    data-slot="message-scroller-content"
                    className={cn('flex h-max min-h-full flex-col gap-3', contentClassName)}
                >
                    {children}
                </div>
            </div>

            {!hideScrollButton && !isAtBottom ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center">
                    <Button
                        type="button"
                        variant="secondary"
                        size="icon-sm"
                        aria-label={scrollButtonLabel}
                        className="pointer-events-auto shadow-md"
                        onClick={() => scrollToBottom()}
                    >
                        <RiArrowDownLine aria-hidden="true" />
                    </Button>
                </div>
            ) : null}
        </div>
    )
}

export { MessageScroller }
