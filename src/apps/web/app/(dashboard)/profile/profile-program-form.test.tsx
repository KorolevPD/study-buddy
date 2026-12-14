import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/actions/programs', () => ({ updateProgramAction: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { ProfileProgramForm } from './profile-program-form'

const PROGRAM = { id: 'p1', label: '(09.03.01) Алгоритмы искусственного интеллекта' }

describe('Блок «Специальность» в профиле', () => {
    it('должен показывать «Не выбрана», если программа не выбрана', () => {
        // Дано: программы загружены, но пользователь ничего не выбрал
        // Когда: открывается профиль
        render(<ProfileProgramForm programs={[PROGRAM]} currentProgramId={null} />)

        // Тогда: в селекте отображается «Не выбрана», выбор доступен
        expect(screen.getByText('Не выбрана')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Сохранить специальность' })).toBeEnabled()
    })

    it('должен показывать выбранную программу в формате «(код) Название»', () => {
        // Дано: у пользователя выбрана программа
        // Когда: открывается профиль
        render(<ProfileProgramForm programs={[PROGRAM]} currentProgramId="p1" />)

        // Тогда: выбранная программа отображается в селекте
        expect(screen.getByText(PROGRAM.label)).toBeInTheDocument()
    })

    it('должен показывать пустое состояние, если программы ещё не загружены', () => {
        // Дано: в системе нет ни одной программы
        // Когда: открывается профиль
        render(<ProfileProgramForm programs={[]} currentProgramId={null} />)

        // Тогда: показано пояснение, что список программ пока не загружен
        expect(screen.getByText(/пока не загружен/)).toBeInTheDocument()
    })
})
