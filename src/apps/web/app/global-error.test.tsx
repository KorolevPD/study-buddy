import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import GlobalError from './global-error'

describe('Глобальная граница ошибок (global-error.tsx)', () => {
    it('должен задавать заголовок вкладки «Критическая ошибка | Study-Buddy»', () => {
        // Дано: корневой layout упал — сработала глобальная граница ошибок
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {})

        // Когда: рендерится global-error
        render(<GlobalError error={new Error('boom')} retry={() => {}} />)
        consoleError.mockRestore()

        // Тогда: вкладка подписана «Критическая ошибка | Study-Buddy»,
        //        а понятное сообщение пользователю сохранено
        expect(document.title).toBe('Критическая ошибка | Study-Buddy')
        expect(
            screen.getByRole('heading', { name: 'Что-то пошло не так' })
        ).toBeInTheDocument()
    })
})
