import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

const { routerMock } = vi.hoisted(() => ({
    routerMock: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))

vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

vi.mock('@remixicon/react', () => ({
    RiAlertLine: () => <svg aria-hidden />,
    RiArrowDownLine: () => <svg aria-hidden />,
    RiCloseLine: () => <svg aria-hidden />,
    RiDeleteBin6Line: () => <svg aria-hidden />,
    RiEditLine: () => <svg aria-hidden />,
    RiExternalLinkLine: () => <svg aria-hidden />,
    RiSendPlane2Line: () => <svg aria-hidden />,
    RiSparkling2Line: () => <svg aria-hidden />,
}))

import { TaskDetailsDialog } from './task-details-dialog'

const TASK: CalendarTask = {
    id: 't1',
    title: 'Контрольная работа',
    description: 'Подготовиться к контрольной',
    startDate: '2026-12-04',
    endDate: '2026-12-06',
}

function jsonResponse(body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    })
}

function emptyHistory() {
    return jsonResponse({ taskId: TASK.id, chatId: null, messages: [] })
}

function renderDialog() {
    const onClose = vi.fn()
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    render(
        <TaskDetailsDialog
            task={TASK}
            onClose={onClose}
            onEdit={onEdit}
            onDelete={onDelete}
        />
    )
    return { onClose, onEdit, onDelete }
}

/** Открывает панель чата кнопкой «Помощь ИИ». */
function openAiPanel() {
    fireEvent.click(screen.getByRole('button', { name: 'Помощь ИИ' }))
}

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    routerMock.push.mockReset()
    routerMock.replace.mockReset()
    routerMock.refresh.mockReset()
})

describe('Карточка задачи и панель «Помощь ИИ»', () => {
    it('должен показывать содержимое задачи вертикально и скрывать панель чата по умолчанию', () => {
        // Дано/Когда: студент открыл карточку задачи из календаря
        renderDialog()

        // Тогда: видны заголовок, описание и период, а панели чата нет
        expect(screen.getByText('Контрольная работа')).toBeInTheDocument()
        expect(screen.getByText('Подготовиться к контрольной')).toBeInTheDocument()
        expect(screen.getByText('4 декабря 2026 — 6 декабря 2026')).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: 'ИИ-помощник' })).not.toBeInTheDocument()
        expect(screen.queryByRole('log')).not.toBeInTheDocument()
    })

    it('должен показывать три кнопки действий внизу, где «Помощь ИИ» — акцентная на всю ширину', () => {
        // Дано/Когда: карточка задачи открыта
        renderDialog()

        // Тогда: видны три кнопки, «Помощь ИИ» занимает всю ширину и акцентная
        expect(screen.getByRole('button', { name: 'Удалить' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Редактировать' })).toBeInTheDocument()
        const aiButton = screen.getByRole('button', { name: 'Помощь ИИ' })
        expect(aiButton).toHaveClass('w-full')
        expect(aiButton).toHaveClass('bg-primary')
    })

    it('должен открывать реальную панель чата справа по кнопке «Помощь ИИ» и оставлять карточку видимой', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
        renderDialog()

        openAiPanel()

        // Тогда: панель появилась, запросилась история, карточка осталась видимой
        expect(screen.getByRole('heading', { name: 'ИИ-помощник' })).toBeInTheDocument()
        expect(screen.getByText('Контрольная работа')).toBeInTheDocument()
        expect(await screen.findByText('Пока нет сообщений')).toBeInTheDocument()
        expect(fetch).toHaveBeenCalledWith(
            `/api/ai/chat?taskId=${TASK.id}`,
            expect.objectContaining({ method: 'GET' })
        )
    })

    it('должен показывать маскот, описание, поле ввода и кнопку отправки в панели', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
        renderDialog()
        openAiPanel()

        const mascot = screen.getByRole('img', { name: 'Маскот Study-Buddy' })
        expect(mascot).toHaveAttribute('src', '/study-buddy-mascot.jpg')
        expect(screen.getByText(/Я помогу разобраться в задании/)).toBeInTheDocument()
        expect(screen.getByLabelText('Сообщение ИИ-помощнику')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Отправить сообщение' })).toBeInTheDocument()
        await screen.findByText('Пока нет сообщений')
    })

    it('должен закрывать панель по крестику, оставляя карточку открытой и возвращая фокус', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
        renderDialog()
        const aiButton = screen.getByRole('button', { name: 'Помощь ИИ' })
        openAiPanel()
        await screen.findByText('Пока нет сообщений')

        fireEvent.click(screen.getByRole('button', { name: 'Закрыть панель ИИ-помощника' }))

        expect(screen.queryByRole('heading', { name: 'ИИ-помощник' })).not.toBeInTheDocument()
        expect(screen.getByText('Контрольная работа')).toBeInTheDocument()
        await waitFor(() => expect(aiButton).toHaveFocus())
    })

    it('должен перечитывать историю при повторном открытии панели', async () => {
        const fetchMock = vi.fn().mockResolvedValue(emptyHistory())
        vi.stubGlobal('fetch', fetchMock)
        renderDialog()

        openAiPanel()
        await screen.findByText('Пока нет сообщений')
        fireEvent.click(screen.getByRole('button', { name: 'Закрыть панель ИИ-помощника' }))

        openAiPanel()

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    })

    it('должен закрывать панель чата и вызывать прежние действия «Редактировать» и «Удалить»', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
        const { onEdit, onDelete } = renderDialog()
        openAiPanel()
        await screen.findByText('Пока нет сообщений')

        fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }))
        expect(onEdit).toHaveBeenCalledWith(TASK)
        expect(screen.queryByRole('heading', { name: 'ИИ-помощник' })).not.toBeInTheDocument()

        openAiPanel()
        await screen.findByText('Пока нет сообщений')
        fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))
        expect(onDelete).toHaveBeenCalledWith(TASK)
        expect(screen.queryByRole('heading', { name: 'ИИ-помощник' })).not.toBeInTheDocument()
    })

    it('должен связывать кнопку «Помощь ИИ» с панелью через aria-expanded и aria-controls', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
        renderDialog()
        const aiButton = screen.getByRole('button', { name: 'Помощь ИИ' })

        expect(aiButton).toHaveAttribute('aria-controls', 'task-ai-panel')
        expect(aiButton).toHaveAttribute('aria-expanded', 'false')

        openAiPanel()

        expect(aiButton).toHaveAttribute('aria-expanded', 'true')
        const panel = document.getElementById('task-ai-panel')
        expect(panel).not.toBeNull()
        expect(within(panel as HTMLElement).getByLabelText('Сообщение ИИ-помощнику')).toBeInTheDocument()
        expect(
            within(panel as HTMLElement).getByRole('button', { name: 'Закрыть панель ИИ-помощника' })
        ).toBeInTheDocument()
        await screen.findByText('Пока нет сообщений')
    })

    it('должен открывать панель на весь экран на мобильном (fixed inset-0)', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
        renderDialog()
        openAiPanel()

        const panel = document.getElementById('task-ai-panel')
        expect(panel).not.toBeNull()
        expect(panel?.className).toContain('fixed')
        expect(panel?.className).toContain('inset-0')
        expect(panel?.className).toContain('sm:static')
        expect(panel?.className).toContain('sm:min-w-[640px]')
        await screen.findByText('Пока нет сообщений')
    })

    it('должен делать карточку задачи заметно шире (sm:max-w-6xl)', () => {
        // Дано/Когда: карточка задачи открыта на десктопе
        renderDialog()

        // Тогда: диалог ограничен 72rem (~1152 px) и не выходит за вьюпорт
        const dialog = document.querySelector('[data-slot="dialog-content"]')
        expect(dialog).not.toBeNull()
        expect(dialog?.className).toContain('sm:max-w-6xl')
        expect(dialog?.className).toContain('w-[calc(100vw-2rem)]')
    })

    it('должен распределять ширину 1/4 (инфо) : 3/4 (чат), когда чат открыт', async () => {
        // Дано/Когда: в модальной карточке открыта панель ИИ
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
        renderDialog()
        openAiPanel()
        await screen.findByText('Пока нет сообщений')

        // Тогда: информация о задаче — узкая колонка (~1/4), чат — не уже 640 px
        const info = document.querySelector('[data-slot="task-details-info"]')
        const panel = document.getElementById('task-ai-panel')
        expect(info?.className).toContain('sm:w-1/4')
        expect(panel?.className).toContain('sm:min-w-[640px]')
        expect(panel?.className).toContain('sm:flex-1')
    })

    it('должен закрывать карточку и открывать страницу задачи по кнопке «Открыть страницу»', () => {
        // Дано: карточка задачи открыта
        const { onClose } = renderDialog()

        // Когда: пользователь нажимает «Открыть страницу»
        fireEvent.click(screen.getByRole('button', { name: 'Открыть страницу' }))

        // Тогда: карточка закрывается и происходит переход на /tasks/{id}
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(routerMock.push).toHaveBeenCalledWith(`/tasks/${TASK.id}`)
    })
})
