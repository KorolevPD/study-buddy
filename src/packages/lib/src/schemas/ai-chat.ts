import { z } from 'zod'

/** Максимальная длина сообщения пользователя в чате с ИИ. */
export const AI_CHAT_MESSAGE_MAX_LENGTH = 4000

/** Максимальная длина идентификатора задачи или чата. */
export const AI_CHAT_ID_MAX_LENGTH = 64

/**
 * Режим чата: `task` — диалог по конкретной задаче, `general` — общий
 * учебный чат на дашборде без привязки к задаче.
 */
export const AI_CHAT_SCOPES = ['task', 'general'] as const

export type AIChatScope = (typeof AI_CHAT_SCOPES)[number]

const scopeSchema = z
    .enum(AI_CHAT_SCOPES)
    // Явного режима может не быть у старых клиентов — тогда это чат по задаче.
    .default('task')

const chatIdSchema = z
    .string({ message: 'Некорректный идентификатор' })
    .trim()
    .min(1, 'Некорректный идентификатор')
    .max(AI_CHAT_ID_MAX_LENGTH, 'Некорректный идентификатор')

const messageSchema = z
    .string({ message: 'Введите сообщение' })
    .trim()
    .min(1, 'Сообщение не может быть пустым')
    .max(
        AI_CHAT_MESSAGE_MAX_LENGTH,
        `Сообщение не может быть длиннее ${AI_CHAT_MESSAGE_MAX_LENGTH} символов`
    )

/**
 * Проверяет соответствие выбранного режима и `taskId`:
 * чат по задаче требует задачу, общий чат её не принимает. Иначе непонятно,
 * какую историю загружать и какой системный промпт строить.
 */
function checkScope(
    value: { scope: AIChatScope; taskId?: string | undefined },
    ctx: z.RefinementCtx
): void {
    if (value.scope === 'task' && !value.taskId) {
        ctx.addIssue({
            code: 'custom',
            path: ['taskId'],
            message: 'Укажите задачу для чата по задаче',
        })
    }

    if (value.scope === 'general' && value.taskId) {
        ctx.addIssue({
            code: 'custom',
            path: ['taskId'],
            message: 'Общий чат не привязан к задаче',
        })
    }
}

/** Тело запроса `POST /api/ai/chat`: режим, задача (для `task`), чат и текст. */
export const aiChatRequestSchema = z
    .object({
        scope: scopeSchema,
        taskId: chatIdSchema.optional(),
        chatId: chatIdSchema.optional(),
        message: messageSchema,
    })
    .superRefine(checkScope)

/** Параметры `GET /api/ai/chat`: история по задаче или общий чат. */
export const aiChatHistoryQuerySchema = z
    .object({
        scope: scopeSchema,
        taskId: chatIdSchema.optional(),
        chatId: chatIdSchema.optional(),
    })
    .superRefine(checkScope)

export type AIChatRequestInput = z.infer<typeof aiChatRequestSchema>
export type AIChatHistoryQuery = z.infer<typeof aiChatHistoryQuerySchema>
