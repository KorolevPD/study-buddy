import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

const { routerMock } = vi.hoisted(() => ({
    routerMock: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))

vi.mock('@remixicon/react', () => ({
    RiAlertLine: () => <svg aria-hidden />,
    RiArrowDownLine: () => <svg aria-hidden />,
    RiCloseLine: () => <svg aria-hidden />,
    RiDeleteBin6Line: () => <svg aria-hidden />,
    RiEditLine: () => <svg aria-hidden />,
    RiExternalLinkLine: () => <svg aria-hidden />,
    RiSendPlane2Line: () => <svg aria-hidden />,
}))

import { TaskDetailsDialog } from './task-details-dialog'

const TASK: CalendarTask = {
    id: 't1',
    title: 'Контрольная работа',
    description: 'Подготовиться к контрольной',
    startDate: '2026-12-04',
    endDate: '2026-12-06',
}

function renderDialog(task: CalendarTask = TASK) {
    const onClose = vi.fn()
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    render(
        <TaskDetailsDialog
            task={task}
            onClose={onClose}
            onEdit={onEdit}
            onDelete={onDelete}
        />
    )
    return { onClose, onEdit, onDelete }
}

afterEach(() => {
    vi.restoreAllMocks()
    routerMock.push.mockReset()
    routerMock.replace.mockReset()
    routerMock.refresh.mockReset()
})

describe('Мобильная карточка задачи', () => {
    it('должен показывать содержимое задачи без кнопки «Помощь ИИ»', () => {
        // Дано/Когда: студент открыл карточку задачи из календаря
        renderDialog()

        // Тогда: видны заголовок, описание и период, а кнопки ИИ и панели чата нет
        expect(screen.getByText('Контрольная работа')).toBeInTheDocument()
        expect(screen.getByText('Подготовиться к контрольной')).toBeInTheDocument()
        expect(screen.getByText('4 декабря 2026 — 6 декабря 2026')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Помощь ИИ' })).not.toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: 'ИИ-помощник' })).not.toBeInTheDocument()
        expect(screen.queryByRole('log')).not.toBeInTheDocument()
    })

    it('должен показывать действия и кнопку «Открыть страницу с заданием»', () => {
        // Дано/Когда: карточка задачи открыта
        renderDialog()

        // Тогда: видны редактирование, удаление и одна кнопка открытия страницы
        expect(screen.getByRole('button', { name: 'Удалить' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Редактировать' })).toBeInTheDocument()
        const openButton = screen.getByRole('button', {
            name: 'Открыть страницу с заданием',
        })
        expect(openButton).toHaveClass('w-full')
        expect(screen.queryByRole('button', { name: 'Открыть страницу' })).not.toBeInTheDocument()
    })

    it('должен скрывать редактирование и удаление для задачи без прав', () => {
        // Дано/Когда: студент открыл групповое задание только для чтения
        renderDialog({ ...TASK, canEdit: false })

        // Тогда: остаётся только открытие страницы задания
        expect(screen.queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Редактировать' })).not.toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: 'Открыть страницу с заданием' })
        ).toBeInTheDocument()
    })

    it('должен вызывать редактирование и удаление задачи', () => {
        // Дано: карточка задачи открыта
        const { onEdit, onDelete } = renderDialog()

        // Когда: пользователь нажимает «Редактировать» и «Удалить»
        fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }))
        fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))

        // Тогда: вызываются соответствующие действия
        expect(onEdit).toHaveBeenCalledWith(TASK)
        expect(onDelete).toHaveBeenCalledWith(TASK)
    })

    it('должен закрывать карточку и открывать страницу задания', () => {
        // Дано: карточка задачи открыта
        const { onClose } = renderDialog()

        // Когда: пользователь нажимает «Открыть страницу с заданием»
        fireEvent.click(screen.getByRole('button', { name: 'Открыть страницу с заданием' }))

        // Тогда: карточка закрывается и происходит переход на /tasks/{id}
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(routerMock.push).toHaveBeenCalledWith(`/tasks/${TASK.id}`)
    })
})
