import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const {
    createTaskActionMock,
    updateTaskActionMock,
    estimateTaskPointsActionMock,
    deleteTaskAttachmentActionMock,
    recognizeTaskImageActionMock,
} = vi.hoisted(() => ({
    createTaskActionMock: vi.fn(),
    updateTaskActionMock: vi.fn(),
    estimateTaskPointsActionMock: vi.fn(),
    deleteTaskAttachmentActionMock: vi.fn(),
    recognizeTaskImageActionMock: vi.fn(),
}))

vi.mock('@/actions/task', () => ({
    createTaskAction: createTaskActionMock,
    updateTaskAction: updateTaskActionMock,
    estimateTaskPointsAction: estimateTaskPointsActionMock,
    deleteTaskAttachmentAction: deleteTaskAttachmentActionMock,
    recognizeTaskImageAction: recognizeTaskImageActionMock,
}))

import { TaskForm } from './task-form'

const GROUPS = [
    { id: 'g1', name: 'ИС-101' },
    { id: 'g2', name: 'ПИ-202' },
]

const SAVED_TASK = {
    id: 't1',
    title: 'Контрольная',
    description: 'Описание',
    startDate: '2026-12-18',
    endDate: '2026-12-18',
    groupId: 'g2',
    points: 250,
    status: 'OPEN' as const,
}

function renderForm() {
    return render(
        <TaskForm
            mode="create"
            todayIso="2026-12-18"
            canCreateGroup
            canChooseGroup
            canManagePoints
            groups={GROUPS}
            onClose={vi.fn()}
            onSaved={vi.fn()}
        />
    )
}

function fillBasics() {
    fireEvent.change(screen.getByLabelText('Название'), {
        target: { value: 'Контрольная' },
    })
    fireEvent.change(screen.getByLabelText('Описание'), {
        target: { value: 'Решить задачи' },
    })
}

beforeEach(() => {
    vi.clearAllMocks()
    createTaskActionMock.mockResolvedValue({ ok: true, task: SAVED_TASK })
    updateTaskActionMock.mockResolvedValue({ ok: true, task: SAVED_TASK })
})

describe('Поинты и выбор группы в форме задания (Issue #81)', () => {
    it('должен позволять TEACHER/ADMIN выбрать любую группу и сохранить поинты', async () => {
        // Дано: форма открыта преподавателем, есть две группы
        renderForm()

        // Когда: он выбирает группу ПИ-202, указывает 250 поинтов и сохраняет
        fillBasics()
        fireEvent.change(screen.getByLabelText('Группа'), {
            target: { value: 'g2' },
        })
        fireEvent.change(screen.getByLabelText('Поинты за задание'), {
            target: { value: '250' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

        // Тогда: в Server Action уходят выбранная группа и поинты
        await waitFor(() => expect(createTaskActionMock).toHaveBeenCalledTimes(1))
        const formData = createTaskActionMock.mock.calls[0]?.[0] as FormData
        expect(formData.get('groupId')).toBe('g2')
        expect(formData.get('points')).toBe('250')
    })

    it('должен подставлять предложение ИИ в поле поинтов и показывать обоснование', async () => {
        // Дано: ИИ предложил 250 поинтов с обоснованием
        estimateTaskPointsActionMock.mockResolvedValue({
            ok: true,
            points: 250,
            reasoning: 'Сопоставимо с контрольной работой',
        })
        renderForm()
        fillBasics()
        fireEvent.change(screen.getByLabelText('Группа'), {
            target: { value: 'g2' },
        })

        // Когда: преподаватель нажимает кнопку ИИ-оценки
        fireEvent.click(screen.getByRole('button', { name: 'Оценить поинты с ИИ' }))

        // Тогда: число подставлено в поле, обоснование показано
        await waitFor(() =>
            expect(screen.getByLabelText('Поинты за задание')).toHaveValue(250)
        )
        expect(screen.getByTestId('ai-points-reasoning')).toHaveTextContent(
            'Сопоставимо с контрольной работой'
        )
        expect(estimateTaskPointsActionMock).toHaveBeenCalledWith({
            title: 'Контрольная',
            description: 'Решить задачи',
        })
    })

    it('должен сохранять введённое преподавателем значение вместо предложения ИИ', async () => {
        // Дано: ИИ предложил 250 поинтов
        estimateTaskPointsActionMock.mockResolvedValue({
            ok: true,
            points: 250,
            reasoning: 'Предложение ИИ',
        })
        renderForm()
        fillBasics()
        fireEvent.change(screen.getByLabelText('Группа'), {
            target: { value: 'g2' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Оценить поинты с ИИ' }))
        await waitFor(() =>
            expect(screen.getByLabelText('Поинты за задание')).toHaveValue(250)
        )

        // Когда: преподаватель меняет число на 300 и сохраняет
        fireEvent.change(screen.getByLabelText('Поинты за задание'), {
            target: { value: '300' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))

        // Тогда: сохраняется значение преподавателя, а не ИИ
        await waitFor(() => expect(createTaskActionMock).toHaveBeenCalledTimes(1))
        const formData = createTaskActionMock.mock.calls[0]?.[0] as FormData
        expect(formData.get('points')).toBe('300')
    })

    it('должен показывать ошибку ИИ и позволять сохранить ручные поинты', async () => {
        // Дано: ИИ-провайдер недоступен
        estimateTaskPointsActionMock.mockResolvedValue({
            ok: false,
            formError: 'Не удалось получить оценку поинтов. Попробуйте ещё раз.',
        })
        renderForm()
        fillBasics()
        fireEvent.change(screen.getByLabelText('Группа'), {
            target: { value: 'g2' },
        })
        fireEvent.change(screen.getByLabelText('Поинты за задание'), {
            target: { value: '120' },
        })

        // Когда: преподаватель нажимает кнопку ИИ-оценки, видит ошибку и сохраняет
        fireEvent.click(screen.getByRole('button', { name: 'Оценить поинты с ИИ' }))

        // Тогда: ошибка показана, поле доступно, задание сохраняется с ручным значением
        expect(
            await screen.findByText(
                'Не удалось получить оценку поинтов. Попробуйте ещё раз.'
            )
        ).toBeInTheDocument()
        const pointsInput = screen.getByLabelText('Поинты за задание')
        expect(pointsInput).not.toBeDisabled()
        expect(pointsInput).toHaveValue(120)

        fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
        await waitFor(() => expect(createTaskActionMock).toHaveBeenCalledTimes(1))
        const formData = createTaskActionMock.mock.calls[0]?.[0] as FormData
        expect(formData.get('points')).toBe('120')
    })
})
