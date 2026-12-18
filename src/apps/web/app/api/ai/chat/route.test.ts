// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { authMock, prismaMock, rateLimitMock, providerMock, ragMock } = vi.hoisted(() => ({
    authMock: {
        getCurrentUser: vi.fn(),
    },
    prismaMock: {
        task: {
            findFirst: vi.fn(),
        },
        taskAttachment: {
            findMany: vi.fn(),
        },
        aIChat: {
            findFirst: vi.fn(),
            create: vi.fn(),
        },
        aIMessage: {
            findMany: vi.fn(),
            create: vi.fn(),
            aggregate: vi.fn(),
        },
        aIUsageLog: {
            aggregate: vi.fn(),
        },
    },
    rateLimitMock: {
        checkRateLimit: vi.fn(),
    },
    providerMock: {
        getAIProvider: vi.fn(),
    },
    ragMock: {
        getProgramRagContext: vi.fn(),
    },
}))

vi.mock('@/lib/auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/ai/rate-limit', () => rateLimitMock)
vi.mock('@/lib/ai/provider', () => providerMock)
vi.mock('@/lib/rag/program-rag', () => ragMock)

import { AIProviderRequestError, type AIProvider } from '@/lib/ai/provider-types'
import { GET, POST } from './route'

const USER = { id: 'u1' }
const TASK = {
    id: 't1',
    title: 'Контрольная',
    description: 'Решить задачи',
    startDate: new Date('2026-12-04T00:00:00.000Z'),
    endDate: new Date('2026-12-06T00:00:00.000Z'),
}
const CHAT = { id: 'c1' }
const VALID_BODY = { taskId: 't1', message: 'Что делать?' }

let provider: AIProvider & { chat: ReturnType<typeof vi.fn> }

function createProvider(text = 'Ответ ассистента. '.repeat(10)) {
    const chat = vi.fn().mockResolvedValue({
        text,
        provider: 'gigachat',
        model: 'GigaChat',
        usage: {
            promptTokens: 4,
            completionTokens: 3,
            totalTokens: 7,
            estimated: false,
        },
        tokensUsed: 7,
    })
    return {
        provider: {
            name: 'gigachat',
            model: 'GigaChat',
            supportsVision: true,
            chat,
        } as unknown as AIProvider & {
            chat: ReturnType<typeof vi.fn>
        },
        chat,
    }
}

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

beforeEach(() => {
    vi.clearAllMocks()
    provider = createProvider().provider
    ragMock.getProgramRagContext.mockResolvedValue({
        status: 'no_program',
        chunks: [],
        sources: [],
    })
    authMock.getCurrentUser.mockResolvedValue(USER)
    providerMock.getAIProvider.mockReturnValue(provider)
    rateLimitMock.checkRateLimit.mockResolvedValue({
        allowed: true,
        limit: 20,
        count: 1,
        remaining: 19,
        resetAt: new Date('2026-12-05T10:01:00.000Z'),
        retryAfterSeconds: 0,
    })
    prismaMock.task.findFirst.mockResolvedValue(TASK)
    prismaMock.aIChat.findFirst.mockResolvedValue(CHAT)
    prismaMock.aIMessage.aggregate.mockResolvedValue({ _sum: { tokensUsed: 0 } })
    prismaMock.aIUsageLog.aggregate.mockResolvedValue({ _sum: { tokensUsed: 0 } })
    prismaMock.aIMessage.findMany.mockResolvedValue([])
    prismaMock.taskAttachment.findMany.mockResolvedValue([])
    prismaMock.aIMessage.create.mockImplementation(
        async (args: { data: { role: string } }) => ({
            id: args.data.role === 'USER' ? 'm-user' : 'm-assistant',
        })
    )
})

describe('POST /api/ai/chat: доступ', () => {
    it('должен отвечать 401 без вызова провайдера и создания данных', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: вызывается эндпоинт
        const response = await POST(postRequest(VALID_BODY))

        // Тогда: 401, провайдер и БД не вызываются
        expect(response.status).toBe(401)
        expect(await response.json()).toMatchObject({
            error: { code: 'unauthorized' },
        })
        expect(provider.chat).not.toHaveBeenCalled()
        expect(prismaMock.task.findFirst).not.toHaveBeenCalled()
        expect(prismaMock.aIMessage.create).not.toHaveBeenCalled()
    })

    it('должен отвечать 404 на чужой taskId и не вызывать провайдера', async () => {
        // Дано: задача не принадлежит пользователю
        prismaMock.task.findFirst.mockResolvedValue(null)

        // Когда: подставляется чужой taskId
        const response = await POST(postRequest(VALID_BODY))

        // Тогда: 404, провайдер не вызывается, сообщения не создаются
        expect(response.status).toBe(404)
        expect(provider.chat).not.toHaveBeenCalled()
        expect(prismaMock.aIMessage.create).not.toHaveBeenCalled()
    })

    it('должен отвечать 404 на чужой chatId и не отдавать историю', async () => {
        // Дано: задача своя, чат чужой
        prismaMock.aIChat.findFirst.mockResolvedValue(null)

        // Когда: подставляется чужой chatId
        const response = await POST(
            postRequest({ ...VALID_BODY, chatId: 'foreign-chat' })
        )

        // Тогда: 404, история не читается, провайдер не вызывается
        expect(response.status).toBe(404)
        expect(prismaMock.aIMessage.findMany).not.toHaveBeenCalled()
        expect(provider.chat).not.toHaveBeenCalled()
    })
})

describe('POST /api/ai/chat: валидация и лимиты', () => {
    it('должен отклонять пустое, пробельное и слишком длинное сообщение', async () => {
        // Дано: невалидные сообщения
        const bodies = [
            { ...VALID_BODY, message: '' },
            { ...VALID_BODY, message: '   ' },
            { ...VALID_BODY, message: 'x'.repeat(4001) },
        ]

        // Когда: клиент отправляет каждое из них
        for (const body of bodies) {
            const response = await POST(postRequest(body))

            // Тогда: ошибка Zod, провайдер и БД не вызываются
            expect(response.status).toBe(400)
            expect(await response.json()).toMatchObject({
                error: { code: 'validation_error' },
            })
        }

        expect(provider.chat).not.toHaveBeenCalled()
        expect(prismaMock.task.findFirst).not.toHaveBeenCalled()
        expect(prismaMock.aIMessage.create).not.toHaveBeenCalled()
    })

    it('должен отвечать 429 с Retry-After при превышении rate limit', async () => {
        // Дано: rate limit превышен
        rateLimitMock.checkRateLimit.mockResolvedValue({
            allowed: false,
            limit: 20,
            count: 21,
            remaining: 0,
            resetAt: new Date('2026-12-05T10:01:00.000Z'),
            retryAfterSeconds: 18,
        })

        // Когда: приходит запрос
        const response = await POST(postRequest(VALID_BODY))

        // Тогда: 429 + Retry-After, провайдер не вызывается
        expect(response.status).toBe(429)
        expect(response.headers.get('retry-after')).toBe('18')
        expect(await response.json()).toMatchObject({
            error: { code: 'rate_limit', retryAfterSeconds: 18 },
        })
        expect(provider.chat).not.toHaveBeenCalled()
        expect(prismaMock.aIMessage.create).not.toHaveBeenCalled()
    })

    it('должен отвечать 429 с временем сброса при исчерпанном дневном лимите UTC', async () => {
        // Дано: дневной лимит израсходован, «сейчас» — 5 декабря 2026, 12:00 UTC
        // Часы зафиксированы: ожидаемое время сброса не должно зависеть от даты запуска.
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date('2026-12-05T12:00:00.000Z'))
        prismaMock.aIMessage.aggregate.mockResolvedValue({
            _sum: { tokensUsed: 100_000 },
        })

        try {
            // Когда: приходит новое сообщение
            const response = await POST(postRequest(VALID_BODY))

            // Тогда: 429 с resetAt, провайдер не вызывается
            expect(response.status).toBe(429)
            expect(await response.json()).toMatchObject({
                error: {
                    code: 'daily_limit',
                    resetAt: '2026-12-06T00:00:00.000Z',
                    limit: 100_000,
                },
            })
            expect(provider.chat).not.toHaveBeenCalled()
            expect(prismaMock.aIMessage.create).not.toHaveBeenCalled()
        } finally {
            vi.useRealTimers()
        }
    })
})

describe('POST /api/ai/chat: изображения (Issue #59)', () => {
    const IMAGE_BODY = { taskId: 't1', message: '', attachmentIds: ['a1'] }

    it('должен отклонять изображение у провайдера без vision', async () => {
        // Дано: выбран GigaChat
        providerMock.getAIProvider.mockReturnValue({
            ...provider,
            supportsVision: false,
        })

        // Когда: клиент прикладывает сохранённое изображение
        const response = await POST(postRequest(IMAGE_BODY))

        // Тогда: 400 с понятным кодом, задача и провайдер не вызываются
        expect(response.status).toBe(400)
        expect(await response.json()).toMatchObject({
            error: { code: 'vision_unsupported' },
        })
        expect(prismaMock.task.findFirst).not.toHaveBeenCalled()
        expect(provider.chat).not.toHaveBeenCalled()
    })

    it('должен отвечать 400, если вложение не принадлежит задаче', async () => {
        // Дано: в БД нет такого вложения у задачи
        prismaMock.taskAttachment.findMany.mockResolvedValue([])

        // Когда: клиент подставляет чужой attachmentId
        const response = await POST(postRequest(IMAGE_BODY))

        // Тогда: 400 attachment_not_found, сообщение не сохраняется
        expect(response.status).toBe(400)
        expect(await response.json()).toMatchObject({
            error: { code: 'attachment_not_found' },
        })
        expect(prismaMock.aIMessage.create).not.toHaveBeenCalled()
    })

    it('должен отправлять сохранённое изображение провайдеру и разрешать сообщение без текста', async () => {
        // Дано: у задачи есть сохранённое изображение
        prismaMock.taskAttachment.findMany.mockResolvedValue([
            {
                id: 'a1',
                mimeType: 'image/png',
                data: new Uint8Array([1, 2, 3]),
                position: 0,
            },
        ])

        // Когда: пользователь отправляет сообщение только с изображением
        const response = await POST(postRequest(IMAGE_BODY))

        // Тогда: стрим стартует, провайдер получает vision-сообщение
        expect(response.status).toBe(200)
        const request = provider.chat.mock.calls[0]?.[0] as {
            messages: Array<{ role: string; content: unknown }>
        }
        expect(request.messages.at(-1)).toEqual({
            role: 'user',
            content: [
                {
                    type: 'image',
                    mimeType: 'image/png',
                    dataBase64: 'AQID',
                },
            ],
        })
        expect(prismaMock.aIMessage.create).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                data: expect.objectContaining({
                    role: 'USER',
                    content: 'Изображение задания',
                }),
            })
        )
    })
})

describe('POST /api/ai/chat: стриминг', () => {
    it('должен отдавать SSE-события meta, delta и done и сохранять ответ', async () => {
        // Дано: валидный запрос и ответ провайдера
        // Когда: эндпоинт вызывается
        const response = await POST(postRequest(VALID_BODY))
        const text = await response.text()

        // Тогда: ответ — SSE-поток с несколькими delta и финальным done
        expect(response.status).toBe(200)
        expect(response.headers.get('content-type')).toContain('text/event-stream')
        expect(text).toContain('event: meta')
        expect(text.match(/event: delta/g)?.length ?? 0).toBeGreaterThan(1)
        expect(text).toContain('event: done')
        expect(text).toContain('"assistantMessageId":"m-assistant"')

        // Провайдер получил системный промпт, историю и текущее сообщение
        expect(provider.chat).toHaveBeenCalledTimes(1)
        const request = provider.chat.mock.calls[0]?.[0] as {
            messages: Array<{ role: string; content: string }>
        }
        expect(request.messages[0]?.role).toBe('system')
        expect(request.messages[0]?.content).toContain('Контрольная')
        expect(request.messages.at(-1)).toEqual({
            role: 'user',
            content: 'Что делать?',
        })

        // Сохранены сообщение пользователя и ответ ассистента
        expect(prismaMock.aIMessage.create).toHaveBeenCalledTimes(2)
        expect(prismaMock.aIMessage.create).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                data: expect.objectContaining({ role: 'USER' }),
            })
        )
        expect(prismaMock.aIMessage.create).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({
                data: expect.objectContaining({
                    role: 'ASSISTANT',
                    tokensUsed: 7,
                }),
            })
        )
    })

    it('должен отдавать понятную ошибку провайдера без секретов и сохранять сообщение', async () => {
        // Дано: провайдер вернул 401 с секретом в тексте
        provider.chat.mockRejectedValue(
            new AIProviderRequestError('RouterAI вернул 401: secret-key', {
                provider: 'gigachat',
                status: 401,
            })
        )

        // Когда: студент отправляет сообщение
        const response = await POST(postRequest(VALID_BODY))
        const text = await response.text()

        // Тогда: приходит событие error без секрета, сообщение пользователя сохранено
        expect(response.status).toBe(200)
        expect(text).toContain('event: error')
        expect(text).toContain('provider_error')
        expect(text).not.toContain('secret-key')
        expect(prismaMock.aIMessage.create).toHaveBeenCalledTimes(1)
        expect(prismaMock.aIMessage.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ role: 'USER' }),
            })
        )
    })
})

describe('GET /api/ai/chat: история', () => {
    it('должен отвечать 401 без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: запрашивается история
        const response = await GET(getRequest('taskId=t1'))

        // Тогда: 401 и никаких чтений БД
        expect(response.status).toBe(401)
        expect(prismaMock.task.findFirst).not.toHaveBeenCalled()
    })

    it('должен отвечать 404 на чужую задачу и чужой чат', async () => {
        // Дано: задача не принадлежит пользователю
        prismaMock.task.findFirst.mockResolvedValue(null)

        // Когда/Тогда: история не отдаётся
        const foreignTask = await GET(getRequest('taskId=t1'))
        expect(foreignTask.status).toBe(404)
        expect(prismaMock.aIMessage.findMany).not.toHaveBeenCalled()

        // Дано: задача своя, чат чужой
        prismaMock.task.findFirst.mockResolvedValue(TASK)
        prismaMock.aIChat.findFirst.mockResolvedValue(null)

        // Когда/Тогда: история чужого чата не отдаётся
        const foreignChat = await GET(getRequest('taskId=t1&chatId=foreign'))
        expect(foreignChat.status).toBe(404)
        expect(prismaMock.aIMessage.findMany).not.toHaveBeenCalled()
    })

    it('должен возвращать историю в хронологическом порядке', async () => {
        // Дано: в чате есть сообщения
        prismaMock.aIMessage.findMany.mockResolvedValue([
            {
                id: 'm1',
                role: 'USER',
                content: 'Вопрос',
                tokensUsed: 0,
                createdAt: new Date('2026-12-05T09:00:00.000Z'),
            },
        ])

        // Когда: запрашивается история по задаче
        const response = await GET(getRequest('taskId=t1'))
        const body = await response.json()

        // Тогда: отдаётся чат и сообщения
        expect(response.status).toBe(200)
        expect(body).toMatchObject({
            taskId: 't1',
            chatId: 'c1',
            messages: [{ role: 'user', content: 'Вопрос' }],
        })
        expect(prismaMock.aIMessage.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ orderBy: { createdAt: 'asc' } })
        )
    })

    it('должен возвращать пустую историю, если чата ещё нет', async () => {
        // Дано: чата по задаче нет
        prismaMock.aIChat.findFirst.mockResolvedValue(null)

        // Когда: запрашивается история
        const response = await GET(getRequest('taskId=t1'))

        // Тогда: пустая история без создания чата
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({
            taskId: 't1',
            chatId: null,
            messages: [],
        })
        expect(prismaMock.aIChat.create).not.toHaveBeenCalled()
    })
})

describe('POST /api/ai/chat: общий чат без задачи', () => {
    it('должен принимать запрос без taskId и не требовать описания задачи', async () => {
        // Дано: сообщение в общий чат — без taskId и без описания
        // Когда: студент отправляет вопрос
        const response = await POST(
            postRequest({ scope: 'general', message: 'Как готовиться к экзамену?' })
        )
        const text = await response.text()

        // Тогда: поток стартует, мета без задачи, задача в БД не ищется
        expect(response.status).toBe(200)
        expect(text).toContain('event: meta')
        expect(text).toContain('"taskId":null')
        expect(text).toContain('event: done')
        expect(prismaMock.task.findFirst).not.toHaveBeenCalled()
        expect(prismaMock.aIChat.findFirst).toHaveBeenCalledWith({
            where: { userId: USER.id, taskId: null },
            select: { id: true },
        })
    })

    it('должен использовать общий системный промпт вместо контекста задачи', async () => {
        // Дано/Когда: сообщение в общий чат
        await POST(postRequest({ scope: 'general', message: 'Объясни производную' }))

        // Тогда: провайдер получил промпт общего чата, а не задачи
        const request = provider.chat.mock.calls[0]?.[0] as {
            messages: Array<{ role: string; content: string }>
        }
        expect(request.messages[0]?.role).toBe('system')
        expect(request.messages[0]?.content).toContain('общем чате')
        expect(request.messages[0]?.content).not.toContain('Контекст текущей задачи')
    })

    it('должен отдавать источники RAG в событии done и сохранять их у ответа', async () => {
        // Дано: по вопросу найдены фрагменты документа программы
        const sources = [
            {
                documentId: 'doc-1',
                title: 'Учебный план',
                url: '/api/program-documents/doc-1',
            },
        ]
        ragMock.getProgramRagContext.mockResolvedValue({
            status: 'ready',
            programName: 'Информатика',
            programYear: 2026,
            chunks: [
                {
                    documentId: 'doc-1',
                    title: 'Учебный план',
                    url: '/api/program-documents/doc-1',
                    content: 'Экзамен проходит в июне.',
                    score: 0.9,
                },
            ],
            sources,
        })

        // Когда: студент задаёт вопрос в общем чате
        const response = await POST(
            postRequest({ scope: 'general', message: 'Когда экзамен?' })
        )
        const text = await response.text()

        // Тогда: событие done содержит ссылки на источники
        expect(response.status).toBe(200)
        expect(text).toContain('event: done')
        const doneFrame = text
            .split('\n\n')
            .find((frame) => frame.startsWith('event: done'))
        const doneData = JSON.parse(
            doneFrame?.split('data: ')[1] ?? '{}'
        ) as { sources?: unknown }
        expect(doneData.sources).toEqual(sources)

        // Тогда: источники сохранены у сообщения ассистента в БД
        expect(prismaMock.aIMessage.create).toHaveBeenLastCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ role: 'ASSISTANT', sources }),
            })
        )
    })

    it('должен требовать taskId для режима задачи и запрещать taskId для общего чата', async () => {
        // Дано: taskId отсутствует в режиме задачи и лишний в общем режиме
        // Когда: приходят оба некорректных запроса
        const withoutTask = await POST(postRequest({ scope: 'task', message: 'Привет' }))
        const generalWithTask = await POST(
            postRequest({ scope: 'general', taskId: 't1', message: 'Привет' })
        )

        // Тогда: оба отклонены валидацией, провайдер не вызывается
        expect(withoutTask.status).toBe(400)
        expect(generalWithTask.status).toBe(400)
        expect(provider.chat).not.toHaveBeenCalled()
    })

    it('должен применять общий дневной лимит к общему чату', async () => {
        // Дано: дневной лимит токенов исчерпан
        prismaMock.aIMessage.aggregate.mockResolvedValue({
            _sum: { tokensUsed: 100_000 },
        })

        // Когда: приходит сообщение в общий чат
        const response = await POST(postRequest({ scope: 'general', message: 'Привет' }))

        // Тогда: 429 с временем сброса, провайдер не вызывается
        expect(response.status).toBe(429)
        expect(await response.json()).toMatchObject({ error: { code: 'daily_limit' } })
        expect(provider.chat).not.toHaveBeenCalled()
    })
})

describe('GET /api/ai/chat: история общего чата', () => {
    it('должен отдавать историю общего чата без обращения к задаче', async () => {
        // Дано: у пользователя есть общий чат с сообщениями
        prismaMock.aIMessage.findMany.mockResolvedValue([
            {
                id: 'm1',
                role: 'USER',
                content: 'Вопрос по учёбе',
                tokensUsed: 0,
                createdAt: new Date('2026-12-05T09:00:00.000Z'),
            },
        ])

        // Когда: панель запрашивает историю общего чата
        const response = await GET(getRequest('scope=general'))

        // Тогда: история отдаётся, taskId = null, задача не ищется
        expect(response.status).toBe(200)
        expect(await response.json()).toMatchObject({
            taskId: null,
            chatId: 'c1',
            messages: [{ id: 'm1', content: 'Вопрос по учёбе' }],
        })
        expect(prismaMock.task.findFirst).not.toHaveBeenCalled()
        expect(prismaMock.aIChat.findFirst).toHaveBeenCalledWith({
            where: { userId: USER.id, taskId: null },
            select: { id: true },
        })
    })

    it('должен возвращать пустую историю общего чата, если его нет', async () => {
        // Дано: общего чата ещё нет
        prismaMock.aIChat.findFirst.mockResolvedValue(null)

        // Когда: запрашивается история
        const response = await GET(getRequest('scope=general'))

        // Тогда: пустая история без создания чата и чтения сообщений
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({ taskId: null, chatId: null, messages: [] })
        expect(prismaMock.aIChat.create).not.toHaveBeenCalled()
        expect(prismaMock.aIMessage.findMany).not.toHaveBeenCalled()
    })
})
