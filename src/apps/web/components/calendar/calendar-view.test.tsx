import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const {
    getTasksAction,
    createTaskAction,
    updateTaskAction,
    updateTaskPeriodAction,
    deleteTaskAction,
    routerMock,
} = vi.hoisted(() => ({
    getTasksAction: vi.fn(),
    createTaskAction: vi.fn(),
    updateTaskAction: vi.fn(),
    updateTaskPeriodAction: vi.fn(),
    deleteTaskAction: vi.fn(),
    routerMock: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))

vi.mock('@/actions/task', () => ({
    getTasksAction,
    createTaskAction,
    updateTaskAction,
    updateTaskPeriodAction,
    deleteTaskAction,
    getPointRecipientsAction: vi.fn(),
}))

import { CalendarView } from './calendar-view'

const SINGLE_TASK = {
    id: 't1',
    title: 'Одна задача',
    description: null,
    startDate: '2026-12-04',
    endDate: '2026-12-04',
}

function renderView(overrides: Partial<{ initialTasks: typeof SINGLE_TASK[] }> = {}) {
    return render(
        <CalendarView
            initialYear={2026}
            initialMonth={11}
            todayIso="2026-12-04"
            initialTasks={overrides.initialTasks ?? []}
        />
    )
}

/** Подменяет media query, чтобы проверить мобильное поведение. */
function stubViewport(isDesktop: boolean) {
    vi.stubGlobal(
        'matchMedia',
        vi.fn().mockImplementation((query: string) => ({
            matches: isDesktop,
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }))
    )
}

beforeEach(() => {
    vi.clearAllMocks()
    getTasksAction.mockResolvedValue({ ok: true, tasks: [] })
})

afterEach(() => {
    vi.unstubAllGlobals()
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

        // Тогда: карточка сразу появилась в календаре
        expect(await screen.findByTitle('Новая задача')).toBeInTheDocument()
    })
})

describe('Модальное окно дня', () => {
    it('должен открывать окно дня по клику на ячейку', () => {
        // Дано: открыт календарь
        const { container } = renderView({ initialTasks: [SINGLE_TASK] })

        // Когда: пользователь кликает по ячейке 4 декабря
        fireEvent.click(container.querySelector('[data-day="2026-12-04"]') as HTMLElement)

        // Тогда: открыто окно дня со списком задач
        const dialog = document.querySelector('[data-day-dialog]') as HTMLElement
        expect(dialog).not.toBeNull()
        expect(within(dialog).getByRole('heading', { name: '4 декабря 2026' })).toBeInTheDocument()
        expect(
            within(dialog).getByRole('button', { name: 'Одна задача' })
        ).toBeInTheDocument()
    })

    it('должен открывать единое модальное окно задачи по клику на карточку', async () => {
        // Дано: у пользователя есть задача на 4 декабря
        vi.stubGlobal(
            'fetch',
            vi
                .fn()
                .mockResolvedValue(
                    new Response(
                        JSON.stringify({ taskId: 't1', chatId: null, messages: [] }),
                        { status: 200, headers: { 'Content-Type': 'application/json' } }
                    )
                )
        )
        renderView({ initialTasks: [SINGLE_TASK] })

        // Когда: пользователь кликает по карточке задачи
        fireEvent.click(screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' }))

        // Тогда: открыто единое модальное окно задачи с ИИ-чатом и информацией
        const dialog = document.querySelector('[data-task-modal]') as HTMLElement
        expect(dialog).not.toBeNull()
        expect(within(dialog).getByRole('heading', { name: 'Одна задача' })).toBeInTheDocument()
        expect(
            within(dialog).getByRole('heading', { name: 'ИИ-помощник' })
        ).toBeInTheDocument()
    })

    it('должен открывать то же модальное окно задачи по клику на задачу в списке дня', async () => {
        // Дано: открыто окно дня со списком задач
        vi.stubGlobal(
            'fetch',
            vi
                .fn()
                .mockResolvedValue(
                    new Response(
                        JSON.stringify({ taskId: 't1', chatId: null, messages: [] }),
                        { status: 200, headers: { 'Content-Type': 'application/json' } }
                    )
                )
        )
        const { container } = renderView({ initialTasks: [SINGLE_TASK] })
        fireEvent.click(container.querySelector('[data-day="2026-12-04"]') as HTMLElement)
        const dayDialog = document.querySelector('[data-day-dialog]') as HTMLElement
        expect(dayDialog).not.toBeNull()

        // Когда: пользователь кликает по задаче в списке дня
        fireEvent.click(within(dayDialog).getByRole('button', { name: 'Одна задача' }))

        // Тогда: открыто то же единое модальное окно задачи
        const dialog = document.querySelector('[data-task-modal]') as HTMLElement
        expect(dialog).not.toBeNull()
        expect(within(dialog).getByRole('heading', { name: 'ИИ-помощник' })).toBeInTheDocument()
    })

    it('должен обновлять список задач выбранного дня при выборе другой даты', async () => {
        // Дано: мобильный экран и задача на 10 декабря
        stubViewport(false)
        const task = { ...SINGLE_TASK, id: 't2', title: 'Задача на десятое', startDate: '2026-12-10', endDate: '2026-12-10' }
        const { container } = renderView({ initialTasks: [task] })
        await waitFor(() =>
            expect(document.querySelector('[data-calendar-mode]')).toHaveAttribute(
                'data-calendar-mode',
                'mobile'
            )
        )
        const list = screen.getByRole('region', { name: 'Задачи выбранного дня' })

        // Когда: пользователь выбирает 10 декабря
        fireEvent.click(container.querySelector('[data-day="2026-12-10"]') as HTMLElement)

        // Тогда: в мобильном списке появилась задача этого дня
        expect(within(list).getByRole('button', { name: /Задача на десятое/ })).toBeInTheDocument()
    })

    it('не должен открывать модальное окно при выборе дня на мобильном', async () => {
        // Дано: экран уже уже 768px (мобильный)
        stubViewport(false)
        const { container } = renderView({ initialTasks: [SINGLE_TASK] })
        await waitFor(() =>
            expect(document.querySelector('[data-calendar-mode]')).toHaveAttribute(
                'data-calendar-mode',
                'mobile'
            )
        )

        // Когда: пользователь тапает по ячейке дня
        fireEvent.click(container.querySelector('[data-day="2026-12-04"]') as HTMLElement)

        // Тогда: модальное окно дня не открывается
        expect(document.querySelector('[data-day-dialog]')).toBeNull()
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
        renderView({ initialTasks: [task] })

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

    it('должен перетаскивать одну и ту же задачу несколько раз подряд', async () => {
        // Дано: задача на 4 декабря, перенос сохраняется на сервере
        const task = {
            id: 't1',
            title: 'Одна задача',
            description: null,
            startDate: '2026-12-04',
            endDate: '2026-12-04',
        }
        updateTaskPeriodAction.mockImplementation(
            async (input: { id: string; startDate: string; endDate: string }) => ({
                ok: true as const,
                task: { ...task, startDate: input.startDate, endDate: input.endDate },
            })
        )
        const rectSpy = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue({ width: 700, left: 0 } as DOMRect)
        renderView({ initialTasks: [task] })

        // Когда: студент перетаскивает задачу на 2 дня вправо, затем ещё на 1 влево
        const firstChip = screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' })
        fireEvent.pointerDown(firstChip, { button: 0, clientX: 100 })
        fireEvent.pointerUp(firstChip, { clientX: 300 })
        await waitFor(() => expect(updateTaskPeriodAction).toHaveBeenCalledTimes(1))

        const movedChip = screen.getByRole('button', { name: 'Открыть задачу «Одна задача»' })
        fireEvent.pointerDown(movedChip, { button: 0, clientX: 600 })
        fireEvent.pointerUp(movedChip, { clientX: 500 })

        // Тогда: второй перенос тоже отправляет новые даты
        await waitFor(() => expect(updateTaskPeriodAction).toHaveBeenCalledTimes(2))
        expect(updateTaskPeriodAction).toHaveBeenLastCalledWith({
            id: 't1',
            startDate: '2026-12-05',
            endDate: '2026-12-05',
        })
        rectSpy.mockRestore()
    })
})

describe('Порядок задач по приоритету', () => {
    /** Три задачи одного дня с приоритетами 10 (красная), 5 (жёлтая) и 2 (зелёная). */
    const PRIORITY_TASKS = [
        {
            id: 'red',
            title: 'Красная',
            description: null,
            startDate: '2026-12-02',
            endDate: '2026-12-04',
        },
        {
            id: 'yellow',
            title: 'Жёлтая',
            description: null,
            startDate: '2026-12-03',
            endDate: '2026-12-06',
        },
        {
            id: 'green',
            title: 'Зелёная',
            description: null,
            startDate: '2026-11-30',
            endDate: '2026-12-31',
        },
    ]

    it('должен показывать в окне дня тот же порядок, что и в сетке', () => {
        // Дано: три задачи одного дня с приоритетами 10, 5 и 2
        const { container } = renderView({ initialTasks: PRIORITY_TASKS })

        // Когда: считывается порядок дорожек в первой неделе сетки
        const firstWeek = container.querySelectorAll('[data-week-row]')[0]
        const gridOrder = Array.from(firstWeek?.querySelectorAll('[data-task-id]') ?? []).map(
            (card) => card.getAttribute('data-task-id')
        )

        // Тогда: в сетке сверху вниз — по приоритету
        expect(gridOrder).toEqual(['red', 'yellow', 'green'])

        // Когда: пользователь открывает окно дня 4 декабря
        fireEvent.click(container.querySelector('[data-day="2026-12-04"]') as HTMLElement)
        const dialog = document.querySelector('[data-day-dialog]') as HTMLElement
        const dialogOrder = Array.from(
            dialog.querySelectorAll('[data-slot="day-task-list"] li button')
        ).map((item) => item.textContent?.trim())

        // Тогда: порядок в окне дня совпадает с порядком в сетке
        expect(dialogOrder).toEqual(['Красная', 'Жёлтая', 'Зелёная'])
    })

    it('должен показывать задачи выбранного дня на мобильном в порядке приоритета', async () => {
        // Дано: мобильный экран и три задачи одного дня с разными приоритетами
        stubViewport(false)
        const { container } = renderView({ initialTasks: PRIORITY_TASKS })
        await waitFor(() =>
            expect(document.querySelector('[data-calendar-mode]')).toHaveAttribute(
                'data-calendar-mode',
                'mobile'
            )
        )

        // Когда: пользователь выбирает 4 декабря
        fireEvent.click(container.querySelector('[data-day="2026-12-04"]') as HTMLElement)

        // Тогда: в мобильном списке задачи идут по приоритету
        const list = screen.getByRole('region', { name: 'Задачи выбранного дня' })
        const items = Array.from(list.querySelectorAll('ul li')).map((item) =>
            item.textContent?.trim()
        )
        expect(items).toEqual(['Красная', 'Жёлтая', 'Зелёная'])
    })
})

describe('Открытие календаря на выбранном дне', () => {
    it('должен выделять день из URL и показывать его задачи на мобильном', async () => {
        // Дано: мобильный экран, переход на 10 декабря
        stubViewport(false)
        const task = {
            id: 't2',
            title: 'Задача на десятое',
            description: null,
            startDate: '2026-12-10',
            endDate: '2026-12-10',
        }
        const { container } = render(
            <CalendarView
                initialYear={2026}
                initialMonth={11}
                todayIso="2026-12-04"
                initialSelectedDate="2026-12-10"
                initialTasks={[task]}
            />
        )
        await waitFor(() =>
            expect(document.querySelector('[data-calendar-mode]')).toHaveAttribute(
                'data-calendar-mode',
                'mobile'
            )
        )

        // Тогда: выбран именно 10-й день, под календарём — его задачи
        expect(container.querySelector('[data-day="2026-12-10"]')).toHaveAttribute(
            'data-selected',
            'true'
        )
        const list = screen.getByRole('region', { name: 'Задачи выбранного дня' })
        expect(
            within(list).getByRole('button', { name: /Задача на десятое/ })
        ).toBeInTheDocument()
    })
})
