import { aiChatHistoryQuerySchema, aiChatRequestSchema } from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import {
    ChatAccessError,
    ChatAttachmentError,
    ChatConfigError,
    ChatDailyLimitError,
    ChatProviderError,
    ChatRateLimitError,
    chunkText,
    generateAssistantReply,
    getChatHistory,
    prepareChat,
    toChatProviderError,
    type PreparedChat,
} from '@/lib/ai/chat-service'
import { getAIProvider } from '@/lib/ai/provider'
import { AIProviderConfigError, type AIProvider } from '@/lib/ai/provider-types'

export const dynamic = 'force-dynamic'

const SSE_HEADERS = {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
} as const

function jsonError(status: number, code: string, message: string): Response {
    return Response.json({ error: { code, message } }, { status })
}

/** Преобразует доменные ошибки чата в HTTP-ответы до старта стрима. */
function chatErrorResponse(error: unknown): Response {
    if (error instanceof ChatRateLimitError) {
        return Response.json(
            {
                error: {
                    code: 'rate_limit',
                    message: `Слишком много запросов. Повторите через ${error.retryAfterSeconds} с.`,
                    retryAfterSeconds: error.retryAfterSeconds,
                },
            },
            {
                status: 429,
                headers: { 'Retry-After': String(error.retryAfterSeconds) },
            }
        )
    }

    if (error instanceof ChatDailyLimitError) {
        const resetAt = error.resetAt.toISOString()
        const retryAfterSeconds = Math.max(
            1,
            Math.ceil((error.resetAt.getTime() - Date.now()) / 1000)
        )
        return Response.json(
            {
                error: {
                    code: 'daily_limit',
                    message: `Дневной лимит токенов исчерпан (${error.used}/${error.limit}). Лимит сбросится ${resetAt} (UTC).`,
                    used: error.used,
                    limit: error.limit,
                    resetAt,
                    retryAfterSeconds,
                },
            },
            {
                status: 429,
                headers: { 'Retry-After': String(retryAfterSeconds) },
            }
        )
    }

    if (error instanceof ChatAccessError) {
        return jsonError(404, 'not_found', error.message)
    }

    if (error instanceof ChatAttachmentError) {
        return jsonError(400, 'attachment_not_found', error.message)
    }

    if (error instanceof AIProviderConfigError) {
        return jsonError(
            500,
            'provider_config',
            'ИИ-помощник не настроен. Сообщите администратору.'
        )
    }

    if (error instanceof ChatConfigError) {
        return jsonError(500, 'config_error', error.message)
    }

    return jsonError(500, 'internal_error', 'Не удалось обработать запрос к ИИ')
}

function sseEvent(event: string, data: unknown): string {
    return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

/**
 * SSE-поток ответа ассистента.
 *
 * Заголовки уже отправлены, поэтому ошибку провайдера передаём событием
 * `error`: пользователь видит понятный текст, а сохранённое сообщение можно
 * отправить повторно. Событие `done` закрывает стрим штатно.
 */
function createChatStream(prepared: PreparedChat, provider: AIProvider): Response {
    const encoder = new TextEncoder()

    const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
            const send = (event: string, data: unknown) => {
                controller.enqueue(encoder.encode(sseEvent(event, data)))
            }

            send('meta', {
                chatId: prepared.chatId,
                taskId: prepared.taskId,
                userMessageId: prepared.userMessageId,
                dailyTokenLimit: prepared.daily.limit,
                dailyTokensUsed: prepared.daily.used,
                limitResetAt: prepared.daily.resetAt.toISOString(),
            })

            try {
                const reply = await generateAssistantReply({ prepared, provider })

                for (const delta of chunkText(reply.text)) {
                    send('delta', { delta })
                }

                send('done', {
                    chatId: prepared.chatId,
                    assistantMessageId: reply.assistantMessageId,
                    tokensUsed: reply.tokensUsed,
                    provider: reply.provider,
                    model: reply.model,
                    estimated: reply.estimated,
                    sources: reply.sources,
                    dailyTokensUsed: prepared.daily.used + reply.tokensUsed,
                    dailyTokenLimit: prepared.daily.limit,
                    limitResetAt: prepared.daily.resetAt.toISOString(),
                })
            } catch (error) {
                const providerError =
                    error instanceof ChatProviderError
                        ? error
                        : toChatProviderError(error)

                send('error', {
                    code: providerError.kind,
                    message: providerError.message,
                    retryable: providerError.retryable,
                    userMessageId: prepared.userMessageId,
                })
            } finally {
                controller.close()
            }
        },
    })

    return new Response(stream, { status: 200, headers: SSE_HEADERS })
}

/** Отправка сообщения в ИИ-чат с потоковым ответом (SSE). */
export async function POST(request: Request): Promise<Response> {
    const user = await getCurrentUser()
    if (!user) {
        return jsonError(401, 'unauthorized', 'Требуется авторизация')
    }

    let payload: unknown
    try {
        payload = await request.json()
    } catch {
        return jsonError(400, 'invalid_json', 'Некорректный JSON в теле запроса')
    }

    const parsed = aiChatRequestSchema.safeParse(payload)
    if (!parsed.success) {
        return Response.json(
            {
                error: {
                    code: 'validation_error',
                    message: 'Проверьте сообщение и режим чата',
                    issues: parsed.error.issues.map((issue) => ({
                        path: issue.path.map(String).join('.'),
                        message: issue.message,
                    })),
                },
            },
            { status: 400 }
        )
    }

    let provider: AIProvider
    try {
        provider = getAIProvider()
    } catch (error) {
        return chatErrorResponse(error)
    }

    // Изображения поддерживает только RouterAI (Issue #59). Текстовый чат
    // продолжает работать на любом провайдере.
    if (parsed.data.attachmentIds.length > 0 && !provider.supportsVision) {
        return jsonError(
            400,
            'vision_unsupported',
            'Работа с изображениями доступна только с провайдером RouterAI. Текстовый чат продолжает работать.'
        )
    }

    let prepared: PreparedChat
    try {
        prepared = await prepareChat({
            userId: user.id,
            input: parsed.data,
            viewer: user,
        })
    } catch (error) {
        return chatErrorResponse(error)
    }

    return createChatStream(prepared, provider)
}

/**
 * История чата для загрузки панели «Помощь ИИ»: по задаче (`taskId`) или
 * общая (`scope=general`), без привязки к задаче.
 */
export async function GET(request: Request): Promise<Response> {
    const user = await getCurrentUser()
    if (!user) {
        return jsonError(401, 'unauthorized', 'Требуется авторизация')
    }

    const url = new URL(request.url)
    const parsed = aiChatHistoryQuerySchema.safeParse({
        scope: url.searchParams.get('scope') ?? undefined,
        taskId: url.searchParams.get('taskId') ?? undefined,
        chatId: url.searchParams.get('chatId') ?? undefined,
    })
    if (!parsed.success) {
        return Response.json(
            {
                error: {
                    code: 'validation_error',
                    message: 'Проверьте параметры чата',
                    issues: parsed.error.issues.map((issue) => ({
                        path: issue.path.map(String).join('.'),
                        message: issue.message,
                    })),
                },
            },
            { status: 400 }
        )
    }

    try {
        const history = await getChatHistory({
            userId: user.id,
            scope: parsed.data.scope,
            taskId: parsed.data.taskId,
            chatId: parsed.data.chatId,
            viewer: user,
        })
        return Response.json(history)
    } catch (error) {
        return chatErrorResponse(error)
    }
}
