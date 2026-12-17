import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const { routerMock, createMock, renameMock, deleteMock } = vi.hoisted(() => ({
    routerMock: { refresh: vi.fn() },
    createMock: vi.fn(),
    renameMock: vi.fn(),
    deleteMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))
vi.mock('@/actions/groups', () => ({
    createGroupAction: createMock,
    renameGroupAction: renameMock,
    deleteGroupAction: deleteMock,
}))

import { GroupsAdmin } from './groups-admin'

const GROUPS = [
    { id: 'g1', name: 'РИ-101' },
    { id: 'g2', name: 'РИ-102' },
]

beforeEach(() => {
    vi.clearAllMocks()
    createMock.mockResolvedValue({ ok: true, message: 'Группа «РИ-201» создана' })
    renameMock.mockResolvedValue({ ok: true, message: 'Группа переименована' })
    deleteMock.mockResolvedValue({ ok: true, message: 'Группа удалена' })
})

describe('Админка «Учебные группы»', () => {
    it('должен показывать список существующих групп', () => {
        // Дано: в системе заведены две группы
        // Когда: администратор открывает /admin/groups
        render(<GroupsAdmin groups={GROUPS} />)

        // Тогда: обе группы отображаются в списке
        expect(screen.getByText('РИ-101')).toBeInTheDocument()
        expect(screen.getByText('РИ-102')).toBeInTheDocument()
    })

    it('должен показывать пустое состояние, если групп ещё нет', () => {
        // Дано: в системе нет ни одной группы
        // Когда: администратор открывает /admin/groups
        render(<GroupsAdmin groups={[]} />)

        // Тогда: показано пояснение и форма создания
        expect(screen.getByText('Группы ещё не заведены')).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: 'Добавить группу' })
        ).toBeInTheDocument()
    })

    it('должен показывать ошибку валидации для пустого названия и не вызывать сервер', async () => {
        // Дано: администратор открыл форму создания
        render(<GroupsAdmin groups={GROUPS} />)

        // Когда: он вводит название из одних пробелов и сохраняет
        fireEvent.change(screen.getByLabelText('Название группы'), {
            target: { value: '   ' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Добавить группу' }))

        // Тогда: показана ошибка валидации, группа не создаётся
        expect(await screen.findByText('Укажите название группы')).toBeInTheDocument()
        expect(createMock).not.toHaveBeenCalled()
    })

    it('должен создавать группу по кнопке «Добавить группу»', async () => {
        // Дано: администратор открыл форму создания
        render(<GroupsAdmin groups={GROUPS} />)

        // Когда: он вводит название с пробелами по краям и сохраняет
        fireEvent.change(screen.getByLabelText('Название группы'), {
            target: { value: '  РИ-201  ' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Добавить группу' }))

        // Тогда: действие получает обрезанное название, показан успех
        await waitFor(() =>
            expect(createMock).toHaveBeenCalledWith({ name: 'РИ-201' })
        )
        expect(await screen.findByRole('status')).toHaveTextContent(
            'Группа «РИ-201» создана'
        )
        expect(routerMock.refresh).toHaveBeenCalled()
    })

    it('должен показывать ошибку дубликата от сервера', async () => {
        // Дано: группа с таким названием уже существует
        createMock.mockResolvedValue({
            ok: false,
            fieldErrors: { name: 'Группа с таким названием уже существует' },
        })
        render(<GroupsAdmin groups={GROUPS} />)

        // Когда: администратор пытается создать дубль
        fireEvent.change(screen.getByLabelText('Название группы'), {
            target: { value: 'РИ-101' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Добавить группу' }))

        // Тогда: под полем показана ошибка
        expect(
            await screen.findByText('Группа с таким названием уже существует')
        ).toBeInTheDocument()
        expect(routerMock.refresh).not.toHaveBeenCalled()
    })

    it('должен переименовывать группу', async () => {
        // Дано: группа «РИ-101» в списке
        render(<GroupsAdmin groups={GROUPS} />)

        // Когда: администратор нажимает «Переименовать», вводит новое название и сохраняет
        fireEvent.click(screen.getByRole('button', { name: 'Переименовать группу РИ-101' }))
        const input = screen.getByLabelText('Новое название группы РИ-101')
        fireEvent.change(input, { target: { value: 'РИ-200' } })
        const item = input.closest('li') as HTMLElement
        fireEvent.click(within(item).getByRole('button', { name: 'Сохранить' }))

        // Тогда: действие получает id группы и новое название
        await waitFor(() =>
            expect(renameMock).toHaveBeenCalledWith({ id: 'g1', name: 'РИ-200' })
        )
        expect(await screen.findByRole('status')).toHaveTextContent(
            'Группа переименована'
        )
    })

    it('должен удалять группу', async () => {
        // Дано: группа «РИ-101» в списке
        render(<GroupsAdmin groups={GROUPS} />)

        // Когда: администратор нажимает «Удалить»
        fireEvent.click(screen.getByRole('button', { name: 'Удалить группу РИ-101' }))

        // Тогда: действие удаления вызвано с id группы
        await waitFor(() => expect(deleteMock).toHaveBeenCalledWith({ id: 'g1' }))
        expect(await screen.findByRole('status')).toHaveTextContent('Группа удалена')
    })
})
