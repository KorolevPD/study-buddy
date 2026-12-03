import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const { registerActionMock, replaceMock, refreshMock } = vi.hoisted(() => ({
    registerActionMock: vi.fn(),
    replaceMock: vi.fn(),
    refreshMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: replaceMock, refresh: refreshMock }),
}))

vi.mock('@/actions/auth', () => ({
    registerAction: registerActionMock,
}))

import { RegisterForm } from './register-form'

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Форма регистрации', () => {
    it('должен показывать ошибки под полями и не отправлять пустую форму', async () => {
        // Дано: гость на странице /register
        render(<RegisterForm />)

        // Когда: он отправляет пустые поля
        fireEvent.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))

        // Тогда: ошибки видны, Server Action не вызван
        await waitFor(() => {
            expect(screen.getByText('Укажите email')).toBeInTheDocument()
        })
        expect(screen.getByText(/Имя должно быть не короче/)).toBeInTheDocument()
        expect(screen.getByText(/Пароль должен быть не короче/)).toBeInTheDocument()
        expect(registerActionMock).not.toHaveBeenCalled()
    })

    it('должен показывать серверную ошибку занятости email', async () => {
        // Дано: email уже занят (ответ Server Action)
        registerActionMock.mockResolvedValue({
            ok: false,
            fieldErrors: { email: 'Email уже занят' },
        })
        render(<RegisterForm />)

        // Когда: гость отправляет валидные данные
        fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Анна' } })
        fireEvent.change(screen.getByLabelText('Email'), {
            target: { value: 'a@b.ru' },
        })
        fireEvent.change(screen.getByLabelText('Пароль'), {
            target: { value: 'password123' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))

        // Тогда: ошибка «Email уже занят» показана под полем email
        await waitFor(() => {
            expect(screen.getByText('Email уже занят')).toBeInTheDocument()
        })
        expect(registerActionMock).toHaveBeenCalledTimes(1)
        expect(replaceMock).not.toHaveBeenCalled()
    })
})
