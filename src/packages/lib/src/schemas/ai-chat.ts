import { z } from 'zod'

/** Максимальная длина сообщения пользователя в чате с ИИ. */
export const AI_CHAT_MESSAGE_MAX_LENGTH = 4000

/** Максимальная длина идентификатора задачи или чата. */
export const AI_CHAT_ID_MAX_LENGTH = 64

const chatIdSchema = z
    .string({ message: 'Некорректный идентификатор' })
    .trim()
    .min(1, 'Некорректный идентификатор')
    .max(AI_CHAT_ID_MAX_LENGTH, 'Некорректный идентификатор')

/** Тело запроса `POST /api/ai/chat`: задача, необязательный чат и текст сообщения. */
export const aiChatRequestSchema = z.object({
    taskId: chatIdSchema,
    chatId: chatIdSchema.optional(),
    message: z
        .string({ message: 'Введите сообщение' })
        .trim()
        .min(1, 'Сообщение не может быть пустым')
        .max(
            AI_CHAT_MESSAGE_MAX_LENGTH,
            `Сообщение не может быть длиннее ${AI_CHAT_MESSAGE_MAX_LENGTH} символов`
        ),
})

/** Параметры `GET /api/ai/chat`: по задаче или по конкретному чату. */
export const aiChatHistoryQuerySchema = z.object({
    taskId: chatIdSchema,
    chatId: chatIdSchema.optional(),
})

export type AIChatRequestInput = z.infer<typeof aiChatRequestSchema>
export type AIChatHistoryQuery = z.infer<typeof aiChatHistoryQuerySchema>
