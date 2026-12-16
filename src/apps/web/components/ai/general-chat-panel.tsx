'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { RiAlertLine, RiSendPlane2Line, RiSparkling2Line } from '@remixicon/react'

import { Alert, AlertDescription, AlertTitle } from '@workspace/ui/components/alert'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@workspace/ui/components/empty'
import { Field, FieldLabel } from '@workspace/ui/components/field'
import {
    InputGroup,
    InputGroupAddon,
    InputGroupButton,
    InputGroupTextarea,
} from '@workspace/ui/components/input-group'
import { MessageScroller } from '@workspace/ui/components/message-scroller'
import { Spinner } from '@workspace/ui/components/spinner'
import { cn } from '@workspace/ui/lib/utils'

import { ChatMessage } from './chat-message'
import { useAIChat } from './use-ai-chat'

/** Идентификатор области сообщений общего чата. */
export const GENERAL_AI_CHAT_LOG_ID = 'general-ai-chat-log'

const MASCOT_SRC = '/study-buddy-mascot.png'

interface GeneralAIChatPanelProps {
    /**
     * Префикс для id полей и подсказок. Панель рендерится в десктопной колонке
     * и внутри шторки, поэтому id не должны совпадать.
     */
    idPrefix?: string
    className?: string
    /**
     * Показывать шапку с маскотом и заголовком. В шторке заголовок даёт
     * `SheetTitle`, поэтому там шапка панели скрыта, чтобы не дублировать h-уровень.
     */
    withHeader?: boolean
}

/**
 * Панель общего ИИ-чата: вопросы по учёбе без привязки к задаче.
 *
 * Использует тот же транспорт, markdown-рендер, обработку ошибок и общие
 * лимиты, что и чат по задаче, но строит промпт без контекста задачи: строки
 * «Задача: …», подсказки про пустое описание и ссылок на задачи здесь нет.
 */
export function GeneralAIChatPanel({
    idPrefix = 'dashboard',
    className,
    withHeader = true,
}: GeneralAIChatPanelProps) {
    const [draft, setDraft] = useState('')
    const inputRef = useRef<HTMLTextAreaElement>(null)
    const {
        messages,
        isLoadingHistory,
        isStreaming,
        error,
        dailyLimit,
        sendMessage,
        clearError,
    } = useAIChat({ scope: 'general' })

    const inputId = `${idPrefix}-general-ai-chat-input`
    const hintId = `${idPrefix}-general-ai-chat-hint`
    const canSend = draft.trim().length > 0 && !isStreaming && !isLoadingHistory

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!canSend) return

        const text = draft
        setDraft('')
        clearError()
        void sendMessage(text)
        inputRef.current?.focus()
    }

    return (
        <div
            data-slot="general-ai-panel"
            className={cn(
                'flex h-full min-h-0 w-full flex-col overflow-hidden bg-card ring-1 ring-foreground/10',
                className
            )}
        >
            {withHeader ? (
                <header className="flex items-start gap-3 border-b p-4">
                    <Image
                        src={MASCOT_SRC}
                        alt="Маскот Study-Buddy"
                        width={48}
                        height={48}
                        className="size-12 shrink-0 rounded-xl object-contain"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <h2 className="font-heading text-base font-semibold">ИИ-помощник</h2>
                        <p className="text-xs text-muted-foreground">
                            Задайте вопрос по учёбе — объясню тему и подскажу, с чего начать.
                        </p>
                    </div>
                </header>
            ) : null}

            <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 py-3">
                {error ? (
                    <Alert variant="destructive">
                        <RiAlertLine aria-hidden="true" />
                        <AlertTitle>Не удалось получить ответ</AlertTitle>
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                ) : null}

                {isLoadingHistory ? (
                    <div className="flex flex-1 items-center justify-center">
                        <p className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Spinner label="Загружаем историю чата" />
                            Загружаем историю чата…
                        </p>
                    </div>
                ) : messages.length === 0 ? (
                    <Empty className="flex-1 border-0 p-4">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <RiSparkling2Line aria-hidden="true" />
                            </EmptyMedia>
                            <EmptyTitle>Пока нет сообщений</EmptyTitle>
                            <EmptyDescription>
                                Задайте вопрос по учёбе — я помогу разобраться.
                            </EmptyDescription>
                        </EmptyHeader>
                    </Empty>
                ) : (
                    <MessageScroller
                        id={GENERAL_AI_CHAT_LOG_ID}
                        role="log"
                        aria-live="polite"
                        aria-relevant="additions text"
                        aria-busy={isStreaming}
                        aria-label="История сообщений с ИИ"
                        className="min-h-0 flex-1"
                        viewportClassName="pe-1"
                        contentClassName="py-1"
                    >
                        {messages.map((entry) => (
                            <ChatMessage
                                key={entry.id}
                                entry={entry}
                                isStreaming={isStreaming}
                            />
                        ))}
                    </MessageScroller>
                )}
            </div>

            <form
                className="flex flex-col gap-2 border-t p-4"
                aria-describedby={hintId}
                onSubmit={handleSubmit}
            >
                <Field>
                    <FieldLabel htmlFor={inputId} className="sr-only">
                        Сообщение ИИ-помощнику
                    </FieldLabel>
                    <InputGroup>
                        <InputGroupTextarea
                            ref={inputRef}
                            id={inputId}
                            name="message"
                            rows={1}
                            value={draft}
                            placeholder="Написать сообщение…"
                            autoComplete="off"
                            aria-describedby={hintId}
                            className="min-h-10 max-h-32"
                            onChange={(event) => setDraft(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter' && !event.shiftKey) {
                                    event.preventDefault()
                                    event.currentTarget.form?.requestSubmit()
                                }
                            }}
                        />
                        <InputGroupAddon align="inline-end" className="pb-1.5">
                            <InputGroupButton
                                type="submit"
                                size="icon-sm"
                                aria-label="Отправить сообщение"
                                disabled={!canSend}
                            >
                                <RiSendPlane2Line aria-hidden="true" />
                            </InputGroupButton>
                        </InputGroupAddon>
                    </InputGroup>
                </Field>

                <p id={hintId} className="text-xs text-muted-foreground">
                    Enter — отправить, Shift+Enter — новая строка. ИИ может ошибаться.
                    {dailyLimit ? (
                        <span className="ms-1">
                            Токенов за сутки: {dailyLimit.used}/{dailyLimit.limit}.
                        </span>
                    ) : null}
                </p>
            </form>
        </div>
    )
}
