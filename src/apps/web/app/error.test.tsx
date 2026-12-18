import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ErrorPage from './error'

afterEach(() => {
    vi.restoreAllMocks()
})

describe('Экран ошибки (error.tsx)', () => {
    it('должен показывать понятное сообщение вместо пустого белого экрана', () => {
        // Дано: на маршруте произошло необработанное исключение
        vi.spyOn(console, 'error').mockImplementation(() => {})

        // Когда: рендерится граница ошибок
        render(<ErrorPage error={new globalThis.Error('boom')} retry={() => {}} />)

        // Тогда: пользователь видит заголовок и кнопку, а не пустую страницу
        expect(
            screen.getByRole('heading', { name: 'Что-то пошло не так' })
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: 'Попробовать снова' })
        ).toBeInTheDocument()
    })

    it('должен задавать заголовок вкладки «Ошибка | Study-Buddy»', () => {
        // Дано: на маршруте произошло необработанное исключение
        vi.spyOn(console, 'error').mockImplementation(() => {})

        // Когда: рендерится граница ошибок
        render(<ErrorPage error={new globalThis.Error('boom')} retry={() => {}} />)

        // Тогда: вкладка подписана «Ошибка | Study-Buddy» (Issue #98)
        expect(document.title).toBe('Ошибка | Study-Buddy')
        // И заголовок H1 внутри страницы не изменился
        expect(
            screen.getByRole('heading', { name: 'Что-то пошло не так' })
        ).toBeInTheDocument()
    })

    it('должен повторять рендер сегмента по кнопке «Попробовать снова»', () => {
        // Дано: граница ошибок с обработчиком retry
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const retry = vi.fn()
        render(<ErrorPage error={new globalThis.Error('boom')} retry={retry} />)

        // Когда: пользователь нажимает «Попробовать снова»
        fireEvent.click(screen.getByRole('button', { name: 'Попробовать снова' }))

        // Тогда: вызывается retry() для повторного рендера
        expect(retry).toHaveBeenCalledTimes(1)
    })
})
