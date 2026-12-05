// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Сквозной сценарий ИИ-чата без реальной сети и реальной БД:
 * описание задачи → SSE-стрим → сохранение сообщений → дневной лимит.
 *
 * Prisma заменена состоянием в памяти, провайдер — детерминированным mock.
 * Так проверяется именно связка route → chat-service → лимиты, а не отдельные
 * функции по отдельности.
 */
const { authMock, prismaMock, rateLimitMock, providerMock, db } = vi.hoisted(() => {
    interface TaskRow {
        id: string
        userId: string
        title: string
        description: string | null
        startDate: Date
        endDate: Date
    }

    interface ChatRow {
        id: string
        userId: string
        taskId: string
    }

    interface MessageRow {
        id: string
        chatId: string
        role: 'USER' | 'ASSISTANT'
        content: string
        tokensUsed: number
        createdAt: Date
    }

    const db = {
        tasks: [] as TaskRow[],
        chats: [] as ChatRow[],
        messages: [] as MessageRow[],
        seq: 0,
    }

    const prismaMock = {
        task: {
            findFirst: vi.fn(
                async (args: { where: { id: string; userId: string } }) =>
                    db.tasks.find(
                        (task) =>
                            task.id === args.where.id && task.userId === args.where.userId
                    ) ?? null
            ),
        },
        aIChat: {
            findFirst: vi.fn(
                async (args: {
                    where: { id?: string; userId: string; taskId: string }
                }) =>
                    db.chats.find(
                        (chat) =>
                            chat.userId === args.where.userId &&
                            chat.taskId === args.where.taskId &&
                            (args.where.id === undefined || chat.id === args.where.id)
                    ) ?? null
            ),
            create: vi.fn(
                async (args: { data: { userId: string; taskId: string } }) => {
                    db.seq += 1
                    const chat: ChatRow = {
                        id: `chat-${db.seq}`,
                        userId: args.data.userId,
                        taskId: args.data.taskId,
                    }
                    db.chats.push(chat)
                    return { id: chat.id }
                }
            ),
        },
        aIMessage: {
            findMany: vi.fn(
                async (args: {
                    where: { chatId: string }
                    take?: number
                    orderBy?: { createdAt: 'asc' | 'desc' }
                }) => {
                    const direction = args.orderBy?.createdAt === 'asc' ? 1 : -1
                    const rows = db.messages
                        .filter((message) => message.chatId === args.where.chatId)
                        .sort(
                            (left, right) =>
                                direction *
                                (left.createdAt.getTime() - right.createdAt.getTime())
                        )
                    return (args.take ? rows.slice(0, args.take) : rows).map((message) => ({
                        id: message.id,
                        role: message.role,
                        content: message.content,
                        tokensUsed: message.tokensUsed,
                        createdAt: message.createdAt,
                    }))
                }
            ),
            create: vi.fn(
                async (args: {
                    data: {
                        chatId: string
                        role: 'USER' | 'ASSISTANT'
                        content: string
                        tokensUsed: number
                    }
                }) => {
                    db.seq += 1
                    const message: MessageRow = {
                        id: `msg-${db.seq}`,
                        chatId: args.data.chatId,
                        role: args.data.role,
                        content: args.data.content,
                        tokensUsed: args.data.tokensUsed,
                        createdAt: new Date(),
                    }
                    db.messages.push(message)
                    return { id: message.id }
                }
            ),
            aggregate: vi.fn(
                async (args: {
                    where: {
                        chat: { userId: string }
                        createdAt: { gte: Date; lt: Date }
                    }
                }) => {
                    const chatIds = new Set(
                        db.chats
                            .filter((chat) => chat.userId === args.where.chat.userId)
                            .map((chat) => chat.id)
                    )
                    const used = db.messages
                        .filter(
                            (message) =>
                                chatIds.has(message.chatId) &&
                                message.createdAt >= args.where.createdAt.gte &&
                                message.createdAt < args.where.createdAt.lt
                        )
                        .reduce((sum, message) => sum + message.tokensUsed, 0)
                    return { _sum: { tokensUsed: used } }
                }
            ),
        },
    }

    const rateLimitMock = {
        checkRateLimit: vi.fn(),
    }

    const authMock = {
        getCurrentUser: vi.fn(),
    }

    const providerMock = {
        chat: vi.fn(),
        getAIProvider: vi.fn(),
    }

    return { authMock, prismaMock, rateLimitMock, providerMock, db }
})

vi.mock('@/lib/auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/ai/rate-limit', () => rateLimitMock)
vi.mock('@/lib/ai/provider', () => providerMock)

import { GET, POST } from './route'

const USER = { id: 'u1' }
const TASK = {
    id: 't1',
    userId: USER.id,
    title: 'Доклад по истории',
    description: 'Подготовить доклад по истории на 5 страниц',
    startDate: new Date('2026-12-04T00:00:00.000Z'),
    endDate: new Date('2026-12-06T00:00:00.000Z'),
}
const DAILY_LIMIT = 50
const TOKENS_PER_REPLY = 60

const ENV_KEYS = [
    'AI_DAILY_TOKEN_LIMIT',
    'AI_RATE_LIMIT_PER_MINUTE',
    'AI_CHAT_HISTORY_LIMIT',
] as const
const originalEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {}

function postRequest(body: unknown): Request {
    return new Request('http://localhost/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
}

function getRequest(query: string): Request {
    return new Request(`http://localhost/api/ai/chat?${query}`)
}

function resetDatabase() {
    db.tasks = [TASK]
    db.chats = []
    db.messages = []
    db.seq = 0
}

beforeAll(() => {
    for (const key of ENV_KEYS) {
        originalEnv[key] = process.env[key]
    }
    process.env.AI_DAILY_TOKEN_LIMIT = String(DAILY_LIMIT)
    process.env.AI_RATE_LIMIT_PER_MINUTE = '20'
    process.env.AI_CHAT_HISTORY_LIMIT = '20'
})

afterAll(() => {
    for (const key of ENV_KEYS) {
        if (originalEnv[key] === undefined) {
            delete process.env[key]
        } else {
            process.env[key] = originalEnv[key]
        }
    }
})

beforeEach(() => {
    vi.clearAllMocks()
    resetDatabase()

    authMock.getCurrentUser.mockResolvedValue(USER)
    rateLimitMock.checkRateLimit.mockResolvedValue({
        allowed: true,
        limit: 20,
        count: 1,
        remaining: 19,
        resetAt: new Date('2026-12-05T10:01:00.000Z'),
        retryAfterSeconds: 0,
    })
    providerMock.chat.mockResolvedValue({
        text: 'План доклада: введение, основная часть, вывод. '.repeat(4),
        provider: 'gigachat',
        model: 'GigaChat',
        usage: {
            promptTokens: 30,
            completionTokens: 30,
            totalTokens: TOKENS_PER_REPLY,
            estimated: false,
        },
        tokensUsed: TOKENS_PER_REPLY,
    })
    providerMock.getAIProvider.mockReturnValue({
        name: 'gigachat',
        model: 'GigaChat',
        chat: providerMock.chat,
    })
})

describe('E2E ИИ-чата на mock-провайдере', () => {
    it('должен пройти путь описание → стрим → сохранение → дневной лимит', async () => {
        // Дано: задача с описанием и настроенный mock-провайдер

        // Когда: пользователь отправляет сообщение
        const response = await POST(postRequest({ taskId: 't1', message: 'Что делать?' }))
        const stream = await response.text()

        // Тогда: ответ приходит SSE-потоком meta → delta → done
        expect(response.status).toBe(200)
        expect(response.headers.get('content-type')).toContain('text/event-stream')
        expect(stream).toContain('event: meta')
        expect(stream).toContain('event: delta')
        expect(stream).toContain('event: done')

        // Тогда: описание задачи ушло в системный промпт провайдера
        const providerRequest = providerMock.chat.mock.calls[0]?.[0] as {
            messages: Array<{ role: string; content: string }>
        }
        expect(providerRequest.messages[0]?.role).toBe('system')
        expect(providerRequest.messages[0]?.content).toContain(
            'Подготовить доклад по истории на 5 страниц'
        )
        expect(providerRequest.messages.at(-1)).toEqual({
            role: 'user',
            content: 'Что делать?',
        })

        // Тогда: сообщение пользователя и ответ ассистента сохранены с tokensUsed
        expect(db.messages.map((message) => message.role)).toEqual(['USER', 'ASSISTANT'])
        expect(db.messages[1]?.tokensUsed).toBe(TOKENS_PER_REPLY)

        // Тогда: история доступна через GET в хронологическом порядке
        const historyResponse = await GET(getRequest('taskId=t1'))
        const history = (await historyResponse.json()) as {
            messages: Array<{ role: string; content: string }>
        }
        expect(historyResponse.status).toBe(200)
        expect(history.messages.map((message) => message.role)).toEqual([
            'user',
            'assistant',
        ])

        // Когда: следующий запрос превышает дневной лимит UTC
        const blocked = await POST(postRequest({ taskId: 't1', message: 'Ещё вопрос' }))
        const blockedBody = (await blocked.json()) as {
            error: { code: string; limit: number }
        }

        // Тогда: 429 daily_limit, провайдер повторно не вызывается,
        // новое сообщение пользователя не сохраняется
        expect(blocked.status).toBe(429)
        expect(blockedBody.error.code).toBe('daily_limit')
        expect(blockedBody.error.limit).toBe(DAILY_LIMIT)
        expect(providerMock.chat).toHaveBeenCalledTimes(1)
        expect(db.messages).toHaveLength(2)
    })

    it('должен усекать историю до AI_CHAT_HISTORY_LIMIT перед отправкой провайдеру', async () => {
        // Дано: в чате уже 25 сообщений
        db.chats.push({ id: 'chat-existing', userId: USER.id, taskId: TASK.id })
        const base = new Date('2026-12-01T00:00:00.000Z').getTime()
        for (let index = 0; index < 25; index += 1) {
            db.messages.push({
                id: `seed-${index}`,
                chatId: 'chat-existing',
                role: index % 2 === 0 ? 'USER' : 'ASSISTANT',
                content: `msg-${index}`,
                tokensUsed: 0,
                createdAt: new Date(base + index * 60_000),
            })
        }

        // Когда: пользователь отправляет новое сообщение
        const response = await POST(postRequest({ taskId: 't1', message: 'Новый вопрос' }))
        await response.text()

        // Тогда: провайдер получает системный промпт, последние 20 сообщений
        // в хронологии и текущее сообщение, а не всю историю
        const providerRequest = providerMock.chat.mock.calls[0]?.[0] as {
            messages: Array<{ role: string; content: string }>
        }
        expect(providerRequest.messages).toHaveLength(22)
        expect(providerRequest.messages[0]?.role).toBe('system')
        expect(providerRequest.messages[1]?.content).toBe('msg-5')
        expect(providerRequest.messages[20]?.content).toBe('msg-24')
        expect(providerRequest.messages[21]).toEqual({
            role: 'user',
            content: 'Новый вопрос',
        })
    })

    it('должен закрывать доступ к чужой задаче без вызова провайдера', async () => {
        // Дано: пользователь подставляет taskId, которого у него нет
        const response = await POST(postRequest({ taskId: 'foreign-task', message: 'Привет' }))

        // Тогда: 404, провайдер не вызывается, данные не создаются
        expect(response.status).toBe(404)
        expect(providerMock.chat).not.toHaveBeenCalled()
        expect(db.messages).toHaveLength(0)
        expect(db.chats).toHaveLength(0)
    })
})
