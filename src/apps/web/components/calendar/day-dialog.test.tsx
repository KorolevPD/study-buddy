import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

vi.mock('@/actions/task', () => ({
    createTaskAction: vi.fn(),
    updateTaskAction: vi.fn(),
    getTasksAction: vi.fn(),
    updateTaskPeriodAction: vi.fn(),
    deleteTaskAction: vi.fn(),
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
        initialTaskId: string
        onClose: () => void
        onSaved: (task: CalendarTask) => void
        onDelete: (task: CalendarTask) => void
        onOpenPage: (task: CalendarTask) => void
    }> = {}
) {
    const onClose = props.onClose ?? vi.fn()
    const onSaved = props.onSaved ?? vi.fn()
    const onDelete = props.onDelete ?? vi.fn()
    const onOpenPage = props.onOpenPage ?? vi.fn()

    render(
        <DayDialog
            dateIso="2026-12-04"
            tasks={props.tasks ?? TASKS}
            todayIso="2026-12-04"
            initialTaskId={props.initialTaskId}
            onClose={onClose}
            onSaved={onSaved}
            onDelete={onDelete}
            onOpenPage={onOpenPage}
        />
    )

    return { onClose, onSaved, onDelete, onOpenPage }
}

describe('Модальное окно дня', () => {
    it('должен показывать день, список задач и детали выбранной задачи', () => {
        // Дано/Когда: студент открыл окно дня из календаря
        renderDialog()

        // Тогда: видны заголовок дня, обе задачи и детали первой
        expect(screen.getByRole('heading', { name: '4 декабря 2026' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Контрольная работа' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Эссе' })).toBeInTheDocument()
        expect(
            screen.getByRole('heading', { name: 'Контрольная работа' })
        ).toBeInTheDocument()
        expect(screen.getByText('Подготовиться к контрольной')).toBeInTheDocument()
        expect(screen.getByText('4 декабря 2026 — 6 декабря 2026')).toBeInTheDocument()
    })

    it('должен показывать детали задачи, выбранной по карточке в календаре', () => {
        // Дано/Когда: окно дня открыто по клику на карточку «Эссе»
        renderDialog({ initialTaskId: 't2' })

        // Тогда: справа сразу видны детали именно этой задачи
        expect(screen.getByRole('heading', { name: 'Эссе' })).toBeInTheDocument()
        expect(screen.getByText('Написать эссе по истории')).toBeInTheDocument()
    })

    it('должен переключать детали при выборе другой задачи в списке', () => {
        // Дано: открыто окно дня с выбранной первой задачей
        renderDialog()

        // Когда: пользователь выбирает вторую задачу
        fireEvent.click(screen.getByRole('button', { name: 'Эссе' }))

        // Тогда: справа показаны детали второй задачи
        expect(screen.getByRole('heading', { name: 'Эссе' })).toBeInTheDocument()
        expect(screen.getByText('Написать эссе по истории')).toBeInTheDocument()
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

    it('должен открывать встроенную форму редактирования с данными задачи', () => {
        // Дано: выбрана задача
        renderDialog({ initialTaskId: 't1' })

        // Когда: пользователь нажимает «Редактировать»
        fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }))

        // Тогда: показана форма редактирования без второго модального окна
        expect(
            screen.getByRole('heading', { name: 'Редактировать задачу' })
        ).toBeInTheDocument()
        expect(document.querySelectorAll('[data-slot="dialog-content"]')).toHaveLength(1)
        expect(screen.getByLabelText('Название')).toHaveValue('Контрольная работа')
    })

    it('должен передавать задачу в удаление и переход на страницу', () => {
        // Дано: открыто окно дня с выбранной задачей
        const { onDelete, onOpenPage } = renderDialog({ initialTaskId: 't1' })

        // Когда: пользователь нажимает «Удалить», затем «Открыть страницу»
        fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))
        fireEvent.click(screen.getByRole('button', { name: 'Открыть страницу' }))

        // Тогда: оба действия получают выбранную задачу
        expect(onDelete).toHaveBeenCalledWith(TASKS[0])
        expect(onOpenPage).toHaveBeenCalledWith(TASKS[0])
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
