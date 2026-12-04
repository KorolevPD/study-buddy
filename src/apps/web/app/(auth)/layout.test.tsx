import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/components/theme-toggle', () => ({
    ThemeToggle: () => <button type="button" aria-label="Тема оформления" />,
}))

import AuthLayout from './layout'

describe('Макет страниц авторизации', () => {
    it('должен размещать переключатель темы на экранах входа и регистрации', () => {
        // Дано/Когда: рендерится общий макет авторизации
        render(
            <AuthLayout>
                <div>форма</div>
            </AuthLayout>
        )

        // Тогда: переключатель темы доступен пользователю
        expect(screen.getByRole('button', { name: 'Тема оформления' })).toBeInTheDocument()
    })
})
