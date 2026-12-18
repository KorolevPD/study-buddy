import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const { routerMock, updateStudentInfoMock } = vi.hoisted(() => ({
    routerMock: { refresh: vi.fn() },
    updateStudentInfoMock: vi.fn(),
}))

vi.mock('@/actions/profile', () => ({
    updateStudentInfoAction: updateStudentInfoMock,
}))
vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))

import { ProfileProgramForm } from './profile-program-form'

const PROGRAM = { id: 'p1', label: '(09.03.01) Алгоритмы искусственного интеллекта' }
const GROUPS = [
    { id: 'g1', label: 'РИ-101' },
    { id: 'g2', label: 'РИ-102' },
]

function renderForm(
    overrides: Partial<React.ComponentProps<typeof ProfileProgramForm>> = {}
) {
    return render(
        <ProfileProgramForm
            groups={GROUPS}
            programs={[PROGRAM]}
            currentGroupId={null}
            currentProgramId={null}
            {...overrides}
        />
    )
}

function submit(): void {
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
}

beforeEach(() => {
    vi.clearAllMocks()
    updateStudentInfoMock.mockResolvedValue({
        ok: true,
        message: 'Данные студента сохранены',
    })
})

describe('Блок «Информация о студенте» в профиле', () => {
    it('должен показывать поля «Группа» и «Специальность» в одном блоке', () => {
        // Дано/Когда: открывается профиль с загруженными группами и программами
        renderForm({ currentGroupId: 'g1', currentProgramId: 'p1' })

        // Тогда: оба поля находятся в блоке «Информация о студенте»
        expect(
            screen.getByRole('heading', { name: 'Информация о студенте' })
        ).toBeInTheDocument()
        expect(screen.getByText('Группа')).toBeInTheDocument()
        expect(screen.getByText('Специальность')).toBeInTheDocument()
        expect(screen.getByRole('combobox', { name: 'Группа' })).toBeInTheDocument()
        expect(screen.getByRole('combobox', { name: 'Специальность' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Сохранить' })).toBeEnabled()
    })

    it('должен показывать названия выбранных группы и специальности', () => {
        // Дано: у пользователя выбраны группа и программа
        // Когда: открывается профиль
        renderForm({ currentGroupId: 'g1', currentProgramId: 'p1' })

        // Тогда: отображаются названия, а не внутренние идентификаторы
        expect(screen.getByText('РИ-101')).toBeInTheDocument()
        expect(screen.getByText(PROGRAM.label)).toBeInTheDocument()
        expect(screen.queryByText('g1')).not.toBeInTheDocument()
        expect(screen.queryByText('p1')).not.toBeInTheDocument()
    })

    it('должен показывать «Не назначена» и сохранять пустую группу без ошибки', async () => {
        // Дано: у студента не выбрана группа
        // Когда: открывается профиль
        renderForm({ currentGroupId: null, currentProgramId: null })

        // Тогда: поле показывает «Не назначена», сохранение с пустым значением проходит
        expect(screen.getByText('Не назначена')).toBeInTheDocument()
        submit()

        await waitFor(() =>
            expect(updateStudentInfoMock).toHaveBeenCalledWith({
                groupId: null,
                programId: null,
            })
        )
        expect(await screen.findByRole('status')).toHaveTextContent(
            'Данные студента сохранены'
        )
    })

    it('должен показывать «Не назначена» без падения, если выбранная группа удалена', () => {
        // Дано: у пользователя сохранён id группы, которой больше нет в списке
        // Когда: открывается профиль
        renderForm({ currentGroupId: 'deleted-group', currentProgramId: 'p1' })

        // Тогда: поле показывает «Не назначена», остальная форма работает
        expect(screen.getByText('Не назначена')).toBeInTheDocument()
        expect(screen.getByText(PROGRAM.label)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Сохранить' })).toBeEnabled()
    })

    it('должен показывать пустое состояние групп, не блокируя выбор специальности', () => {
        // Дано: в системе ещё нет ни одной группы
        // Когда: открывается профиль
        renderForm({ groups: [], currentGroupId: null, currentProgramId: 'p1' })

        // Тогда: показано сообщение, что группы ещё не заведены администратором
        expect(
            screen.getByText(/ещё не заведены администратором/)
        ).toBeInTheDocument()
        // Тогда: выбор специальности и сохранение остаются доступны
        expect(screen.getByRole('combobox', { name: 'Специальность' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Сохранить' })).toBeEnabled()
    })

    it('должен сохранять только группу, не сбрасывая ранее выбранную специальность', async () => {
        // Дано: у студента уже выбрана специальность
        renderForm({ currentGroupId: 'g1', currentProgramId: 'p1' })

        // Когда: он меняет только группу и нажимает «Сохранить»
        fireEvent.click(screen.getByRole('combobox', { name: 'Группа' }))
        const option = await screen.findByRole('option', { name: 'РИ-102' })
        fireEvent.pointerDown(option)
        fireEvent.click(option)
        submit()

        // Тогда: в действие уходят новая группа и прежняя специальность
        await waitFor(() =>
            expect(updateStudentInfoMock).toHaveBeenCalledWith({
                groupId: 'g2',
                programId: 'p1',
            })
        )
    })

    it('должен показывать ошибку и не сбрасывать выбор при серверной ошибке', async () => {
        // Дано: сервер не смог сохранить данные
        updateStudentInfoMock.mockResolvedValue({
            ok: false,
            formError: 'Не удалось сохранить данные. Попробуйте снова.',
        })
        renderForm({ currentGroupId: 'g1', currentProgramId: 'p1' })

        // Когда: студент отправляет форму
        submit()

        // Тогда: показано сообщение об ошибке, значения полей не изменились
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Не удалось сохранить данные'
        )
        expect(screen.getByText('РИ-101')).toBeInTheDocument()
        expect(screen.getByText(PROGRAM.label)).toBeInTheDocument()
        expect(routerMock.refresh).not.toHaveBeenCalled()
    })
})
