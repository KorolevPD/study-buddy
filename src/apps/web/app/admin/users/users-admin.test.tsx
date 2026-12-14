import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/actions/users', () => ({ updateUserRoleAction: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { UsersAdmin } from './users-admin'

const USERS = [
    {
        id: 'admin1',
        name: 'Анна Админова',
        email: 'admin@urfu.ru',
        role: 'ADMIN' as const,
    },
    {
        id: 'stud1',
        name: 'Иван Студентов',
        email: 'stud@urfu.ru',
        role: 'STUDENT' as const,
    },
]

describe('Список пользователей в админке', () => {
    it('должен показывать имя и email каждого пользователя', () => {
        // Дано: в системе два пользователя
        // Когда: администратор открывает /admin/users
        render(<UsersAdmin users={USERS} currentUserId="admin1" />)

        // Тогда: список содержит обоих пользователей
        expect(screen.getByText('Анна Админова')).toBeInTheDocument()
        expect(screen.getByText('admin@urfu.ru')).toBeInTheDocument()
        expect(screen.getByText('Иван Студентов')).toBeInTheDocument()
        expect(screen.getByText('stud@urfu.ru')).toBeInTheDocument()
    })

    it('должен помечать текущего администратора, чтобы он не менял свою роль', () => {
        // Дано: администратор просматривает список
        // Когда: рендерится таблица
        render(<UsersAdmin users={USERS} currentUserId="admin1" />)

        // Тогда: текущий пользователь помечен как «вы»
        expect(screen.getByText('(вы)')).toBeInTheDocument()
    })

    it('должен показывать выбранные роли пользователей', () => {
        // Дано: пользователи с ролями ADMIN и STUDENT
        // Когда: рендерится список
        render(<UsersAdmin users={USERS} currentUserId="admin1" />)

        // Тогда: отображаются человекочитаемые названия ролей
        expect(screen.getByText('Администратор')).toBeInTheDocument()
        expect(screen.getByText('Студент')).toBeInTheDocument()
    })
})
