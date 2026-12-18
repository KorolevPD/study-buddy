import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

vi.mock('@/actions/task', () => ({
    createTaskAction: vi.fn(),
    updateTaskAction: vi.fn(),
    getTasksAction: vi.fn(),
    updateTaskPeriodAction: vi.fn(),
    deleteTaskAction: vi.fn(),
    getPointRecipientsAction: vi.fn(),
}))

import { DayDialog } from './day-dialog'

const TASKS: CalendarTask[] = [
    {
        id: 't1',
        title: 'Контрольная работа',
        description: 'Подготовиться к контрольной',
        startDate: '2026-12-04',
        endDate: '2026-12-06',
    },
    {
        id: 't2',
        title: 'Эссе',
        description: 'Написать эссе по истории',
        startDate: '2026-12-04',
        endDate: '2026-12-04',
    },
]

function renderDialog(
    props: Partial<{
        tasks: CalendarTask[]
        onClose: () => void
        onSaved: (task: CalendarTask) => void
        onTaskOpen: (task: CalendarTask) => void
    }> = {}
) {
    const onClose = props.onClose ?? vi.fn()
    const onSaved = props.onSaved ?? vi.fn()
    const onTaskOpen = props.onTaskOpen ?? vi.fn()

    render(
        <DayDialog
            dateIso="2026-12-04"
            tasks={props.tasks ?? TASKS}
            todayIso="2026-12-04"
            onClose={onClose}
            onSaved={onSaved}
            onTaskOpen={onTaskOpen}
        />
    )

    return { onClose, onSaved, onTaskOpen }
}

describe('Окно выбранного дня', () => {
    it('должен показывать день, список задач и кнопку создания', () => {
        // Дано/Когда: студент открыл окно дня из календаря
        renderDialog()

        // Тогда: видны заголовок дня и обе задачи
        expect(screen.getByRole('heading', { name: '4 декабря 2026' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Контрольная работа' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Эссе' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Добавить задачу' })).toBeInTheDocument()
    })

    it('должен открывать единое окно задачи по клику на задачу в списке дня', () => {
        // Дано: окно дня открыто
        const { onTaskOpen } = renderDialog()

        // Когда: пользователь кликает по задаче «Эссе»
        fireEvent.click(screen.getByRole('button', { name: 'Эссе' }))

        // Тогда: наружу передаётся именно эта задача для модального окна
        expect(onTaskOpen).toHaveBeenCalledWith(TASKS[1])
    })

    it('должен открывать встроенную форму создания без второго модального окна', () => {
        // Дано: открыто окно дня
        renderDialog()

        // Когда: пользователь нажимает «Добавить задачу»
        fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }))

        // Тогда: форма показана внутри того же окна, второго окна нет
        expect(screen.getByRole('heading', { name: 'Новая задача' })).toBeInTheDocument()
        expect(document.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(1)
        expect(screen.getByLabelText('Дата начала')).toHaveValue('2026-12-04')
        expect(screen.getByRole('button', { name: 'Назад к списку дня' })).toBeInTheDocument()
    })

    it('должен возвращать к списку дня из формы создания', () => {
        // Дано: открыта встроенная форма создания
        renderDialog()
        fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }))

        // Когда: пользователь нажимает «Назад к списку дня»
        fireEvent.click(screen.getByRole('button', { name: 'Назад к списку дня' }))

        // Тогда: снова виден список задач дня
        expect(screen.getByRole('button', { name: 'Контрольная работа' })).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: 'Новая задача' })).not.toBeInTheDocument()
    })

    it('должен прокручивать длинный список задач, не обрезая кнопки', () => {
        // Дано: на один день 12 задач
        const manyTasks = Array.from({ length: 12 }, (_, index) => ({
            id: `task-${index}`,
            title: `Задача ${index + 1}`,
            description: null,
            startDate: '2026-12-04',
            endDate: '2026-12-04',
        }))

        // Когда: окно дня отрисовано
        renderDialog({ tasks: manyTasks })

        // Тогда: список прокручивается и содержит все задачи, кнопка создания вне списка
        const list = document.querySelector('[data-slot="day-task-list"]')
        expect(list).not.toBeNull()
        expect(list?.className).toContain('overflow-y-auto')
        expect(list?.className).toContain('max-h-[55vh]')
        expect(list?.querySelectorAll('li')).toHaveLength(12)
        expect(screen.getByRole('button', { name: 'Добавить задачу' })).toBeInTheDocument()
    })
})
