import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'

const { requireUserMock, prismaMock } = vi.hoisted(() => ({
    requireUserMock: vi.fn(),
    prismaMock: {
        studyProgram: { findMany: vi.fn() },
        group: { findMany: vi.fn() },
    },
}))

vi.mock('@/lib/auth', () => ({
    requireUser: requireUserMock,
    ROLE_LABELS: {
        ADMIN: 'Администратор',
        TEACHER: 'Преподаватель',
        HEADMAN: 'Староста',
        STUDENT: 'Студент',
    },
}))
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/actions/profile', () => ({
    updateStudentInfoAction: vi.fn(),
    uploadAvatarAction: vi.fn(),
    deleteAvatarAction: vi.fn(),
    updateNameAction: vi.fn(),
    changePasswordAction: vi.fn(),
}))
vi.mock('@/actions/auth', () => ({ logoutAction: vi.fn() }))
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }),
}))

import ProfilePage from './page'

const USER = {
    id: 'u1',
    email: 'anna@urfu.ru',
    name: 'Анна',
    role: 'STUDENT' as 'ADMIN' | 'TEACHER' | 'HEADMAN' | 'STUDENT',
    avatarUrl: null as string | null,
    groupId: 'g1' as string | null,
    programId: 'p1' as string | null,
    mustChangePassword: false,
    pointsBalance: 120,
}

const PROGRAM = {
    id: 'p1',
    directionCode: '09.03.01',
    programName: 'Алгоритмы искусственного интеллекта',
}

async function renderPage(
    overrides: Partial<typeof USER> = {},
    groups: Array<{ id: string; name: string }> = [{ id: 'g1', name: 'РИ-101' }]
) {
    requireUserMock.mockResolvedValue({ ...USER, ...overrides })
    prismaMock.studyProgram.findMany.mockResolvedValue([PROGRAM])
    prismaMock.group.findMany.mockResolvedValue(groups)
    const ui = await ProfilePage()
    return render(ui)
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Страница /profile', () => {
    it('должен показывать группу и специальность в блоке «Информация о студенте»', async () => {
        // Дано: у студента выбраны группа и программа
        // Когда: открывается /profile
        await renderPage()

        // Тогда: оба поля находятся в одном блоке, отображаются названия из БД
        const form = screen
            .getByRole('heading', { name: 'Информация о студенте' })
            .closest('form') as HTMLElement
        expect(within(form).getByRole('combobox', { name: 'Группа' })).toBeInTheDocument()
        expect(
            within(form).getByRole('combobox', { name: 'Специальность' })
        ).toBeInTheDocument()
        expect(within(form).getByText('РИ-101')).toBeInTheDocument()
        expect(
            within(form).getByText('(09.03.01) Алгоритмы искусственного интеллекта')
        ).toBeInTheDocument()
        expect(within(form).queryByText('g1')).not.toBeInTheDocument()
    })

    it('должен отдельно показывать данные аккаунта без дублирования строк группы и специальности', async () => {
        // Дано: у пользователя заполнены имя, email, роль и баланс поинтов
        // Когда: открывается /profile
        await renderPage()

        // Тогда: данные аккаунта отображаются отдельно от блока «Информация о студенте»
        const accountList = screen.getByText('Email').closest('dl') as HTMLElement
        expect(within(accountList).getByText('Анна')).toBeInTheDocument()
        expect(within(accountList).getByText('anna@urfu.ru')).toBeInTheDocument()
        expect(within(accountList).getByText('Студент')).toBeInTheDocument()
        expect(within(accountList).getByText('120')).toBeInTheDocument()
        // Тогда: строки «Группа» и «Специальность» не дублируются
        expect(within(accountList).queryByText('Группа')).not.toBeInTheDocument()
        expect(within(accountList).queryByText('Специальность')).not.toBeInTheDocument()
    })

    it('должен показывать «Не назначена», если группа студента удалена', async () => {
        // Дано: пользователь ссылается на удалённую группу, актуальный список её не содержит
        // Когда: открывается /profile
        await renderPage({ groupId: 'deleted-group' }, [{ id: 'g1', name: 'РИ-101' }])

        // Тогда: страница не падает, поле группы показывает «Не назначена»
        const form = screen
            .getByRole('heading', { name: 'Информация о студенте' })
            .closest('form') as HTMLElement
        expect(within(form).getByText('Не назначена')).toBeInTheDocument()
    })

    it('должен показывать сообщение при пустом списке групп, не блокируя специальность', async () => {
        // Дано: администратор ещё не завёл ни одной группы
        // Когда: открывается /profile
        await renderPage({ groupId: null }, [])

        // Тогда: показано сообщение, выбор специальности остаётся доступным
        const form = screen
            .getByRole('heading', { name: 'Информация о студенте' })
            .closest('form') as HTMLElement
        expect(
            within(form).getByText(/ещё не заведены администратором/)
        ).toBeInTheDocument()
        expect(
            within(form).getByRole('combobox', { name: 'Специальность' })
        ).toBeInTheDocument()
    })
})


describe('Страница /profile: блоки по ролям', () => {
    it('не должен показывать блок «Информация о студенте» преподавателю, показывая группы', async () => {
        // Дано: пользователь с ролью TEACHER
        // Когда: открывается /profile
        await renderPage({ role: 'TEACHER', groupId: null, programId: null })

        // Тогда: студенческого блока нет, вместо него — список групп
        expect(
            screen.queryByRole('heading', { name: 'Информация о студенте' })
        ).not.toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'Группы' })).toBeInTheDocument()
        const list = screen.getByRole('list', { name: 'Список групп' })
        expect(within(list).getByText('РИ-101')).toBeInTheDocument()
        expect(screen.getByText('Преподаватель')).toBeInTheDocument()
    })

    it('не должен показывать блок «Информация о студенте» администратору', async () => {
        // Дано: пользователь с ролью ADMIN
        // Когда: открывается /profile
        await renderPage({ role: 'ADMIN', groupId: null, programId: null })

        // Тогда: студенческого блока нет, показан блок «Группы»
        expect(
            screen.queryByRole('heading', { name: 'Информация о студенте' })
        ).not.toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'Группы' })).toBeInTheDocument()
    })

    it('должен показывать блок «Информация о студенте» старосте', async () => {
        // Дано: пользователь с ролью HEADMAN
        // Когда: открывается /profile
        await renderPage({ role: 'HEADMAN' })

        // Тогда: блок выбора группы и специальности остаётся доступным
        expect(
            screen.getByRole('heading', { name: 'Информация о студенте' })
        ).toBeInTheDocument()
        expect(
            screen.queryByRole('heading', { name: 'Группы' })
        ).not.toBeInTheDocument()
    })
})
