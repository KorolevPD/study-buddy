'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { consumeSSE } from './chat-sse'
import {
    EMPTY_DESCRIPTION_REPLY,
    isDescriptionEmpty,
    type AIChatDoneEvent,
    type AIChatDeltaEvent,
    type AIChatEntry,
    type AIChatErrorEvent,
    type AIChatErrorResponse,
    type AIChatHistoryResponse,
    type AIChatMetaEvent,
} from './chat-types'

interface TaskChatOptions {
    /** Режим по умолчанию — чат по конкретной задаче. */
    scope?: 'task'
    taskId: string
    description: string | null | undefined
}

interface GeneralChatOptions {
    /** Общий учебный чат на дашборде: без задачи и без описания. */
    scope: 'general'
}

type UseAIChatOptions = TaskChatOptions | GeneralChatOptions

/** Читает понятное сообщение об ошибке из JSON-ответа API. */
async function readErrorMessage(response: Response): Promise<string> {
    try {
        const payload = (await response.json()) as AIChatErrorResponse
        return payload.error?.message ?? 'Не удалось выполнить запрос к ИИ-помощнику.'
    } catch {
        return 'Не удалось выполнить запрос к ИИ-помощнику.'
    }
}

/**
 * Состояние ИИ-чата: загрузка истории, отправка сообщения и разбор SSE-потока.
 * История всегда перечитывается при открытии панели, поэтому порядок и
 * сохранность сообщений задаёт сервер. Режимы `task` и `general` используют
 * один и тот же транспорт — различаются только запросы и контекст промпта.
 */
export function useAIChat(options: UseAIChatOptions) {
    const scope = options.scope === 'general' ? 'general' : 'task'
    const taskId = options.scope === 'general' ? undefined : options.taskId
    const description = options.scope === 'general' ? undefined : options.description
    const [messages, setMessages] = useState<AIChatEntry[]>([])
    const [chatId, setChatId] = useState<string | null>(null)
    const [isLoadingHistory, setIsLoadingHistory] = useState(true)
    const [isStreaming, setIsStreaming] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [dailyLimit, setDailyLimit] = useState<{ used: number; limit: number } | null>(null)

    const idCounter = useRef(0)
    const abortRef = useRef<AbortController | null>(null)
    const nextLocalId = useCallback((kind: 'user' | 'assistant') => {
        idCounter.current += 1
        return `local-${kind}-${idCounter.current}`
    }, [])

    useEffect(() => {
        const controller = new AbortController()
        abortRef.current = controller
        setIsLoadingHistory(true)
        setError(null)
        setMessages([])
        setChatId(null)

        const load = async () => {
            try {
                const query =
                    scope === 'general'
                        ? 'scope=general'
                        : `taskId=${encodeURIComponent(taskId ?? '')}`
                const response = await fetch(`/api/ai/chat?${query}`, {
                    method: 'GET',
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                })

                if (!response.ok) {
                    setError(await readErrorMessage(response))
                    return
                }

                const history = (await response.json()) as AIChatHistoryResponse
                setChatId(history.chatId)
                setMessages(
                    history.messages.map((message) => ({
                        id: message.id,
                        role: message.role,
                        content: message.content,
                        ...(message.sources && message.sources.length > 0
                            ? { sources: message.sources }
                            : {}),
                    }))
                )
            } catch (caught) {
                if (controller.signal.aborted) return
                setError(
                    caught instanceof Error && caught.message
                        ? caught.message
                        : 'Не удалось загрузить историю чата.'
                )
            } finally {
                if (!controller.signal.aborted) setIsLoadingHistory(false)
            }
        }

        void load()

        return () => controller.abort()
    }, [scope, taskId])

    const sendMessage = useCallback(
        async (rawText: string, attachmentIds: readonly string[] = []) => {
            const text = rawText.trim()
            const hasAttachments = attachmentIds.length > 0
            if ((text.length === 0 && !hasAttachments) || isStreaming) return

            // Без описания и без изображения провайдер не вызывается:
            // показываем фиксированный ответ. Общий чат не привязан к задаче,
            // поэтому проверка к нему не применяется (Issue #60).
            if (scope === 'task' && isDescriptionEmpty(description) && !hasAttachments) {
                const assistantId = nextLocalId('assistant')
                setMessages((current) => [
                    ...current,
                    { id: nextLocalId('user'), role: 'user', content: text },
                    {
                        id: assistantId,
                        role: 'assistant',
                        content: EMPTY_DESCRIPTION_REPLY,
                    },
                ])
                setError(null)
                return
            }

            const userId = nextLocalId('user')
            const assistantId = nextLocalId('assistant')
            const displayText = text || 'Изображение задания'
            setMessages((current) => [
                ...current,
                { id: userId, role: 'user', content: displayText },
                { id: assistantId, role: 'assistant', content: '', pending: true },
            ])
            setError(null)
            setIsStreaming(true)

            const updateAssistant = (updater: (entry: AIChatEntry) => AIChatEntry) => {
                setMessages((current) =>
                    current.map((entry) => (entry.id === assistantId ? updater(entry) : entry))
                )
            }

            const controller = new AbortController()
            abortRef.current = controller

            try {
                const response = await fetch('/api/ai/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(
                        scope === 'general'
                            ? {
                                  scope: 'general',
                                  ...(chatId ? { chatId } : {}),
                                  message: text,
                              }
                            : {
                                  taskId,
                                  ...(chatId ? { chatId } : {}),
                                  message: text,
                                  ...(hasAttachments ? { attachmentIds } : {}),
                              }
                    ),
                    signal: controller.signal,
                })

                if (!response.ok) {
                    const message = await readErrorMessage(response)
                    setMessages((current) => current.filter((entry) => entry.id !== assistantId))
                    setError(message)
                    return
                }

                if (!response.body) {
                    setMessages((current) => current.filter((entry) => entry.id !== assistantId))
                    setError('ИИ-помощник вернул пустой ответ. Попробуйте ещё раз.')
                    return
                }

                await consumeSSE(response.body, ({ event, data }) => {
                    if (event === 'meta') {
                        const meta = data as AIChatMetaEvent
                        setChatId(meta.chatId)
                        setDailyLimit({ used: meta.dailyTokensUsed, limit: meta.dailyTokenLimit })
                        return
                    }

                    if (event === 'delta') {
                        const { delta } = data as AIChatDeltaEvent
                        updateAssistant((entry) => ({
                            ...entry,
                            content: entry.content + delta,
                        }))
                        return
                    }

                    if (event === 'done') {
                        const done = data as AIChatDoneEvent
                        setDailyLimit({
                            used: done.dailyTokensUsed,
                            limit: done.dailyTokenLimit,
                        })
                        updateAssistant((entry) => ({
                            ...entry,
                            pending: false,
                            ...(done.sources && done.sources.length > 0
                                ? { sources: done.sources }
                                : {}),
                        }))
                        return
                    }

                    if (event === 'error') {
                        const failure = data as AIChatErrorEvent
                        updateAssistant((entry) => ({
                            ...entry,
                            content: failure.message,
                            pending: false,
                            failed: true,
                        }))
                        setError(failure.message)
                    }
                })
            } catch (caught) {
                if (controller.signal.aborted) return
                setMessages((current) => current.filter((entry) => entry.id !== assistantId))
                setError(
                    caught instanceof Error && caught.message
                        ? caught.message
                        : 'Не удалось получить ответ. Попробуйте ещё раз.'
                )
            } finally {
                if (!controller.signal.aborted) setIsStreaming(false)
            }
        },
        [chatId, description, isStreaming, nextLocalId, scope, taskId]
    )

    useEffect(() => () => abortRef.current?.abort(), [])

    return {
        messages,
        chatId,
        isLoadingHistory,
        isStreaming,
        error,
        dailyLimit,
        sendMessage,
        clearError: () => setError(null),
    }
}
