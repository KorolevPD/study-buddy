import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { GeneralAIChatPanel } from './general-chat-panel'

vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

vi.mock('@remixicon/react', () => ({
    RiAlertLine: () => <svg aria-hidden />,
    RiArrowDownLine: () => <svg aria-hidden />,
    RiSendPlane2Line: () => <svg aria-hidden />,
    RiSparkling2Line: () => <svg aria-hidden />,
}))

const HISTORY = {
    scope: 'general',
    taskId: null,
    chatId: 'g1',
    messages: [
        {
            id: 'm1',
            role: 'assistant' as const,
            content: 'Здравствуйте! Чем помочь?',
            tokensUsed: 1,
            createdAt: '2026-12-05T09:00:00.000Z',
        },
        {
            id: 'm2',
            role: 'user' as const,
            content: 'Объясни производную',
            tokensUsed: 0,
            createdAt: '2026-12-05T09:01:00.000Z',
        },
    ],
}

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

function sseResponse(frames: string): Response {
    const encoder = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
        start(controller) {
            controller.enqueue(encoder.encode(frames))
            controller.close()
        },
    })
    return new Response(body, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
    })
}

const SSE_ANSWER = [
    'event: meta\ndata: {"chatId":"g1","taskId":null,"userMessageId":"u-server","dailyTokenLimit":100000,"dailyTokensUsed":0,"limitResetAt":"2026-12-06T00:00:00.000Z"}\n\n',
    'event: delta\ndata: {"delta":"Начните "}\n\n',
    'event: delta\ndata: {"delta":"с определения."}\n\n',
    'event: done\ndata: {"chatId":"g1","assistantMessageId":"a-server","tokensUsed":5,"dailyTokensUsed":5,"dailyTokenLimit":100000}\n\n',
].join('')

function renderPanel() {
    return render(<GeneralAIChatPanel />)
}

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

describe('Панель общего ИИ-чата', () => {
    it('должен загружать общую историю без taskId и показывать сообщения по порядку', async () => {
        // Дано: у пользователя есть история общего чата
        const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(HISTORY))
        vi.stubGlobal('fetch', fetchMock)

        // Когда: панель отрисована
        renderPanel()

        // Тогда: история запрошена в общем режиме, сообщения идут по порядку
        expect(await screen.findByText('Здравствуйте! Чем помочь?')).toBeInTheDocument()
        const log = screen.getByRole('log', { name: 'История сообщений с ИИ' })
        const rendered = Array.from(log.querySelectorAll('[data-slot="message"]'))
        expect(rendered).toHaveLength(2)
        expect(rendered[0]?.textContent).toContain('Здравствуйте! Чем помочь?')
        expect(rendered[1]?.textContent).toContain('Объясни производную')

        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
        expect(url).toBe('/api/ai/chat?scope=general')
        expect(init.method).toBe('GET')
    })

    it('должен отправлять вопрос без taskId и стримить ответ', async () => {
        // Дано: истории нет, провайдер отвечает потоком
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ taskId: null, chatId: null, messages: [] }))
            .mockResolvedValueOnce(sseResponse(SSE_ANSWER))
        vi.stubGlobal('fetch', fetchMock)

        // Когда: пользователь задаёт вопрос по учёбе
        renderPanel()
        await screen.findByText('Пока нет сообщений')

        fireEvent.change(screen.getByLabelText('Сообщение ИИ-помощнику'), {
            target: { value: 'Как брать производную?' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Отправить сообщение' }))

        // Тогда: сообщение появляется сразу, ответ приходит потоком
        expect(await screen.findByText('Как брать производную?')).toBeInTheDocument()
        expect(await screen.findByText('Начните с определения.')).toBeInTheDocument()

        const [, init] = fetchMock.mock.calls[1] as [string, RequestInit]
        expect(init.method).toBe('POST')
        expect(JSON.parse(String(init.body))).toEqual({
            scope: 'general',
            message: 'Как брать производную?',
        })
    })

    it('должен отправлять сообщение по Enter и оставлять Shift+Enter переносом строки', async () => {
        // Дано: панель с пустой историей
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ taskId: null, chatId: null, messages: [] }))
            .mockResolvedValueOnce(sseResponse(SSE_ANSWER))
        vi.stubGlobal('fetch', fetchMock)

        renderPanel()
        await screen.findByText('Пока нет сообщений')

        const input = screen.getByLabelText('Сообщение ИИ-помощнику')
        fireEvent.change(input, { target: { value: 'План' } })

        // Когда: Shift+Enter — перенос строки, запрос не уходит
        fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
        expect(fetchMock).toHaveBeenCalledTimes(1)

        // Тогда: обычный Enter отправляет сообщение
        fireEvent.keyDown(input, { key: 'Enter' })
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
        expect(await screen.findByText('Начните с определения.')).toBeInTheDocument()
    })

    it('должен показывать заголовок панели, доступное имя кнопки и живую ленту', async () => {
        // Дано/Когда: панель с историей отрисована
        vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse(HISTORY)))
        renderPanel()

        // Тогда: у панели есть заголовок, у ленты — aria-live, у кнопки — имя
        expect(screen.getByRole('heading', { name: 'ИИ-помощник' })).toBeInTheDocument()
        const log = await screen.findByRole('log', { name: 'История сообщений с ИИ' })
        expect(log).toHaveAttribute('aria-live', 'polite')

        fireEvent.change(screen.getByLabelText('Сообщение ИИ-помощнику'), {
            target: { value: 'Вопрос' },
        })
        expect(screen.getByRole('button', { name: 'Отправить сообщение' })).toBeEnabled()
    })

    it('должен обходиться без строки задачи, подсказки про описание и ссылок на задачи', async () => {
        // Дано/Когда: панель общего чата отрисована
        vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse(HISTORY)))
        renderPanel()
        await screen.findByText('Здравствуйте! Чем помочь?')

        // Тогда: привязки к задаче и календарю в панели нет
        expect(screen.queryByText(/^Задача: /)).not.toBeInTheDocument()
        expect(screen.queryByText(/Добавьте описание задачи/)).not.toBeInTheDocument()
        expect(screen.queryByRole('link')).not.toBeInTheDocument()
    })

    it('должен показывать ссылки на источники из истории общего чата', async () => {
        // Дано: в истории есть ответ с источником — документом программы
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValueOnce(
                jsonResponse({
                    taskId: null,
                    chatId: 'g1',
                    messages: [
                        {
                            id: 'a1',
                            role: 'assistant',
                            content: 'Экзамен проходит в июне.',
                            tokensUsed: 5,
                            sources: [
                                {
                                    documentId: 'doc-1',
                                    title: 'Учебный план',
                                    url: '/api/program-documents/doc-1',
                                },
                            ],
                            createdAt: '2026-12-05T09:00:00.000Z',
                        },
                    ],
                })
            )
        )

        // Когда: панель отрисована
        renderPanel()

        // Тогда: ссылка ведёт на PDF документа и открывается в новой вкладке
        const link = await screen.findByRole('link', { name: 'Учебный план' })
        expect(link).toHaveAttribute('href', '/api/program-documents/doc-1')
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    })

    it('должен показывать источники, пришедшие в событии done потока', async () => {
        // Дано: поток завершается событием done с источником
        const frames = [
            'event: meta\ndata: {"chatId":"g1","taskId":null,"userMessageId":"u-server","dailyTokenLimit":100000,"dailyTokensUsed":0,"limitResetAt":"2026-12-06T00:00:00.000Z"}\n\n',
            'event: delta\ndata: {"delta":"Экзамен в июне."}\n\n',
            'event: done\ndata: {"chatId":"g1","assistantMessageId":"a-server","tokensUsed":5,"dailyTokensUsed":5,"dailyTokenLimit":100000,"sources":[{"documentId":"doc-1","title":"Учебный план","url":"/api/program-documents/doc-1"}]}\n\n',
        ].join('')
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ taskId: null, chatId: null, messages: [] }))
            .mockResolvedValueOnce(sseResponse(frames))
        vi.stubGlobal('fetch', fetchMock)

        // Когда: пользователь задаёт вопрос
        renderPanel()
        await screen.findByText('Пока нет сообщений')
        fireEvent.change(screen.getByLabelText('Сообщение ИИ-помощнику'), {
            target: { value: 'Когда экзамен?' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Отправить сообщение' }))

        // Тогда: после завершения потока видна ссылка на использованный документ
        expect(await screen.findByText('Экзамен в июне.')).toBeInTheDocument()
        const link = await screen.findByRole('link', { name: 'Учебный план' })
        expect(link).toHaveAttribute('href', '/api/program-documents/doc-1')
    })

    it('должен санитизировать HTML и скрипты в ответе ИИ', async () => {
        // Дано: в ответе модели есть markdown и опасный HTML
        const payload = '# План\n\n<script>window.__xss = true</script><img src="x" onerror="window.__xss = true">'
        vi.stubGlobal(
            'fetch',
            vi
                .fn()
                .mockResolvedValueOnce(
                    jsonResponse({
                        taskId: null,
                        chatId: 'g1',
                        messages: [
                            {
                                id: 'm1',
                                role: 'assistant',
                                content: payload,
                                tokensUsed: 1,
                                createdAt: '2026-12-05T09:00:00.000Z',
                            },
                        ],
                    })
                )
        )

        // Когда: панель отрисована
        const { container } = renderPanel()

        // Тогда: заголовок markdown отрисован, а скриптов и обработчиков в DOM нет
        expect(await screen.findByRole('heading', { name: 'План' })).toBeInTheDocument()
        expect(container.querySelector('script')).toBeNull()
        expect(container.querySelector('[onerror]')).toBeNull()
    })

    it('должен показывать понятную ошибку лимита при 429', async () => {
        // Дано: дневной лимит исчерпан на сервере
        const resetMessage =
            'Дневной лимит токенов исчерпан (100000/100000). Лимит сбросится 2026-12-06T00:00:00.000Z (UTC).'
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ taskId: null, chatId: null, messages: [] }))
            .mockResolvedValueOnce(
                jsonResponse({ error: { code: 'daily_limit', message: resetMessage } }, 429)
            )
        vi.stubGlobal('fetch', fetchMock)

        // Когда: пользователь отправляет сообщение
        renderPanel()
        await screen.findByText('Пока нет сообщений')

        fireEvent.change(screen.getByLabelText('Сообщение ИИ-помощнику'), {
            target: { value: 'Ещё вопрос' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Отправить сообщение' }))

        // Тогда: виден текст ошибки со временем сброса
        expect(await screen.findByText(resetMessage)).toBeInTheDocument()
    })
})
