import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'
import { TaskDetailsDialog } from './task-details-dialog'

const TASK: CalendarTask = {
    id: 't1',
    title: 'Контрольная работа',
    description: 'Подготовиться к контрольной',
    startDate: '2026-12-04',
    endDate: '2026-12-06',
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

describe('Карточка задачи и чат с ИИ', () => {
    it('должен показывать блок «Чат с ИИ» с демонстрационной историей', () => {
        // Дано/Когда: студент открыл карточку задачи
        renderDialog()

        // Тогда: виден заголовок блока и реплики пользователя и ИИ
        expect(screen.getByRole('heading', { name: 'Чат с ИИ' })).toBeInTheDocument()
        expect(screen.getByText('С чего начать подготовку по этой задаче?')).toBeInTheDocument()
        expect(
            screen.getByText(/Разбей работу на небольшие шаги/)
        ).toBeInTheDocument()
    })

    it('должен иметь доступное поле ввода с подписью', () => {
        // Дано/Когда: карточка с чатом отображается
        renderDialog()

        // Тогда: у поля есть доступная подпись
        expect(screen.getByLabelText('Сообщение ИИ-помощнику')).toBeInTheDocument()
    })

    it('должен держать кнопку отправки неактивной и не отправлять запросы', () => {
        // Дано/Когда: карточка с чатом отображается
        renderDialog()

        // Тогда: кнопка отправки неактивна, поле ввода недоступно
        expect(screen.getByRole('button', { name: 'Отправить' })).toBeDisabled()
        expect(screen.getByLabelText('Сообщение ИИ-помощнику')).toBeDisabled()
    })

    it('должен сохранять действия «Редактировать» и «Удалить»', () => {
        // Дано: открыта карточка задачи
        const { onEdit, onDelete } = renderDialog()

        // Когда: пользователь нажимает «Редактировать» и «Удалить»
        fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }))
        fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))

        // Тогда: вызываются прежние обработчики с задачей
        expect(onEdit).toHaveBeenCalledWith(TASK)
        expect(onDelete).toHaveBeenCalledWith(TASK)
    })
})
