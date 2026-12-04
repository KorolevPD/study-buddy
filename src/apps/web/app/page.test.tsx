import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/components/theme-toggle', () => ({
  ThemeToggle: () => <button type="button" aria-label="Тема оформления" />,
}))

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

  it('должен отображать ссылки «Войти» и «Зарегистрироваться»', () => {
    // Дано: открыта страница /
    render(<Page />)

    // Когда: страница отображается
    // Тогда: видны ровно две ссылки с нужными подписями
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Войти' })).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Зарегистрироваться' })
    ).toBeInTheDocument()
  })

  it('должен вести «Войти» на /login, а «Зарегистрироваться» — на /register', () => {
    // Дано: открыта страница /
    render(<Page />)

    // Когда: пользователь смотрит на кнопки-ссылки
    // Тогда: каждая ведёт на свою страницу авторизации
    expect(screen.getByRole('link', { name: 'Войти' })).toHaveAttribute(
      'href',
      '/login'
    )
    expect(
      screen.getByRole('link', { name: 'Зарегистрироваться' })
    ).toHaveAttribute('href', '/register')
  })

  it('должен показывать переключатель темы', () => {
    // Дано: открыта страница /
    render(<Page />)

    // Когда: страница отображается
    // Тогда: виден переключатель темы
    expect(
      screen.getByRole('button', { name: 'Тема оформления' })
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
})
