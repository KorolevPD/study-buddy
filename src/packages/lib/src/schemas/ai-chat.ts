import { z } from 'zod'

/** Максимальная длина сообщения пользователя в чате с ИИ. */
export const AI_CHAT_MESSAGE_MAX_LENGTH = 4000

/** Максимальная длина идентификатора задачи или чата. */
export const AI_CHAT_ID_MAX_LENGTH = 64

/** Максимум изображений задания, которые можно приложить к одному сообщению. */
export const AI_CHAT_ATTACHMENT_MAX_COUNT = 5

const chatIdSchema = z
    .string({ message: 'Некорректный идентификатор' })
    .trim()
    .min(1, 'Некорректный идентификатор')
    .max(AI_CHAT_ID_MAX_LENGTH, 'Некорректный идентификатор')

/**
 * Тело запроса `POST /api/ai/chat`: задача, необязательный чат, текст
 * сообщения и идентификаторы уже сохранённых вложений задания.
 *
 * Сообщение может быть пустым, если к нему приложено хотя бы одно изображение
 * (Issue #59). Байты изображений в JSON не передаются — сервер читает их из БД.
 */
export const aiChatRequestSchema = z
    .object({
        taskId: chatIdSchema,
        chatId: chatIdSchema.optional(),
        message: z
            .string({ message: 'Введите сообщение' })
            .trim()
            .max(
                AI_CHAT_MESSAGE_MAX_LENGTH,
                `Сообщение не может быть длиннее ${AI_CHAT_MESSAGE_MAX_LENGTH} символов`
            )
            .optional()
            .default(''),
        attachmentIds: z
            .array(chatIdSchema)
            .max(
                AI_CHAT_ATTACHMENT_MAX_COUNT,
                `К сообщению можно приложить не больше ${AI_CHAT_ATTACHMENT_MAX_COUNT} изображений`
            )
            .optional()
            .default([]),
    })
    .refine((data) => data.message.length > 0 || data.attachmentIds.length > 0, {
        message: 'Введите сообщение или приложите изображение',
        path: ['message'],
    })
    .refine(
        (data) => new Set(data.attachmentIds).size === data.attachmentIds.length,
        {
            message: 'Некорректный список вложений',
            path: ['attachmentIds'],
        }
    )

/** Параметры `GET /api/ai/chat`: по задаче или по конкретному чату. */
export const aiChatHistoryQuerySchema = z.object({
    taskId: chatIdSchema,
    chatId: chatIdSchema.optional(),
})

/**
 * Входной тип запроса: `message` и `attachmentIds` необязательны, потому что
 * Zod подставляет значения по умолчанию. Так старые вызовы без вложений
 * остаются совместимыми (Issue #59).
 */
export type AIChatRequestInput = z.input<typeof aiChatRequestSchema>
export type AIChatHistoryQuery = z.infer<typeof aiChatHistoryQuerySchema>
