import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

const {
    routerMock,
    deleteTaskActionMock,
    updateTaskActionMock,
    closeTaskActionMock,
    getPointRecipientsActionMock,
    isDesktopMock,
} = vi.hoisted(() => ({
    routerMock: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
    deleteTaskActionMock: vi.fn(),
    updateTaskActionMock: vi.fn(),
    closeTaskActionMock: vi.fn(),
    getPointRecipientsActionMock: vi.fn(),
    isDesktopMock: vi.fn(() => true),
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))
vi.mock('@/lib/use-media-query', () => ({ useIsDesktop: () => isDesktopMock() }))

vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

vi.mock('@remixicon/react', () => ({
    RiAlertLine: () => <svg aria-hidden />,
    RiArrowDownLine: () => <svg aria-hidden />,
    RiArrowLeftLine: () => <svg aria-hidden />,
    RiCloseLine: () => <svg aria-hidden />,
    RiDeleteBin6Line: () => <svg aria-hidden />,
    RiEditLine: () => <svg aria-hidden />,
    RiExternalLinkLine: () => <svg aria-hidden />,
    RiSendPlane2Line: () => <svg aria-hidden />,
    RiSparkling2Line: () => <svg aria-hidden />,
}))

vi.mock('@/actions/task', () => ({
    deleteTaskAction: deleteTaskActionMock,
    updateTaskAction: updateTaskActionMock,
    closeTaskAction: closeTaskActionMock,
    getPointRecipientsAction: getPointRecipientsActionMock,
    createTaskAction: vi.fn(),
    updateTaskPeriodAction: vi.fn(),
    getTasksAction: vi.fn(),
}))

import { TaskModal } from './task-modal'

const TASK: CalendarTask = {
    id: 't1',
    title: 'Контрольная работа',
    description: 'Подготовиться к контрольной',
    startDate: '2026-12-04',
    endDate: '2026-12-06',
}

function emptyHistory() {
    return new Response(JSON.stringify({ taskId: TASK.id, chatId: null, messages: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    })
}

function renderModal(task: CalendarTask = TASK) {
    const onClose = vi.fn()
    const onSaved = vi.fn()
    const onDeleted = vi.fn()
    render(
        <TaskModal
            task={task}
            todayIso="2026-12-05"
            onClose={onClose}
            onSaved={onSaved}
            onDeleted={onDeleted}
        />
    )
    return { onClose, onSaved, onDeleted }
}

beforeEach(() => {
    vi.clearAllMocks()
    isDesktopMock.mockReturnValue(true)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
})

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('Единое модальное окно задачи', () => {
    it('должен открывать окно шириной 70–80% вьюпорта с информацией и открытым чатом', async () => {
        // Дано/Когда: студент открыл задачу из календаря на десктопе
        renderModal()

        // Тогда: окно широкое, слева информация, справа сразу открыт чат
        const dialog = document.querySelector('[data-task-modal]')
        expect(dialog).not.toBeNull()
        expect(dialog?.className).toContain('sm:w-[75vw]')

        expect(screen.getByText('Контрольная работа')).toBeInTheDocument()
        expect(screen.getByText('Подготовиться к контрольной')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'ИИ-помощник' })).toBeInTheDocument()
        expect(fetch).toHaveBeenCalledWith(
            `/api/ai/chat?taskId=${TASK.id}`,
            expect.objectContaining({ method: 'GET' })
        )
        await screen.findByText('Пока нет сообщений')
    })

    it('должен открывать редактирование в левой колонке без второго модального окна', async () => {
        // Дано: модальное окно задачи открыто
        renderModal()
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь нажимает «Редактировать»
        fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }))

        // Тогда: форма встроена в окно, второго модального окна нет
        expect(
            screen.getByRole('heading', { name: 'Редактировать задачу' })
        ).toBeInTheDocument()
        expect(document.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(1)
        expect(screen.getByLabelText('Название')).toHaveValue('Контрольная работа')
    })

    it('должен после сохранения показывать обновлённые данные и сохранять чат доступным', async () => {
        // Дано: открыто встроенное редактирование
        updateTaskActionMock.mockResolvedValue({
            ok: true,
            task: { ...TASK, title: 'Контрольная работа (новое)' },
        })
        const { onSaved } = renderModal()
        await screen.findByText('Пока нет сообщений')
        fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }))

        // Когда: пользователь меняет название и сохраняет
        fireEvent.change(screen.getByLabelText('Название'), {
            target: { value: 'Контрольная работа (новое)' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

        // Тогда: данные обновились, чат остался, наружу передана новая задача
        expect(
            await screen.findByRole('heading', { name: 'Контрольная работа (новое)' })
        ).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'ИИ-помощник' })).toBeInTheDocument()
        expect(onSaved).toHaveBeenCalledWith({
            ...TASK,
            title: 'Контрольная работа (новое)',
        })
    })

    it('должен удалять задачу после подтверждения и закрывать окно', async () => {
        // Дано: модальное окно задачи открыто, удаление на сервере успешно
        deleteTaskActionMock.mockResolvedValue({ ok: true, message: 'Задача удалена' })
        const { onDeleted, onClose } = renderModal()
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь нажимает «Удалить» и подтверждает
        fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))
        const confirm = document.querySelector('[data-slot="alert-dialog-content"]')
        expect(confirm).not.toBeNull()
        fireEvent.click(within(confirm as HTMLElement).getByRole('button', { name: 'Удалить' }))

        // Тогда: задача удалена, окно закрывается
        await waitFor(() => expect(deleteTaskActionMock).toHaveBeenCalledWith({ id: TASK.id }))
        await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(TASK.id))
        await waitFor(() => expect(onClose).toHaveBeenCalled())
    })

    it('должен закрываться по крестику', async () => {
        // Дано: модальное окно задачи открыто
        const { onClose } = renderModal()
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь нажимает крестик окна
        fireEvent.click(screen.getByRole('button', { name: 'Закрыть окно задачи' }))

        // Тогда: окно просит родителя закрыться
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('должен закрывать окно и вести на полную страницу задачи по «Открыть страницу»', async () => {
        // Дано: модальное окно задачи открыто
        const { onClose } = renderModal()
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь нажимает «Открыть страницу»
        fireEvent.click(screen.getByRole('button', { name: 'Открыть страницу' }))

        // Тогда: окно закрывается и происходит переход на /tasks/{id}
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(routerMock.push).toHaveBeenCalledWith(`/tasks/${TASK.id}`)
    })

    it('должен показывать ровно одну кнопку закрытия и не дублировать её в панели ИИ', async () => {
        // Дано: открыто модальное окно задачи
        renderModal()
        await screen.findByText('Пока нет сообщений')

        // Тогда: в углу окна одна кнопка закрытия, у панели ИИ кнопки закрытия нет
        expect(screen.getByRole('button', { name: 'Закрыть окно задачи' })).toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: 'Закрыть панель ИИ-помощника' })
        ).not.toBeInTheDocument()
        expect(screen.getAllByRole('button', { name: /Закрыть/ })).toHaveLength(1)
    })

    it('должен встраивать панель ИИ вплотную к краям окна — без отступов, скругления и рамки', async () => {
        // Дано/Когда: открыто модальное окно задачи
        renderModal()
        await screen.findByText('Пока нет сообщений')

        // Тогда: у панели нет скругления и рамки, а обёртка не добавляет внутренние отступы
        const panel = document.getElementById('task-ai-panel')
        expect(panel).not.toBeNull()
        expect(panel?.className).not.toContain('rounded-2xl')
        expect(panel?.className).not.toContain('ring-1')
        const wrapper = panel?.parentElement
        expect(wrapper?.className).not.toContain('p-4')
        expect(wrapper?.className).not.toContain('md:p-5')
    })

    it('должен окружать окно задачи лаймовым свечением и тонкой обводкой', async () => {
        // Дано/Когда: открыто модальное окно задачи
        renderModal()
        await screen.findByText('Пока нет сообщений')

        // Тогда: позади окна — мягкое лаймовое свечение, у поверхности — тонкая лаймовая обводка
        expect(screen.getByTestId('window-glow')).toBeInTheDocument()
        const surface = screen.getByTestId('task-modal-surface')
        expect(surface).toHaveClass('border-primary/30')
        expect(surface).toHaveClass('ring-primary/10')
    })

    it('должен ставить иконку «Открыть страницу» слева от кнопки закрытия в правом верхнем углу', async () => {
        // Дано/Когда: открыто модальное окно задачи
        renderModal()
        await screen.findByText('Пока нет сообщений')

        // Тогда: обе кнопки-иконки в одном углу, «Открыть страницу» — левее закрытия
        const openPage = screen.getByRole('button', { name: 'Открыть страницу' })
        const close = screen.getByRole('button', { name: 'Закрыть окно задачи' })
        expect(openPage).toHaveClass('size-8')
        expect(close).toHaveClass('size-8')
        expect(
            openPage.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy()
    })

    it('должен на мобильном показывать действия сверху в заданном порядке, а название — снизу', async () => {
        // Дано: модальное окно открыто на мобильном
        isDesktopMock.mockReturnValue(false)
        renderModal()
        await screen.findByText('Пока нет сообщений')

        // Тогда: четыре действия стоят в заданном порядке, а заголовок ниже них
        const edit = screen.getByRole('button', { name: 'Редактировать' })
        const openPage = screen.getByRole('button', { name: 'Открыть страницу' })
        const remove = screen.getByRole('button', { name: 'Удалить' })
        const close = screen.getByRole('button', { name: 'Закрыть окно задачи' })
        const title = screen.getByRole('heading', { name: 'Контрольная работа' })

        expect(screen.getByTestId('task-modal-mobile-actions')).toContainElement(edit)
        expect(edit.compareDocumentPosition(openPage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(openPage.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(remove.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(close.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.getAllByRole('button', { name: 'Редактировать' })).toHaveLength(1)
        expect(screen.getAllByRole('button', { name: 'Удалить' })).toHaveLength(1)
        expect(document.querySelector('[data-task-modal]')?.className).toContain('h-[85svh]')
    })

    it('должен показывать всплывающую подсказку с названием действия у кнопки-иконки', async () => {
        // Дано: открыто модальное окно задачи
        renderModal()
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь наводит указатель на иконку «Открыть страницу»
        fireEvent.pointerEnter(screen.getByRole('button', { name: 'Открыть страницу' }))

        // Тогда: появляется подсказка с названием действия
        expect(await screen.findByText('Открыть страницу')).toBeInTheDocument()
    })

    it('должен оформлять «Редактировать» и «Удалить» иконками без видимого текста', async () => {
        // Дано/Когда: открыто модальное окно задачи
        renderModal()
        await screen.findByText('Пока нет сообщений')

        // Тогда: кнопки действий — иконки с доступным именем и без текстовой подписи
        const edit = screen.getByRole('button', { name: 'Редактировать' })
        const remove = screen.getByRole('button', { name: 'Удалить' })
        expect(edit.textContent).toBe('')
        expect(remove.textContent).toBe('')
        expect(edit).toHaveAttribute('aria-label', 'Редактировать')
        expect(remove).toHaveAttribute('aria-label', 'Удалить')
        expect(edit).toHaveClass('size-8')
        expect(remove).toHaveClass('size-8')
    })

    it('должен показывать преподавателю кнопку «Закрыть задачу» только для доступного закрытия', async () => {
        // Дано: задание с поинтами, доступное для закрытия преподавателю
        renderModal({ ...TASK, groupId: 'g1', points: 100, status: 'OPEN', canClose: true })
        await screen.findByText('Пока нет сообщений')

        // Тогда: в окне есть кнопка закрытия задачи
        expect(screen.getByRole('button', { name: 'Закрыть задачу' })).toBeInTheDocument()
    })

    it('не должен показывать кнопку «Закрыть задачу», если закрытие недоступно', async () => {
        // Дано/Когда: обычная задача без права закрытия
        renderModal()
        await screen.findByText('Пока нет сообщений')

        // Тогда: кнопки закрытия задачи нет
        expect(
            screen.queryByRole('button', { name: 'Закрыть задачу' })
        ).not.toBeInTheDocument()
    })

    it('должен закрывать задачу из модального окна с выбором получателей', async () => {
        // Дано: преподаватель открыл доступное для закрытия задание
        getPointRecipientsActionMock.mockResolvedValue({
            ok: true,
            recipients: [{ id: 's1', name: 'Иван', role: 'STUDENT' }],
        })
        closeTaskActionMock.mockResolvedValue({
            ok: true,
            message: 'Задание закрыто. Поинты начислены: 1',
        })
        const { onSaved } = renderModal({
            ...TASK,
            groupId: 'g1',
            points: 100,
            status: 'OPEN',
            canClose: true,
        })
        await screen.findByText('Пока нет сообщений')

        // Когда: преподаватель нажимает «Закрыть задачу» и подтверждает
        fireEvent.click(screen.getByRole('button', { name: 'Закрыть задачу' }))
        await waitFor(() =>
            expect(getPointRecipientsActionMock).toHaveBeenCalledWith(TASK.id)
        )
        expect(await screen.findByText('Иван')).toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: 'Подтвердить закрытие' }))

        // Тогда: задача закрыта, окно показывает статус и кнопка исчезает
        await waitFor(() =>
            expect(closeTaskActionMock).toHaveBeenCalledWith({
                id: TASK.id,
                recipientIds: ['s1'],
            })
        )
        await waitFor(() =>
            expect(onSaved).toHaveBeenCalledWith(
                expect.objectContaining({ status: 'CLOSED', canClose: false })
            )
        )
        expect(screen.getByTestId('task-status')).toHaveTextContent('Закрыта')
        expect(
            screen.queryByRole('button', { name: 'Закрыть задачу' })
        ).not.toBeInTheDocument()
    })
})
