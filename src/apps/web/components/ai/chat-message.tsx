'use client'

import Image from 'next/image'

import {
    Message,
    MessageAvatar,
    MessageContent,
} from '@workspace/ui/components/message'
import { Bubble, BubbleContent } from '@workspace/ui/components/bubble'
import { cn } from '@workspace/ui/lib/utils'

import { MarkdownContent } from './markdown'
import type { AIChatEntry } from './chat-types'

const MASCOT_SRC = '/study-buddy-mascot.png'

/** Декоративный аватар ассистента в истории сообщений. */
function AssistantAvatar() {
    return (
        <MessageAvatar aria-hidden="true" className="size-8 p-1">
            <Image
                src={MASCOT_SRC}
                alt=""
                width={24}
                height={24}
                className="size-full object-contain"
            />
        </MessageAvatar>
    )
}

interface ChatMessageProps {
    entry: AIChatEntry
    /** Стримится ли ответ прямо сейчас. */
    isStreaming: boolean
}

/**
 * Одно сообщение чата: ассистент рендерится безопасным markdown,
 * пользователь — обычным текстом с сохранением переносов.
 */
export function ChatMessage({ entry, isStreaming }: ChatMessageProps) {
    const isUser = entry.role === 'user'

    return (
        <Message align={isUser ? 'end' : 'start'}>
            {!isUser ? <AssistantAvatar /> : null}
            <MessageContent>
                <Bubble
                    align={isUser ? 'end' : 'start'}
                    variant={isUser ? 'default' : entry.failed ? 'destructive' : 'ghost'}
                >
                    <BubbleContent className={cn(!isUser && 'w-full')}>
                        <span className="sr-only">{isUser ? 'Вы: ' : 'ИИ-помощник: '}</span>
                        {isUser ? (
                            <p className="whitespace-pre-wrap break-words">{entry.content}</p>
                        ) : (
                            <>
                                <MarkdownContent
                                    content={entry.content}
                                    isStreaming={isStreaming && entry.pending === true}
                                />
                                {entry.sources && entry.sources.length > 0 ? (
                                    <div
                                        data-testid="ai-chat-sources"
                                        className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground"
                                    >
                                        <span>Источники:</span>
                                        {entry.sources.map((source) => (
                                            <a
                                                key={source.documentId}
                                                href={source.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="font-medium text-primary underline underline-offset-4 break-words"
                                            >
                                                {source.title}
                                            </a>
                                        ))}
                                    </div>
                                ) : null}
                            </>
                        )}
                    </BubbleContent>
                </Bubble>
            </MessageContent>
        </Message>
    )
}
