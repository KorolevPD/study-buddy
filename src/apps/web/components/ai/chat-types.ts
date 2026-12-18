import type { AIChatSource } from '@workspace/lib'

export type { AIChatSource }

/** Роль автора сообщения в UI-чате. */
export type AIChatRole = 'user' | 'assistant'

/** Режим чата: по задаче или общий учебный чат на дашборде. */
export type AIChatScope = 'task' | 'general'

/** Сообщение в ленте ИИ-помощника. */
export interface AIChatEntry {
    id: string
    role: AIChatRole
    content: string
    /** Ответ ещё стримится. */
    pending?: boolean
    /** Не удалось получить ответ; текст можно отправить повторно. */
    failed?: boolean
    /** Источники ответа общего чата — документы программы (Issue #69). */
    sources?: AIChatSource[]
}

/** Ответ `GET /api/ai/chat`: история чата в хронологическом порядке. */
export interface AIChatHistoryResponse {
    scope?: AIChatScope
    /** `null` у общего чата. */
    taskId: string | null
    chatId: string | null
    messages: Array<{
        id: string
        role: AIChatRole
        content: string
        tokensUsed: number
        createdAt: string
        /** Источники ответа; есть только у ответов с RAG. */
        sources?: AIChatSource[]
    }>
}

export interface AIChatMetaEvent {
    chatId: string
    taskId: string | null
    userMessageId: string
    dailyTokenLimit: number
    dailyTokensUsed: number
    limitResetAt: string
}

export interface AIChatDeltaEvent {
    delta: string
}

export interface AIChatDoneEvent {
    chatId: string
    assistantMessageId: string
    tokensUsed: number
    dailyTokensUsed: number
    dailyTokenLimit: number
    /** Документы программы, использованные для ответа (Issue #69). */
    sources?: AIChatSource[]
}

export interface AIChatErrorEvent {
    code: string
    message: string
    retryable?: boolean
    userMessageId?: string
}

export interface AIChatErrorResponse {
    error: {
        code: string
        message: string
    }
}

/** Фиксированный ответ, если у задачи нет описания. */
export const EMPTY_DESCRIPTION_REPLY =
    'В описании задачи пока нет деталей. Добавьте описание — и я помогу разобраться.'

/** Порог «слишком короткого» описания для уточняющих вопросов. */
export const SHORT_DESCRIPTION_MIN_WORDS = 4

/** Проверяет, что описание отсутствует или состоит из пробелов. */
export function isDescriptionEmpty(description: string | null | undefined): boolean {
    return (description ?? '').trim().length === 0
}

/** Считает слова в описании задачи. */
export function countWords(text: string | null | undefined): number {
    const normalized = (text ?? '').trim()
    if (normalized.length === 0) return 0
    return normalized.split(/\s+/u).filter(Boolean).length
}

/** Описание короче четырёх слов: модель обязана задать уточняющий вопрос. */
export function isDescriptionShort(description: string | null | undefined): boolean {
    const words = countWords(description)
    return words > 0 && words < SHORT_DESCRIPTION_MIN_WORDS
}
