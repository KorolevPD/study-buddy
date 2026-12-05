'use client'

import { memo, type ComponentProps } from 'react'
import { Streamdown, defaultRehypePlugins, type Components } from 'streamdown'
import { code } from '@streamdown/code'
import { createMathPlugin } from '@streamdown/math'
import { harden } from 'rehype-harden'

/**
 * KaTeX-плагин Streamdown. Включаем `$...$` для строчных формул — этого
 * требует интерфейс, при этом `$$...$$` работает по умолчанию.
 * `trust` в KaTeX не включается: HTML внутри формул остаётся выключенным.
 */
const math = createMathPlugin({
    singleDollarTextMath: true,
    errorColor: 'var(--color-muted-foreground)',
})

/** Домены-заглушки для относительных ссылок; наружу ведут только разрешённые. */
const APP_ORIGIN = 'https://study-buddy.local'

/**
 * Строгая конфигурация `rehype-harden`: разрешаем только http/https/mailto,
 * ссылки и картинки — только по явным префиксам, data:-изображения выключены.
 */
export const MARKDOWN_SECURITY_CONFIG = {
    defaultOrigin: APP_ORIGIN,
    allowedProtocols: ['http', 'https', 'mailto'],
    // Ссылки — только http(s)/mailto (javascript:, data: и кастомные схемы отсекаются).
    allowedLinkPrefixes: ['*'],
    // Изображения — только с собственного origin; внешние и data: не грузятся.
    allowedImagePrefixes: [APP_ORIGIN],
    allowDataImages: false,
} as const

const REHYPE_PLUGINS = [
    // Сырой HTML оставляем, но он проходит через sanitize и harden ниже.
    defaultRehypePlugins.raw,
    defaultRehypePlugins.sanitize,
    [harden, MARKDOWN_SECURITY_CONFIG],
] as never

const PLUGINS = { code, math } as const

/** Русские подписи встроенных контролов кода и таблиц. */
const TRANSLATIONS = {
    copyCode: 'Копировать код',
    downloadFile: 'Скачать файл',
    copyTable: 'Копировать таблицу',
    downloadTable: 'Скачать таблицу',
    imageNotAvailable: 'Изображение недоступно',
} as const

/**
 * Ссылки всегда открываются в новой вкладке и получают
 * `rel="noopener noreferrer"`, даже если markdown пришёл от модели.
 */
function MarkdownLink({
    node: _node,
    className,
    children,
    ...props
}: ComponentProps<'a'> & { node?: unknown }) {
    return (
        <a
            {...props}
            target="_blank"
            rel="noopener noreferrer"
            className={
                className ??
                'font-medium text-primary underline underline-offset-4 break-words'
            }
        >
            {children}
        </a>
    )
}

const COMPONENTS = { a: MarkdownLink } as Components

interface MarkdownContentProps {
    content: string
    /** Показывать ли курсор/незавершённый markdown как стрим. */
    isStreaming?: boolean
    className?: string
}

/**
 * Безопасный рендер markdown: GFM, подсветка кода с копированием, KaTeX,
 * строгая фильтрация ссылок и изображений.
 */
function MarkdownContentComponent({ content, isStreaming = false, className }: MarkdownContentProps) {
    return (
        <div className={className ? `typeset ${className}` : 'typeset'}>
            <Streamdown
                mode={isStreaming ? 'streaming' : 'static'}
                isAnimating={isStreaming}
                caret={isStreaming ? 'block' : undefined}
                plugins={PLUGINS}
                rehypePlugins={REHYPE_PLUGINS}
                components={COMPONENTS}
                linkSafety={{ enabled: false }}
                translations={TRANSLATIONS}
                className="wrap-break-word"
            >
                {content}
            </Streamdown>
        </div>
    )
}

export const MarkdownContent = memo(MarkdownContentComponent)
