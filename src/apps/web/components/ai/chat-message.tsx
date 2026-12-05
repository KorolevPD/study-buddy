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

const MASCOT_SRC = '/study-buddy-mascot.jpg'

/** Декоративный аватар ассистента в истории сообщений. */
function AssistantAvatar() {
    return (
        <MessageAvatar aria-hidden="true">
            <Image src={MASCOT_SRC} alt="" width={32} height={32} className="size-8 object-cover" />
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
                            <MarkdownContent
                                content={entry.content}
                                isStreaming={isStreaming && entry.pending === true}
                            />
                        )}
                    </BubbleContent>
                </Bubble>
            </MessageContent>
        </Message>
    )
}
