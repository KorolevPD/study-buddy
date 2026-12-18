import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { AIChatPanel } from './chat-panel'
import { EMPTY_DESCRIPTION_REPLY } from './chat-types'

vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

vi.mock('@remixicon/react', () => ({
    RiAlertLine: () => <svg aria-hidden />,
    RiArrowDownLine: () => <svg aria-hidden />,
    RiCloseLine: () => <svg aria-hidden />,
    RiImageAddLine: () => <svg aria-hidden />,
    RiSendPlane2Line: () => <svg aria-hidden />,
    RiSparkling2Line: () => <svg aria-hidden />,
}))

const TASK_ID = 't1'
const HISTORY = {
    taskId: TASK_ID,
    chatId: 'c1',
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
            content: 'Объясни первый шаг',
            tokensUsed: 0,
            createdAt: '2026-12-05T09:01:00.000Z',
        },
        {
            id: 'm3',
            role: 'assistant' as const,
            content: 'Начните с постановки цели.',
            tokensUsed: 2,
            createdAt: '2026-12-05T09:02:00.000Z',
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

function renderPanel(description: string | null = 'Подготовиться к контрольной работе') {
    const onClose = vi.fn()
    render(
        <AIChatPanel
            taskId={TASK_ID}
            taskTitle="Контрольная работа"
            description={description}
            onClose={onClose}
        />
    )
    return { onClose }
}

function typeAndSend(text: string) {
    fireEvent.change(screen.getByLabelText('Сообщение ИИ-помощнику'), {
        target: { value: text },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Отправить сообщение' }))
}

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

describe('Панель «Помощь ИИ»', () => {
    it('должен загружать историю задачи и показывать сообщения в хронологическом порядке', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse(HISTORY))
        vi.stubGlobal('fetch', fetchMock)

        renderPanel()

        expect(await screen.findByText('Здравствуйте! Чем помочь?')).toBeInTheDocument()
        const log = screen.getByRole('log', { name: 'История сообщений с ИИ' })
        const rendered = Array.from(log.querySelectorAll('[data-slot="message"]'))
        expect(rendered).toHaveLength(3)
        expect(rendered[0]?.textContent).toContain('Здравствуйте! Чем помочь?')
        expect(rendered[1]?.textContent).toContain('Объясни первый шаг')
        expect(rendered[2]?.textContent).toContain('Начните с постановки цели.')

        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
        expect(url).toBe(`/api/ai/chat?taskId=${TASK_ID}`)
        expect(init.method).toBe('GET')
    })

    it('должен отправлять сообщение, стримить ответ и очищать поле ввода', async () => {
        const frames = [
            'event: meta\ndata: {"chatId":"c1","taskId":"t1","userMessageId":"u-server","dailyTokenLimit":100000,"dailyTokensUsed":0,"limitResetAt":"2026-12-06T00:00:00.000Z"}\n\n',
            'event: delta\ndata: {"delta":"Начните "}\n\n',
            'event: delta\ndata: {"delta":"с плана."}\n\n',
            'event: done\ndata: {"chatId":"c1","assistantMessageId":"a-server","tokensUsed":5,"dailyTokensUsed":5,"dailyTokenLimit":100000}\n\n',
        ].join('')
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ taskId: TASK_ID, chatId: null, messages: [] }))
            .mockResolvedValueOnce(sseResponse(frames))
        vi.stubGlobal('fetch', fetchMock)

        renderPanel()
        await screen.findByText('Пока нет сообщений')

        typeAndSend('Что делать?')

        expect(await screen.findByText('Что делать?')).toBeInTheDocument()
        expect(await screen.findByText('Начните с плана.')).toBeInTheDocument()

        const [, init] = fetchMock.mock.calls[1] as [string, RequestInit]
        expect(init.method).toBe('POST')
        expect(JSON.parse(String(init.body))).toEqual({
            taskId: TASK_ID,
            message: 'Что делать?',
        })

        expect(screen.getByLabelText('Сообщение ИИ-помощнику')).toHaveValue('')
        expect(screen.getByRole('button', { name: 'Отправить сообщение' })).toBeDisabled()
        expect(screen.getByLabelText('Сообщение ИИ-помощнику')).toHaveFocus()
    })

    it('должен показывать фиксированный ответ и не вызывать провайдера, если описания нет', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ taskId: TASK_ID, chatId: null, messages: [] }))
        vi.stubGlobal('fetch', fetchMock)

        renderPanel('   ')
        await screen.findByText('Пока нет сообщений')

        typeAndSend('Что делать?')

        expect(await screen.findByText(EMPTY_DESCRIPTION_REPLY)).toBeInTheDocument()
        const postCalls = fetchMock.mock.calls.filter(
            ([, init]) => (init as RequestInit | undefined)?.method === 'POST'
        )
        expect(postCalls).toHaveLength(0)
    })

    it('должен отправлять сообщение только с изображением задания (Issue #59)', async () => {
        // Дано: у задачи сохранено изображение, описание пустое
        const frames = [
            'event: meta\ndata: {"chatId":"c1","taskId":"t1","userMessageId":"u-server","dailyTokenLimit":100000,"dailyTokensUsed":0,"limitResetAt":"2026-12-06T00:00:00.000Z"}\n\n',
            'event: done\ndata: {"chatId":"c1","assistantMessageId":"a-server","tokensUsed":5,"dailyTokensUsed":5,"dailyTokenLimit":100000}\n\n',
        ].join('')
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ taskId: TASK_ID, chatId: null, messages: [] }))
            .mockResolvedValueOnce(sseResponse(frames))
        vi.stubGlobal('fetch', fetchMock)

        render(
            <AIChatPanel
                taskId={TASK_ID}
                taskTitle="Контрольная работа"
                description={null}
                attachments={[
                    { id: 'a1', mimeType: 'image/png', sizeBytes: 10, position: 0 },
                ]}
                onClose={vi.fn()}
            />
        )
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь выбирает изображение и отправляет без текста
        fireEvent.click(screen.getByRole('button', { name: 'Прикрепить изображение 1' }))
        const sendButton = screen.getByRole('button', { name: 'Отправить сообщение' })
        expect(sendButton).toBeEnabled()
        fireEvent.click(sendButton)

        // Тогда: сообщение с attachmentIds уходит на сервер и отображается в чате
        await screen.findByText('Изображение задания')
        const [, init] = fetchMock.mock.calls[1] as [string, RequestInit]
        expect(JSON.parse(String(init.body))).toEqual({
            taskId: TASK_ID,
            message: '',
            attachmentIds: ['a1'],
        })
        expect(screen.getByRole('button', { name: 'Прикрепить изображение 1' })).toHaveAttribute(
            'aria-pressed',
            'false'
        )
    })

    it('должен показывать ошибку API и не оставлять пустой ответ ассистента', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ taskId: TASK_ID, chatId: null, messages: [] }))
            .mockResolvedValueOnce(
                jsonResponse(
                    {
                        error: {
                            code: 'daily_limit',
                            message: 'Дневной лимит токенов исчерпан.',
                        },
                    },
                    429
                )
            )
        vi.stubGlobal('fetch', fetchMock)

        renderPanel()
        await screen.findByText('Пока нет сообщений')

        typeAndSend('Что делать?')

        const alert = await screen.findByRole('alert')
        expect(within(alert).getByText('Дневной лимит токенов исчерпан.')).toBeInTheDocument()
        expect(screen.getByText('Что делать?')).toBeInTheDocument()
    })

    it('должен показывать ошибку загрузки истории', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                jsonResponse({ error: { code: 'internal_error', message: 'Ошибка сервера' } }, 500)
            )
        vi.stubGlobal('fetch', fetchMock)

        renderPanel()

        const alert = await screen.findByRole('alert')
        expect(within(alert).getByText('Ошибка сервера')).toBeInTheDocument()
    })

    it('должен быть доступным: лента role="log", aria-live, подписи поля и кнопок', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValueOnce(jsonResponse({ taskId: TASK_ID, chatId: null, messages: [] }))
        )

        renderPanel()
        await screen.findByText('Пока нет сообщений')
        fireEvent.change(screen.getByLabelText('Сообщение ИИ-помощнику'), {
            target: { value: 'Привет' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Отправить сообщение' }))

        const panel = screen.getByRole('complementary', { name: 'Панель ИИ-помощника' })
        expect(within(panel).getByLabelText('Сообщение ИИ-помощнику')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Закрыть панель ИИ-помощника' })).toBeInTheDocument()
        await waitFor(() => {
            expect(screen.getByRole('log', { name: 'История сообщений с ИИ' })).toHaveAttribute(
                'aria-live',
                'polite'
            )
        })
    })
})

describe('Поле ввода ИИ-чата не помечается как невалидное из-за пустого описания (Issue #86)', () => {
    function getFieldWrapper(): HTMLElement {
        return document.querySelector('[data-slot="field"]') as HTMLElement
    }

    function getFieldControl(): HTMLTextAreaElement {
        return document.querySelector('[data-slot="input-group-control"]') as HTMLTextAreaElement
    }

    function stubEmptyHistory() {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValueOnce(jsonResponse({ taskId: TASK_ID, chatId: null, messages: [] }))
        )
    }

    it('должен оставлять поле ввода валидным, если у задачи нет описания', async () => {
        // Дано: задача без описания открыта на странице задания
        stubEmptyHistory()
        renderPanel(null)
        await screen.findByText('Пока нет сообщений')

        // Тогда: поле не переходит в состояние ошибки — нет красного оформления
        expect(getFieldControl()).not.toHaveAttribute('aria-invalid')
        expect(getFieldWrapper()).not.toHaveAttribute('data-invalid')
    })

    it('должен сохранять валидное состояние поля, если описание состоит из пробелов', async () => {
        stubEmptyHistory()
        renderPanel('   ')
        await screen.findByText('Пока нет сообщений')

        expect(getFieldControl()).not.toHaveAttribute('aria-invalid')
        expect(getFieldWrapper()).not.toHaveAttribute('data-invalid')
    })

    it('должен показывать подсказку про пустое описание, не переводя поле в состояние ошибки', async () => {
        stubEmptyHistory()
        renderPanel(null)
        await screen.findByText('Пока нет сообщений')

        // Тогда: отсутствие описания отражается только в тексте-подсказке под полем
        expect(
            screen.getByText(/Добавьте описание задачи или приложите изображение/)
        ).toBeInTheDocument()
        expect(getFieldControl()).not.toHaveAttribute('aria-invalid')
    })

    it('должен оставлять поле валидным и показывать обычную подсказку, если описание есть', async () => {
        stubEmptyHistory()
        renderPanel('Подготовиться к контрольной работе')
        await screen.findByText('Пока нет сообщений')

        expect(screen.getByText(/Enter — отправить, Shift\+Enter — новая строка/)).toBeInTheDocument()
        expect(getFieldControl()).not.toHaveAttribute('aria-invalid')
        expect(getFieldWrapper()).not.toHaveAttribute('data-invalid')
    })

    it('должен разрешать ввод текста в поле без красного оформления при пустом описании', async () => {
        stubEmptyHistory()
        renderPanel(null)
        await screen.findByText('Пока нет сообщений')

        const textarea = screen.getByLabelText('Сообщение ИИ-помощнику')
        fireEvent.change(textarea, { target: { value: 'Привет' } })

        expect(textarea).toHaveValue('Привет')
        expect(textarea).not.toHaveAttribute('aria-invalid')
        expect(getFieldWrapper()).not.toHaveAttribute('data-invalid')
    })
})
