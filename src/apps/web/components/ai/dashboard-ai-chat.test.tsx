import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { DashboardAIChat } from './dashboard-ai-chat'

vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

vi.mock('@remixicon/react', () => ({
    RiAlertLine: () => <svg aria-hidden />,
    RiArrowDownLine: () => <svg aria-hidden />,
    RiCloseLine: () => <svg aria-hidden />,
    RiSendPlane2Line: () => <svg aria-hidden />,
    RiSparkling2Line: () => <svg aria-hidden />,
}))

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

function renderChat() {
    vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(jsonResponse({ taskId: null, chatId: null, messages: [] }))
    )
    return render(<DashboardAIChat />)
}

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

describe('Общий ИИ-чат на дашборде', () => {
    it('должен открывать шторку «ИИ-помощник» с полем ввода по кнопке', async () => {
        // Дано: дашборд на мобильной ширине
        renderChat()

        // Когда: пользователь нажимает кнопку «ИИ-помощник»
        fireEvent.click(screen.getByRole('button', { name: 'ИИ-помощник' }))

        // Тогда: открывается шторка с заголовком и полем ввода
        const dialog = await screen.findByRole('dialog')
        expect(
            within(dialog).getByRole('heading', { name: 'ИИ-помощник' })
        ).toBeInTheDocument()
        expect(
            within(dialog).getByLabelText('Сообщение ИИ-помощнику')
        ).toBeInTheDocument()
    })

    it('должен возвращать фокус на кнопку после закрытия шторки', async () => {
        // Дано: шторка открыта кнопкой «ИИ-помощник»
        renderChat()
        const trigger = screen.getByRole('button', { name: 'ИИ-помощник' })
        fireEvent.click(trigger)
        await screen.findByRole('dialog')

        // Когда: пользователь закрывает шторку клавишей Escape
        fireEvent.keyDown(document.body, { key: 'Escape', code: 'Escape' })

        // Тогда: фокус возвращается на кнопку открытия
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(trigger).toHaveFocus()
    })

    it('должен окружать панель чата на дашборде лаймовым свечением и тонкой обводкой', () => {
        // Дано/Когда: дашборд отрисован на десктопе
        renderChat()

        // Тогда: позади панели — мягкое лаймовое свечение, а у панели — тонкая лаймовая обводка
        expect(screen.getByTestId('window-glow')).toBeInTheDocument()
        const panel = document.querySelector('[data-slot="general-ai-panel"]') as HTMLElement
        expect(panel).not.toBeNull()
        expect(panel).toHaveClass('border-primary/30')
        expect(panel).toHaveClass('ring-primary/10')
    })

    it('должен отдавать чат и на десктопе, и в шторке из одного серверного запроса', async () => {
        // Дано: дашборд отрисован
        const fetchMock = vi
            .fn()
            .mockResolvedValue(jsonResponse({ taskId: null, chatId: null, messages: [] }))
        vi.stubGlobal('fetch', fetchMock)

        // Когда: чат открыт
        render(<DashboardAIChat />)

        // Тогда: история общего чата запрашивается без taskId
        await waitFor(() => expect(fetchMock).toHaveBeenCalled())
        const [url] = fetchMock.mock.calls[0] as [string, RequestInit]
        expect(url).toBe('/api/ai/chat?scope=general')
    })
})
