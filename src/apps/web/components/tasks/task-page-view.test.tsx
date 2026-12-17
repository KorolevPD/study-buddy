import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

const { routerMock, deleteTaskActionMock, closeTaskActionMock } = vi.hoisted(() => ({
    routerMock: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
    deleteTaskActionMock: vi.fn(),
    closeTaskActionMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))

vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

vi.mock('@remixicon/react', () => ({
    RiAlertLine: () => <svg aria-hidden />,
    RiArrowLeftLine: () => <svg aria-hidden />,
    RiCloseLine: () => <svg aria-hidden />,
    RiDeleteBin6Line: () => <svg aria-hidden />,
    RiEditLine: () => <svg aria-hidden />,
    RiExternalLinkLine: () => <svg aria-hidden />,
    RiImageAddLine: () => <svg aria-hidden />,
    RiInformationLine: () => <svg aria-hidden />,
    RiSendPlane2Line: () => <svg aria-hidden />,
    RiSparkling2Line: () => <svg aria-hidden />,
}))

vi.mock('@/actions/task', () => ({
    deleteTaskAction: deleteTaskActionMock,
    closeTaskAction: closeTaskActionMock,
    createTaskAction: vi.fn(),
    updateTaskAction: vi.fn(),
    updateTaskPeriodAction: vi.fn(),
    getTasksAction: vi.fn(),
}))

import { TaskPageView } from './task-page-view'

const TASK: CalendarTask = {
    id: 't1',
    title: 'Контрольная работа',
    description: 'Подготовиться к контрольной',
    startDate: '2026-12-04',
    endDate: '2026-12-06',
}

function emptyHistory(): Response {
    return new Response(JSON.stringify({ taskId: TASK.id, chatId: null, messages: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    })
}

function renderPage() {
    return render(<TaskPageView task={TASK} todayIso="2026-12-05" />)
}

beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
})

describe('Полноценная страница задания', () => {
    it('должен сразу показывать чат и информацию о задаче (десктоп 1/4 : 3/4)', async () => {
        // Дано/Когда: открыта страница задания на десктопе
        renderPage()

        // Тогда: инфо слева, чат открыт сразу без клика, запрошена история задачи
        expect(screen.getByText('Контрольная работа')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'ИИ-помощник' })).toBeInTheDocument()
        expect(fetch).toHaveBeenCalledWith(
            `/api/ai/chat?taskId=${TASK.id}`,
            expect.objectContaining({ method: 'GET' })
        )
        await screen.findByText('Пока нет сообщений')
    })

    it('должен использовать раскладку 1fr : 3fr и встроенную (не модальную) панель чата', async () => {
        // Дано/Когда: открыта страница задания
        renderPage()

        // Тогда: контейнер задаёт доли 1 : 3, панель чата занимает свою колонку
        const root = screen.getByText('Контрольная работа').closest('div')?.parentElement
            ?.parentElement
        expect(root?.className).toContain('lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]')

        const panel = document.getElementById('task-ai-panel')
        expect(panel).not.toBeNull()
        expect(panel?.className).toContain('h-full')
        expect(panel?.className).not.toContain('fixed')
        await screen.findByText('Пока нет сообщений')
    })

    it('должен открывать и закрывать информацию о задаче по кнопке на мобильном', async () => {
        // Дано: страница задания открыта
        renderPage()

        // Когда: пользователь нажимает «Информация о задаче»
        fireEvent.click(screen.getByRole('button', { name: 'Информация о задаче' }))

        // Тогда: открывается окно с информацией, и к чату можно вернуться
        const dialog = document.querySelector('[data-slot="dialog-content"]')
        expect(dialog).not.toBeNull()
        expect(within(dialog as HTMLElement).getByText('Информация о задаче')).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Вернуться к чату' }))
        await waitFor(() =>
            expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull()
        )
    })

    it('должен открывать существующую форму редактирования задачи', async () => {
        // Дано: страница задания открыта
        renderPage()
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь нажимает «Редактировать»
        fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }))

        // Тогда: открывается прежняя форма редактирования
        expect(await screen.findByRole('heading', { name: 'Редактировать задачу' })).toBeInTheDocument()
    })

    it('должен удалять задачу после подтверждения и вести в календарь', async () => {
        // Дано: страница задания открыта, удаление на сервере успешно
        deleteTaskActionMock.mockResolvedValue({ ok: true, message: 'Задача удалена' })
        renderPage()
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь нажимает «Удалить» и подтверждает
        fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))
        const confirm = document.querySelector('[data-slot="alert-dialog-content"]')
        expect(confirm).not.toBeNull()
        fireEvent.click(within(confirm as HTMLElement).getByRole('button', { name: 'Удалить' }))

        // Тогда: задача удалена и происходит переход в календарь
        await waitFor(() => expect(deleteTaskActionMock).toHaveBeenCalledWith({ id: TASK.id }))
        await waitFor(() => expect(routerMock.push).toHaveBeenCalledWith('/calendar'))
    })

    it('должен показывать в блоке информации только иконки «Редактировать» и «Удалить»', async () => {
        // Дано/Когда: открыта страница задания
        renderPage()
        await screen.findByText('Пока нет сообщений')

        // Тогда: действия — иконки без текста, а кнопок «Открыть страницу» и «Закрыть» нет
        const edit = screen.getByRole('button', { name: 'Редактировать' })
        const remove = screen.getByRole('button', { name: 'Удалить' })
        expect(edit.textContent).toBe('')
        expect(remove.textContent).toBe('')
        expect(edit).toHaveClass('size-8')
        expect(remove).toHaveClass('size-8')
        expect(
            screen.queryByRole('button', { name: 'Открыть страницу' })
        ).not.toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: 'Закрыть окно задачи' })
        ).not.toBeInTheDocument()
    })

    it('должен окружать страницу задачи с чатом лаймовым свечением и тонкой обводкой', async () => {
        // Дано/Когда: открыта страница задания
        renderPage()
        await screen.findByText('Пока нет сообщений')

        // Тогда: позади панели чата — свечение, у панели — тонкая лаймовая обводка
        expect(screen.getByTestId('window-glow')).toBeInTheDocument()
        const panel = document.getElementById('task-ai-panel') as HTMLElement
        expect(panel).toHaveClass('border-primary/30')
        expect(panel).toHaveClass('ring-primary/10')
    })

    it('должен скрывать «Редактировать» и «Удалить» у чужого группового задания', async () => {
        // Дано: студент открыл групповое задание преподавателя (canEdit = false)
        render(
            <TaskPageView
                task={{
                    ...TASK,
                    groupId: 'g1',
                    canEdit: false,
                    attachments: [
                        { id: 'a1', mimeType: 'image/png', sizeBytes: 10, position: 0 },
                    ],
                }}
                todayIso="2026-12-05"
            />
        )
        await screen.findByText('Пока нет сообщений')

        // Тогда: кнопок изменения нет, а группа и вложение видны
        expect(
            screen.queryByRole('button', { name: 'Редактировать' })
        ).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument()
        expect(screen.getAllByText('Для всей группы').length).toBeGreaterThan(0)
        expect(
            screen.getByRole('link', { name: 'Открыть изображение 1' })
        ).toBeInTheDocument()
    })

    it('должен сохранять кнопку закрытия панели ИИ на странице задания', async () => {
        // Дано/Когда: открыта страница задания
        renderPage()
        await screen.findByText('Пока нет сообщений')

        // Тогда: крестик панели ИИ остаётся и возвращает в календарь
        fireEvent.click(
            screen.getByRole('button', { name: 'Закрыть панель ИИ-помощника' })
        )
        expect(routerMock.push).toHaveBeenCalledWith('/calendar')
    })
})


describe('Закрытие задания и поинты на странице задачи (Issue #81)', () => {
    it('должен показывать кнопку закрытия TEACHER/ADMIN для открытого задания с поинтами', async () => {
        // Дано: преподаватель открыл групповое задание с поинтами
        closeTaskActionMock.mockResolvedValue({ ok: true, message: 'Задание закрыто' })
        render(
            <TaskPageView
                task={{
                    ...TASK,
                    groupId: 'g1',
                    points: 150,
                    status: 'OPEN',
                    canClose: true,
                }}
                todayIso="2026-12-05"
            />
        )
        await screen.findByText('Пока нет сообщений')

        // Тогда: видны поинты и статус, кнопка закрытия доступна
        expect(screen.getByTestId('task-points')).toHaveTextContent('150 поинтов')
        expect(screen.getByTestId('task-status')).toHaveTextContent('Открыта')
        const closeButton = screen.getByRole('button', { name: 'Закрыть задание' })

        // Когда: он нажимает закрытие
        fireEvent.click(closeButton)

        // Тогда: действие вызвано, статус обновился на «Закрыта», кнопка исчезла
        await waitFor(() => expect(closeTaskActionMock).toHaveBeenCalledWith({ id: 't1' }))
        await waitFor(() =>
            expect(screen.getByTestId('task-status')).toHaveTextContent('Закрыта')
        )
        expect(
            screen.queryByRole('button', { name: 'Закрыть задание' })
        ).not.toBeInTheDocument()
        expect(routerMock.refresh).toHaveBeenCalled()
    })

    it('не должен показывать кнопку закрытия студенту или для задания без поинтов', async () => {
        // Дано: студент смотрит задание с поинтами и статусом закрытия
        render(
            <TaskPageView
                task={{
                    ...TASK,
                    groupId: 'g1',
                    points: 150,
                    status: 'CLOSED',
                    canClose: false,
                    canEdit: false,
                }}
                todayIso="2026-12-05"
            />
        )
        await screen.findByText('Пока нет сообщений')

        // Тогда: поинты и статус видны, кнопки закрытия и редактирования нет
        expect(screen.getByTestId('task-points')).toHaveTextContent('150 поинтов')
        expect(screen.getByTestId('task-status')).toHaveTextContent('Закрыта')
        expect(
            screen.queryByRole('button', { name: 'Закрыть задание' })
        ).not.toBeInTheDocument()
    })

    it('должен показывать ошибку, если закрыть задание не удалось', async () => {
        // Дано: сервер отклонил закрытие
        closeTaskActionMock.mockResolvedValue({
            ok: false,
            formError: 'Задание уже закрыто или недоступно для закрытия',
        })
        render(
            <TaskPageView
                task={{
                    ...TASK,
                    groupId: 'g1',
                    points: 150,
                    status: 'OPEN',
                    canClose: true,
                }}
                todayIso="2026-12-05"
            />
        )
        await screen.findByText('Пока нет сообщений')

        // Когда: преподаватель нажимает закрытие
        fireEvent.click(screen.getByRole('button', { name: 'Закрыть задание' }))

        // Тогда: показана понятная ошибка, кнопка остаётся
        expect(
            await screen.findByText('Задание уже закрыто или недоступно для закрытия')
        ).toBeInTheDocument()
    })
})
