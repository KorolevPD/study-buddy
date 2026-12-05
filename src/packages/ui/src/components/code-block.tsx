'use client'

import { useState } from 'react'
import { RiCheckLine, RiFileCopyLine } from '@remixicon/react'
import { cn } from 'cn'

import { Button } from '@workspace/ui/components/button'

function CodeBlock({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            data-slot="code-block"
            className={cn(
                'group/code-block relative flex w-full min-w-0 flex-col overflow-hidden rounded-xl border border-input text-sm dark:bg-input/30',
                className
            )}
            {...props}
        />
    )
}

function CodeBlockHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            data-slot="code-block-header"
            className={cn(
                'flex min-w-0 shrink-0 items-center gap-2 px-4 pt-3 text-muted-foreground',
                className
            )}
            {...props}
        />
    )
}

function CodeBlockTitle({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            data-slot="code-block-title"
            className={cn('min-w-0 truncate font-mono text-xs font-medium', className)}
            {...props}
        />
    )
}

function CodeBlockContent({ className, ...props }: React.ComponentProps<'pre'>) {
    return (
        <pre
            data-slot="code-block-content"
            className={cn(
                'w-full overflow-x-auto p-4 font-mono text-xs leading-relaxed',
                className
            )}
            {...props}
        />
    )
}

function CodeBlockCopyButton({
    value,
    className,
    ...props
}: Omit<React.ComponentProps<typeof Button>, 'onClick'> & { value: string }) {
    const [copied, setCopied] = useState(false)

    return (
        <>
            <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Копировать код"
                className={cn('shrink-0', className)}
                onClick={async () => {
                    try {
                        await navigator.clipboard?.writeText(value)
                        setCopied(true)
                        window.setTimeout(() => setCopied(false), 2000)
                    } catch {
                        setCopied(false)
                    }
                }}
                {...props}
            >
                {copied ? (
                    <RiCheckLine aria-hidden="true" />
                ) : (
                    <RiFileCopyLine aria-hidden="true" />
                )}
            </Button>
            <span className="sr-only" aria-live="polite">
                {copied ? 'Скопировано' : ''}
            </span>
        </>
    )
}

export {
    CodeBlock,
    CodeBlockHeader,
    CodeBlockTitle,
    CodeBlockContent,
    CodeBlockCopyButton,
}
