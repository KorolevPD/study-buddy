import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { CalendarTask } from '@workspace/lib'
import { TaskDetailsDialog } from './task-details-dialog'

vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

vi.mock('@remixicon/react', () => ({
    RiCloseLine: () => <svg aria-hidden />,
    RiDeleteBin6Line: () => <svg aria-hidden />,
    RiEditLine: () => <svg aria-hidden />,
    RiSendPlane2Line: () => <svg aria-hidden />,
    RiSparkling2Line: () => <svg aria-hidden />,
}))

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

/** Открывает панель чата кнопкой «Помощь ИИ». */
function openAiPanel() {
    fireEvent.click(screen.getByRole('button', { name: 'Помощь ИИ' }))
}

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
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
        expect(aiButton).toBeInTheDocument()
        expect(aiButton).toHaveClass('w-full')
        expect(aiButton).toHaveClass('bg-primary')
    })

    it('должен открывать панель чата справа по кнопке «Помощь ИИ» и оставлять карточку видимой', () => {
        // Дано: карточка задачи открыта
        renderDialog()

        // Когда: студент нажимает «Помощь ИИ»
        openAiPanel()

        // Тогда: панель появилась, а содержимое карточки осталось видимым
        expect(screen.getByRole('heading', { name: 'ИИ-помощник' })).toBeInTheDocument()
        expect(screen.getByText('Контрольная работа')).toBeInTheDocument()
    })

    it('должен показывать в панели исходный маскот Study-Buddy, описание, демо-сообщения, поле ввода и кнопку отправки', () => {
        // Дано: карточка задачи открыта
        renderDialog()

        // Когда: студент открывает панель «Помощь ИИ»
        openAiPanel()

        // Тогда: в шапке — именно приложенный файл маскота и заголовок с описанием
        const mascot = screen.getByRole('img', { name: 'Маскот Study-Buddy' })
        expect(mascot).toHaveAttribute('src', '/study-buddy-mascot.jpg')
        expect(screen.getByText(/Я помогу разобраться в задании/)).toBeInTheDocument()

        // Тогда: видна демонстрационная история с репликами ИИ и пользователя
        const log = screen.getByRole('log', { name: 'История сообщений с ИИ' })
        expect(within(log).getByText(/Я уже изучил задание/)).toBeInTheDocument()
        expect(
            within(log).getByText('Можешь объяснить, что нужно сделать в этой задаче?')
        ).toBeInTheDocument()

        // Тогда: внизу — поле ввода с подписью и кнопка отправки
        expect(screen.getByLabelText('Сообщение ИИ-помощнику')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Отправить сообщение' })).toBeInTheDocument()
    })

    it('должен не отправлять сообщение и не менять историю при нажатии кнопки отправки', () => {
        // Дано: панель чата открыта
        renderDialog()
        openAiPanel()
        const fetchSpy = vi.fn()
        vi.stubGlobal('fetch', fetchSpy)

        // Когда: студент вводит текст и нажимает отправку
        const input = screen.getByLabelText('Сообщение ИИ-помощнику')
        const log = screen.getByRole('log', { name: 'История сообщений с ИИ' })
        const historyBefore = log.textContent
        fireEvent.change(input, { target: { value: 'Новое сообщение' } })
        fireEvent.click(screen.getByRole('button', { name: 'Отправить сообщение' }))

        // Тогда: история не изменилась, запросов нет, сообщение не появилось
        expect(screen.getByRole('log', { name: 'История сообщений с ИИ' }).textContent).toBe(
            historyBefore
        )
        expect(screen.queryByText('Новое сообщение')).not.toBeInTheDocument()
        expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('должен закрывать панель по крестику, оставляя карточку открытой', () => {
        // Дано: панель чата открыта
        renderDialog()
        openAiPanel()

        // Когда: студент нажимает кнопку закрытия панели
        fireEvent.click(screen.getByRole('button', { name: 'Закрыть панель ИИ-помощника' }))

        // Тогда: панель закрыта, карточка задачи остаётся открытой
        expect(screen.queryByRole('log')).not.toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: 'ИИ-помощник' })).not.toBeInTheDocument()
        expect(screen.getByText('Контрольная работа')).toBeInTheDocument()
    })

    it('должен повторно открывать панель с тем же набором демонстрационных сообщений', () => {
        // Дано: студент открыл и закрыл панель
        renderDialog()
        openAiPanel()
        fireEvent.click(screen.getByRole('button', { name: 'Закрыть панель ИИ-помощника' }))

        // Когда: студент снова нажимает «Помощь ИИ»
        openAiPanel()

        // Тогда: панель открывается снова с теми же репликами
        const log = screen.getByRole('log', { name: 'История сообщений с ИИ' })
        expect(within(log).getByText(/Я уже изучил задание/)).toBeInTheDocument()
        expect(within(log).getByText(/Разбей работу на небольшие шаги/)).toBeInTheDocument()
    })

    it('должен закрывать панель чата и вызывать прежние действия «Редактировать» и «Удалить»', () => {
        // Дано: панель чата открыта
        const { onEdit, onDelete } = renderDialog()
        openAiPanel()

        // Когда: студент нажимает «Редактировать»
        fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }))

        // Тогда: вызывается прежний обработчик, панель закрыта
        expect(onEdit).toHaveBeenCalledWith(TASK)
        expect(screen.queryByRole('log')).not.toBeInTheDocument()

        // Когда: студент снова открывает панель и нажимает «Удалить»
        openAiPanel()
        fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))

        // Тогда: вызывается прежний обработчик, панель закрыта
        expect(onDelete).toHaveBeenCalledWith(TASK)
        expect(screen.queryByRole('log')).not.toBeInTheDocument()
    })

    it('должен связывать кнопку «Помощь ИИ» с панелью через aria-expanded и aria-controls', () => {
        // Дано: карточка задачи открыта, панель скрыта
        renderDialog()
        const aiButton = screen.getByRole('button', { name: 'Помощь ИИ' })

        // Тогда: кнопка сообщает о свёрнутом состоянии и указывает на панель
        expect(aiButton).toHaveAttribute('aria-controls', 'task-ai-panel')
        expect(aiButton).toHaveAttribute('aria-expanded', 'false')

        // Когда: студент открывает панель
        openAiPanel()

        // Тогда: состояние раскрыто, а связанный элемент существует и доступен
        expect(aiButton).toHaveAttribute('aria-expanded', 'true')
        const panel = document.getElementById('task-ai-panel')
        expect(panel).not.toBeNull()
        expect(within(panel as HTMLElement).getByRole('log', { name: 'История сообщений с ИИ' })).toBeInTheDocument()
        expect(
            within(panel as HTMLElement).getByRole('button', { name: 'Закрыть панель ИИ-помощника' })
        ).toBeInTheDocument()
    })

    it('должен открывать панель на весь экран на мобильном (fixed inset-0)', () => {
        // Дано/Когда: студент открывает панель на узком экране
        renderDialog()
        openAiPanel()

        // Тогда: контейнер панели рассчитан на полноэкранный режим на мобильном
        const panel = document.getElementById('task-ai-panel')
        expect(panel).not.toBeNull()
        expect(panel?.className).toContain('fixed')
        expect(panel?.className).toContain('inset-0')
    })
})
