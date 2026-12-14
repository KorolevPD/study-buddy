'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import {
    RiAlertLine,
    RiCloseLine,
    RiSendPlane2Line,
    RiSparkling2Line,
} from '@remixicon/react'

import { Alert, AlertDescription, AlertTitle } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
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
import { isDescriptionEmpty } from './chat-types'

export const AI_CHAT_PANEL_ID = 'task-ai-panel'

const MASCOT_SRC = '/study-buddy-mascot.jpg'

interface AIChatPanelProps {
    taskId: string
    taskTitle: string
    description: string | null
    /**
     * Закрыть панель. Если не передан, кнопка закрытия в шапке не рендерится —
     * так убирается дубль крестика в модальном окне задачи, где закрытие
     * выполняет отдельная кнопка окна.
     */
    onClose?: () => void
    /**
     * `modal` — панель внутри модальной карточки: на мобильном поверх экрана,
     * на десктопе — правая колонка (не уже 640 px).
     * `page` — панель на полноценной странице задания: заполняет свою колонку.
     */
    layout?: 'modal' | 'page'
    /**
     * Убрать внешнее скругление, рамку и фон — панель встраивается вплотную
     * к краям окна (используется в модальной карточке задания).
     */
    seamless?: boolean
}

/**
 * Панель «Помощь ИИ»: реальный чат по задаче.
 *
 * На мобильном занимает весь экран, на десктопе — колонку справа.
 * История перечитывается при каждом открытии, ответ приходит SSE-потоком.
 */
export function AIChatPanel({
    taskId,
    taskTitle,
    description,
    onClose,
    layout = 'modal',
    seamless = false,
}: AIChatPanelProps) {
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
    } = useAIChat({ taskId, description })

    const isEmptyDescription = isDescriptionEmpty(description)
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
        <aside
            id={AI_CHAT_PANEL_ID}
            aria-label="Панель ИИ-помощника"
            className={cn(
                'flex flex-col',
                layout === 'page'
                    ? // Полная страница: колонка заполняет отведённую область.
                      // `seamless` — встроена в окно без скругления, рамки и фона.
                      seamless
                          ? 'h-full min-h-0 w-full bg-transparent'
                          : 'h-full min-h-0 w-full rounded-2xl bg-card ring-1 ring-foreground/10'
                    : [
                          // Мобильный: на весь экран поверх карточки.
                          'fixed inset-0 z-50 bg-background',
                          // Десктоп: колонка справа внутри диалога, не уже 640 px.
                          'sm:static sm:inset-auto sm:z-auto sm:h-full sm:min-h-0 sm:flex-1 sm:min-w-[640px] sm:shrink-0 sm:rounded-2xl sm:bg-card sm:ring-1 sm:ring-foreground/10',
                      ]
            )}
        >
            <header
                className={cn(
                    'flex items-start gap-3 border-b',
                    // В модальном окне сверху справа стоят кнопки окна — резервируем под них место.
                    seamless ? 'ps-4 pe-24 pt-4 pb-4' : 'p-4'
                )}
            >
                <Image
                    src={MASCOT_SRC}
                    alt="Маскот Study-Buddy"
                    width={48}
                    height={48}
                    className="size-12 shrink-0 rounded-xl object-cover"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h3 className="font-heading text-base font-semibold">ИИ-помощник</h3>
                    <p className="text-xs text-muted-foreground">
                        Я помогу разобраться в задании, объясню материал и подскажу решение!
                    </p>
                </div>
                {onClose ? (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Закрыть панель ИИ-помощника"
                        onClick={onClose}
                    >
                        <RiCloseLine aria-hidden="true" />
                    </Button>
                ) : null}
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 py-3">
                <p className="truncate text-xs text-muted-foreground" title={taskTitle}>
                    Задача: {taskTitle}
                </p>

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
                                Задайте вопрос по этой задаче — я помогу разобраться.
                            </EmptyDescription>
                        </EmptyHeader>
                    </Empty>
                ) : (
                    <MessageScroller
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
                aria-describedby="task-ai-chat-hint"
                onSubmit={handleSubmit}
            >
                <Field data-invalid={isEmptyDescription}>
                    <FieldLabel htmlFor="task-ai-chat-input" className="sr-only">
                        Сообщение ИИ-помощнику
                    </FieldLabel>
                    <InputGroup>
                        <InputGroupTextarea
                            ref={inputRef}
                            id="task-ai-chat-input"
                            name="message"
                            rows={1}
                            value={draft}
                            placeholder="Написать сообщение…"
                            autoComplete="off"
                            aria-invalid={isEmptyDescription}
                            aria-describedby="task-ai-chat-hint"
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

                <p id="task-ai-chat-hint" className="text-xs text-muted-foreground">
                    {isEmptyDescription
                        ? 'Добавьте описание задачи — без него ИИ-помощник не сможет ответить.'
                        : 'Enter — отправить, Shift+Enter — новая строка. ИИ может ошибаться.'}
                    {dailyLimit ? (
                        <span className="ms-1">
                            Токенов за сутки: {dailyLimit.used}/{dailyLimit.limit}.
                        </span>
                    ) : null}
                </p>
            </form>
        </aside>
    )
}
