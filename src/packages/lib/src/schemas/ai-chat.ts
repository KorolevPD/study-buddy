import { z } from 'zod'

/** Максимальная длина сообщения пользователя в чате с ИИ. */
export const AI_CHAT_MESSAGE_MAX_LENGTH = 4000

/** Максимальная длина идентификатора задачи или чата. */
export const AI_CHAT_ID_MAX_LENGTH = 64

/** Максимум изображений задания, которые можно приложить к одному сообщению. */
export const AI_CHAT_ATTACHMENT_MAX_COUNT = 5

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

// Сообщение может быть пустым, если к нему приложено изображение (Issue #59).
const messageSchema = z
    .string({ message: 'Введите сообщение' })
    .trim()
    .max(
        AI_CHAT_MESSAGE_MAX_LENGTH,
        `Сообщение не может быть длиннее ${AI_CHAT_MESSAGE_MAX_LENGTH} символов`
    )
    .optional()
    .default('')

const attachmentIdsSchema = z
    .array(chatIdSchema)
    .max(
        AI_CHAT_ATTACHMENT_MAX_COUNT,
        `К сообщению можно приложить не больше ${AI_CHAT_ATTACHMENT_MAX_COUNT} изображений`
    )
    .optional()
    .default([])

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

/**
 * Тело запроса `POST /api/ai/chat`: режим, задача (для `task`), чат, текст
 * сообщения и идентификаторы уже сохранённых вложений задания.
 *
 * Сообщение может быть пустым, если к нему приложено хотя бы одно изображение
 * (Issue #59). Байты изображений в JSON не передаются — сервер читает их из БД.
 */
export const aiChatRequestSchema = z
    .object({
        scope: scopeSchema,
        taskId: chatIdSchema.optional(),
        chatId: chatIdSchema.optional(),
        message: messageSchema,
        attachmentIds: attachmentIdsSchema,
    })
    .superRefine((value, ctx) => {
        checkScope(value, ctx)

        if (value.message.length === 0 && value.attachmentIds.length === 0) {
            ctx.addIssue({
                code: 'custom',
                path: ['message'],
                message: 'Введите сообщение или приложите изображение',
            })
        }

        if (new Set(value.attachmentIds).size !== value.attachmentIds.length) {
            ctx.addIssue({
                code: 'custom',
                path: ['attachmentIds'],
                message: 'Некорректный список вложений',
            })
        }

        // Изображения доступны только в чате по задаче (Issue #59, #60).
        if (value.scope === 'general' && value.attachmentIds.length > 0) {
            ctx.addIssue({
                code: 'custom',
                path: ['attachmentIds'],
                message: 'Изображения доступны только в чате по задаче',
            })
        }
    })

/** Параметры `GET /api/ai/chat`: история по задаче или общий чат. */
export const aiChatHistoryQuerySchema = z
    .object({
        scope: scopeSchema,
        taskId: chatIdSchema.optional(),
        chatId: chatIdSchema.optional(),
    })
    .superRefine(checkScope)

/**
 * Входной тип запроса: `scope`, `message` и `attachmentIds` необязательны,
 * потому что Zod подставляет значения по умолчанию. Так старые вызовы без
 * режима и вложений остаются совместимыми (Issue #59, #60).
 */
export type AIChatRequestInput = z.input<typeof aiChatRequestSchema>
export type AIChatHistoryQuery = z.infer<typeof aiChatHistoryQuerySchema>

/**
 * Источник ответа общего чата (Issue #69): документ образовательной программы,
 * фрагменты которого использовались для ответа. `url` ведёт на PDF в БД.
 */
export interface AIChatSource {
    documentId: string
    title: string
    url: string
}
