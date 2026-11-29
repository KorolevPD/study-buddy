import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Page from './page'

describe('Начальная страница /', () => {
  it('должен по центру отображать название проекта «Study-Buddy»', () => {
    // Дано: открыт корневой маршрут /
    render(<Page />)

    // Когда: страница загружается
    // Тогда: видно название проекта «Study-Buddy»
    expect(
      screen.getByRole('heading', { name: 'Study-Buddy' })
    ).toBeInTheDocument()
  })

  it('должен отображать ровно две кнопки — «Войти» и «Зарегистрироваться»', () => {
    // Дано: открыта страница /
    render(<Page />)

    // Когда: страница отображается
    // Тогда: видны ровно две кнопки с нужными подписями
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(2)
    expect(
      screen.getByRole('button', { name: 'Войти' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Зарегистрироваться' })
    ).toBeInTheDocument()
  })

  it('не должен содержать прежнюю заглушку «Project ready!»', () => {
    // Дано: открыта страница /
    render(<Page />)

    // Когда: страница отображается
    // Тогда: старой заглушки нет
    expect(screen.queryByText(/Project ready!/i)).not.toBeInTheDocument()
    expect(
      screen.queryByText(/You may now add components/i)
    ).not.toBeInTheDocument()
  })

  it('кнопки должны быть заглушками без ссылок для навигации', () => {
    // Дано: страница /
    render(<Page />)

    // Когда: пользователь взаимодействует с кнопками
    // Тогда: это кнопки без href — переход выполняться не будет
    const buttons = screen.getAllByRole('button')
    for (const button of buttons) {
      expect(button).not.toHaveAttribute('href')
    }
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })
})
