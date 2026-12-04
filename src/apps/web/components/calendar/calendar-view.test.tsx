import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const {
    getTasksAction,
    createTaskAction,
    updateTaskAction,
    updateTaskPeriodAction,
    deleteTaskAction,
} = vi.hoisted(() => ({
    getTasksAction: vi.fn(),
    createTaskAction: vi.fn(),
    updateTaskAction: vi.fn(),
    updateTaskPeriodAction: vi.fn(),
    deleteTaskAction: vi.fn(),
}))

vi.mock('@/actions/task', () => ({
    getTasksAction,
    createTaskAction,
    updateTaskAction,
    updateTaskPeriodAction,
    deleteTaskAction,
}))

import { CalendarView } from './calendar-view'

function renderView() {
    render(
        <CalendarView
            initialYear={2026}
            initialMonth={11}
            todayIso="2026-12-04"
            initialTasks={[]}
        />
    )
}

beforeEach(() => {
    vi.clearAllMocks()
    getTasksAction.mockResolvedValue({ ok: true, tasks: [] })
})

describe('Навигация по календарю', () => {
    it('должен переключать месяц и перезагружать задачи', async () => {
        // Дано: открыт декабрь 2026
        renderView()
        expect(screen.getByRole('heading', { name: 'Декабрь 2026' })).toBeInTheDocument()

        // Когда: пользователь нажимает «>»
        fireEvent.click(screen.getByRole('button', { name: 'Следующий месяц' }))

        // Тогда: заголовок сменился, задачи запрошены за сетку января
        expect(await screen.findByRole('heading', { name: 'Январь 2027' })).toBeInTheDocument()
        await waitFor(() =>
            expect(getTasksAction).toHaveBeenCalledWith({
                startDate: '2026-12-28',
                endDate: '2027-02-07',
            })
        )
    })

    it('должен возвращать к текущему месяцу по кнопке «Сегодня»', async () => {
        // Дано: пользователь ушёл на следующий месяц
        renderView()
        fireEvent.click(screen.getByRole('button', { name: 'Следующий месяц' }))
        await screen.findByRole('heading', { name: 'Январь 2027' })

        // Когда: он нажимает «Сегодня»
        fireEvent.click(screen.getByRole('button', { name: 'Сегодня' }))

        // Тогда: снова открыт текущий месяц
        expect(await screen.findByRole('heading', { name: 'Декабрь 2026' })).toBeInTheDocument()
    })

    it('должен показывать ошибку и повторять запрос по кнопке «Повторить»', async () => {
        // Дано: загрузка месяца завершилась ошибкой
        getTasksAction.mockResolvedValueOnce({ ok: false, formError: 'Не удалось загрузить задачи' })
        renderView()

        // Когда: пользователь переключает месяц
        fireEvent.click(screen.getByRole('button', { name: 'Следующий месяц' }))

        // Тогда: видно сообщение и кнопку повтора
        expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить задачи')

        // Когда: он нажимает «Повторить», а запрос теперь успешен
        fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))

        // Тогда: ошибка исчезает, данные получены
        await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
        expect(getTasksAction).toHaveBeenCalledTimes(2)
    })
})

describe('Диалог создания задачи', () => {
    it('должен открываться с предзаполненными датами выбранного дня', async () => {
        // Дано: открыт календарь
        renderView()

        // Когда: пользователь нажимает «+» в ячейке 4 декабря
        fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу 2026-12-04' }))

        // Тогда: открыт диалог, обе даты равны выбранному дню
        expect(await screen.findByRole('heading', { name: 'Новая задача' })).toBeInTheDocument()
        expect(screen.getByLabelText('Дата начала')).toHaveValue('2026-12-04')
        expect(screen.getByLabelText('Дата окончания')).toHaveValue('2026-12-04')
    })

    it('должен показывать ошибку валидации и не отправлять форму', async () => {
        // Дано: открыт диалог создания
        renderView()
        fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу 2026-12-04' }))
        await screen.findByRole('heading', { name: 'Новая задача' })

        // Когда: пользователь оставляет название пустым и сохраняет
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

        // Тогда: показана ошибка, Server Action не вызван
        expect(
            await screen.findByText('Название должно быть не короче 3 символов')
        ).toBeInTheDocument()
        expect(createTaskAction).not.toHaveBeenCalled()
    })

    it('должен добавлять созданную задачу на календарь без перезагрузки', async () => {
        // Дано: открыт диалог создания
        const created = {
            id: 't1',
            title: 'Новая задача',
            description: null,
            startDate: '2026-12-04',
            endDate: '2026-12-04',
        }
        createTaskAction.mockResolvedValue({ ok: true, task: created })
        renderView()
        fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу 2026-12-04' }))
        await screen.findByRole('heading', { name: 'Новая задача' })

        // Когда: пользователь вводит название и сохраняет
        fireEvent.change(screen.getByLabelText('Название'), {
            target: { value: 'Новая задача' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

        // Тогда: плашка сразу появилась в календаре
        expect(await screen.findByTitle('Новая задача')).toBeInTheDocument()
    })
})

describe('Перетаскивание задачи на календаре', () => {
    it('должен сохранять новые даты через Server Action после перетаскивания', async () => {
        // Дано: на календаре есть задача на 4 декабря
        const task = {
            id: 't1',
            title: 'Одна задача',
            description: null,
            startDate: '2026-12-04',
            endDate: '2026-12-04',
        }
        updateTaskPeriodAction.mockResolvedValue({
            ok: true,
            task: { ...task, startDate: '2026-12-06', endDate: '2026-12-06' },
        })
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue({ width: 700, left: 0 } as DOMRect)
        render(
            <CalendarView
                initialYear={2026}
                initialMonth={11}
                todayIso="2026-12-04"
                initialTasks={[task]}
            />
        )

        // Когда: студент перетаскивает задачу на 2 дня вправо
        const chip = screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' })
        fireEvent.pointerDown(chip, { button: 0, clientX: 100 })
        fireEvent.pointerUp(chip, { clientX: 300 })

        // Тогда: новые даты уходят в Server Action
        await waitFor(() =>
            expect(updateTaskPeriodAction).toHaveBeenCalledWith({
                id: 't1',
                startDate: '2026-12-06',
                endDate: '2026-12-06',
            })
        )
        rectSpy.mockRestore()
    })
})
