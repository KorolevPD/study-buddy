import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'

const { routerMock, updateTaskActionMock, deleteTaskActionMock } = vi.hoisted(() => ({
    routerMock: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
    updateTaskActionMock: vi.fn(),
    deleteTaskActionMock: vi.fn(),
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
    RiSendPlane2Line: () => <svg aria-hidden />,
    RiSparkling2Line: () => <svg aria-hidden />,
}))

vi.mock('@/actions/task', () => ({
    createTaskAction: vi.fn(),
    updateTaskAction: updateTaskActionMock,
    deleteTaskAction: deleteTaskActionMock,
    getPointRecipientsAction: vi.fn(),
}))

import { UpcomingTasks } from './upcoming-tasks'

const TODAY = '2026-12-09'

function makeTask(id: string, startDate: string, endDate: string, title: string): CalendarTask {
    return { id, title, description: null, startDate, endDate }
}

function emptyHistory(): Response {
    return new Response(JSON.stringify({ taskId: 't1', chatId: null, messages: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    })
}

function stubDesktop(isDesktop: boolean) {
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
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(emptyHistory()))
})

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('Ближайшие задачи: строки и приоритет', () => {
    it('должен показывать слева от названия полоску приоритета с невизуальной подписью', () => {
        // Дано: задача со сроком сегодня (красный) и задача в будущем (зелёный)
        const tasks = [
            makeTask('red', '2026-12-09', '2026-12-09', 'Сдать сегодня'),
            makeTask('green', '2026-12-20', '2026-12-20', 'Позже'),
        ]

        // Когда: открыт дашборд
        render(<UpcomingTasks tasks={tasks} todayIso={TODAY} />)

        // Тогда: у красной строки полоска destructive и подпись «высокий приоритет»
        const redRow = screen.getByRole('button', { name: /высокий приоритет/ })
        expect(redRow).toHaveAttribute('data-priority-color', 'red')
        const redStripe = redRow.querySelector('span[aria-hidden="true"]')
        expect(redStripe).toHaveClass('bg-destructive')
        expect(redStripe).toHaveClass('w-1')
        expect(redStripe).toHaveClass('h-8')

        // Тогда: у зелёной — primary и «низкий приоритет»
        const greenRow = screen.getByRole('button', { name: /низкий приоритет/ })
        const greenStripe = greenRow.querySelector('span[aria-hidden="true"]')
        expect(greenStripe).toHaveClass('bg-primary')
    })

    it('должен делать строку интерактивной: курсор, hover-подсветка и плавный переход', () => {
        // Дано/Когда: открыт дашборд с задачей
        render(
            <UpcomingTasks
                tasks={[makeTask('t1', '2026-12-09', '2026-12-09', 'Задача')]}
                todayIso={TODAY}
            />
        )

        // Тогда: строка — кнопка с pointer, hover-фоном и переходом 150 мс
        const row = screen.getByRole('button', { name: /Задача/ })
        expect(row.tagName).toBe('BUTTON')
        expect(row).toHaveClass('cursor-pointer')
        expect(row).toHaveClass('hover:bg-muted/60')
        expect(row).toHaveClass('duration-150')
        expect(row).toHaveClass('motion-reduce:transition-none')
    })

    it('должен отдавать словесное обозначение приоритета в доступном имени, а не только цветом', () => {
        // Дано/Когда: открыт дашборд с задачей среднего приоритета
        render(
            <UpcomingTasks
                tasks={[makeTask('y', '2026-12-05', '2026-12-15', 'Идёт сейчас')]}
                todayIso={TODAY}
            />
        )

        // Тогда: в доступном имени строки есть подпись приоритета
        const row = screen.getByRole('button', { name: /средний приоритет/ })
        expect(row).toBeInTheDocument()
    })

    it('должен окружать окно ближайших задач лаймовым свечением и тонкой обводкой', () => {
        // Дано/Когда: открыт дашборд с задачей
        render(
            <UpcomingTasks
                tasks={[makeTask('t1', '2026-12-09', '2026-12-09', 'Задача')]}
                todayIso={TODAY}
            />
        )

        // Тогда: позади окна — свечение, а у поверхности — тонкая лаймовая обводка
        expect(screen.getByTestId('window-glow')).toBeInTheDocument()
        const card = document.querySelector('[data-slot="card"]') as HTMLElement
        expect(card).not.toBeNull()
        expect(card).toHaveClass('border-primary/30')
        expect(card).toHaveClass('ring-primary/10')
    })

    it('должен сохранять пустое состояние без интерактивных строк', () => {
        // Дано: подходящих задач нет
        // Когда/Тогда: показано пустое состояние, строк-кнопок нет
        render(<UpcomingTasks tasks={[]} todayIso={TODAY} />)
        expect(screen.getByText('Ближайших задач нет')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /приоритет/ })).not.toBeInTheDocument()
    })
})

describe('Ближайшие задачи: модальное окно и пересчёт', () => {
    it('должен открывать модальное окно задачи по клику на строку и возвращать фокус при закрытии', async () => {
        // Дано: открыт дашборд с задачей
        render(
            <UpcomingTasks
                tasks={[makeTask('t1', '2026-12-09', '2026-12-09', 'Контрольная')]}
                todayIso={TODAY}
            />
        )
        const row = screen.getByRole('button', { name: /Контрольная/ })

        // Когда: пользователь кликает по строке
        fireEvent.click(row)

        // Тогда: открыто единое модальное окно задачи с ИИ-чат
        const dialog = document.querySelector('[data-task-modal]') as HTMLElement
        expect(dialog).not.toBeNull()
        expect(within(dialog).getByRole('heading', { name: 'ИИ-помощник' })).toBeInTheDocument()
        await screen.findByText('Пока нет сообщений')

        // Когда: окно закрывают
        fireEvent.click(screen.getByRole('button', { name: 'Закрыть окно задачи' }))

        // Тогда: фокус вернулся на строку
        await waitFor(() => expect(row).toHaveFocus())
    })

    it('должен пересчитывать дашборд без перезагрузки после сохранения задачи', async () => {
        // Дано: открыто модальное окно задачи
        updateTaskActionMock.mockResolvedValue({
            ok: true,
            task: makeTask('t1', '2026-12-09', '2026-12-09', 'Контрольная (новое)'),
        })
        render(
            <UpcomingTasks
                tasks={[makeTask('t1', '2026-12-09', '2026-12-09', 'Контрольная')]}
                todayIso={TODAY}
            />
        )
        fireEvent.click(screen.getByRole('button', { name: /Контрольная/ }))
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь редактирует и сохраняет название
        fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }))
        fireEvent.change(screen.getByLabelText('Название'), {
            target: { value: 'Контрольная (новое)' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

        // Тогда: в модальном окне новые данные, дашборд пересчитан
        expect(
            await screen.findByRole('heading', { name: 'Контрольная (новое)' })
        ).toBeInTheDocument()
        await waitFor(() => expect(routerMock.refresh).toHaveBeenCalled())

        // Когда: окно закрывают
        fireEvent.click(screen.getByRole('button', { name: 'Закрыть окно задачи' }))

        // Тогда: в списке «Ближайшие задачи» тоже новое название
        await waitFor(() =>
            expect(
                screen.getByRole('button', { name: /Контрольная \(новое\)/ })
            ).toBeInTheDocument()
        )
    })

    it('должен удалять задачу и убирать её из списка после подтверждения', async () => {
        // Дано: открыто модальное окно задачи
        deleteTaskActionMock.mockResolvedValue({ ok: true, message: 'Задача удалена' })
        render(
            <UpcomingTasks
                tasks={[makeTask('t1', '2026-12-09', '2026-12-09', 'Удаляемая')]}
                todayIso={TODAY}
            />
        )
        fireEvent.click(screen.getByRole('button', { name: /Удаляемая/ }))
        await screen.findByText('Пока нет сообщений')

        // Когда: пользователь нажимает «Удалить» и подтверждает
        fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))
        const confirm = document.querySelector('[data-slot="alert-dialog-content"]') as HTMLElement
        expect(confirm).not.toBeNull()
        fireEvent.click(within(confirm).getByRole('button', { name: 'Удалить' }))

        // Тогда: задача исчезла из списка, дашборд пересчитан
        await waitFor(() => expect(routerMock.refresh).toHaveBeenCalled())
        await waitFor(() =>
            expect(screen.queryByRole('button', { name: /Удаляемая/ })).not.toBeInTheDocument()
        )

        // Тогда: фокус ушёл на заголовок блока, ведь строки больше нет
        await waitFor(() =>
            expect(screen.getByRole('heading', { name: 'Ближайшие задачи' })).toHaveFocus()
        )
    })

    it('должен открывать компактную карточку сведений на мобильном', async () => {
        // Дано: мобильный экран
        stubDesktop(false)
        render(
            <UpcomingTasks
                tasks={[makeTask('t1', '2026-12-09', '2026-12-09', 'Мобильная')]}
                todayIso={TODAY}
            />
        )
        // Дожидаемся переключения на мобильную раскладку (matchMedia → false)
        await waitFor(() => expect(window.matchMedia).toHaveBeenCalled())

        // Когда: пользователь кликает по строке
        fireEvent.click(screen.getByRole('button', { name: /Мобильная/ }))

        // Тогда: открыта компактная карточка сведений, а не десктопное окно
        expect(document.querySelector('[data-task-modal]')).toBeNull()
        expect(
            screen.getByRole('button', { name: 'Открыть страницу с заданием' })
        ).toBeInTheDocument()
    })
})
