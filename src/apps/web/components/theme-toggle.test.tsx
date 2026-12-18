import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'

const { useThemeMock } = vi.hoisted(() => ({ useThemeMock: vi.fn() }))

vi.mock('next-themes', () => ({ useTheme: () => useThemeMock() }))
vi.mock('@remixicon/react', () => ({
    RiSunLine: () => <svg data-testid="icon-light" />,
    RiMoonLine: () => <svg data-testid="icon-dark" />,
    RiComputerLine: () => <svg data-testid="icon-system" />,
    RiCheckLine: () => <svg data-testid="icon-check" />,
    RiArrowRightSLine: () => <svg />,
}))

import { ThemeToggle } from './theme-toggle'

function mockTheme(theme: string | undefined) {
    const setTheme = vi.fn()
    useThemeMock.mockReturnValue({ theme, setTheme, resolvedTheme: theme })
    return { setTheme }
}

function getTrigger() {
    return screen.getByRole('button', { name: /Тема оформления/ })
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Переключатель темы', () => {
    it('должен показывать видимую кнопку с доступным именем', () => {
        // Дано: тема по умолчанию — системная
        mockTheme('system')

        // Когда: переключатель отрисован
        render(<ThemeToggle />)

        // Тогда: в интерфейсе есть кнопка переключателя с aria-label
        expect(getTrigger()).toBeInTheDocument()
    })

    it('должен отражать активную тёмную тему иконкой на кнопке', async () => {
        // Дано: активна тёмная тема
        mockTheme('dark')

        // Когда: переключатель отрисован
        render(<ThemeToggle />)

        // Тогда: на кнопке показана иконка тёмной темы
        await waitFor(() => expect(screen.getByTestId('icon-dark')).toBeInTheDocument())
    })

    it('должен отражать системную тему иконкой на кнопке', () => {
        // Дано: выбрана системная тема
        mockTheme('system')

        // Когда: переключатель отрисован
        render(<ThemeToggle />)

        // Тогда: на кнопке показана иконка системной темы
        expect(screen.getByTestId('icon-system')).toBeInTheDocument()
    })

    it('должен предлагать три варианта темы после открытия меню', async () => {
        // Дано: переключатель отрисован
        mockTheme('light')
        render(<ThemeToggle />)

        // Когда: пользователь открывает меню переключателя
        fireEvent.click(getTrigger())

        // Тогда: доступны «Светлая», «Тёмная» и «Системная»
        expect(await screen.findByRole('menuitemradio', { name: 'Светлая' })).toBeInTheDocument()
        expect(screen.getByRole('menuitemradio', { name: 'Тёмная' })).toBeInTheDocument()
        expect(screen.getByRole('menuitemradio', { name: 'Системная' })).toBeInTheDocument()
    })

    it('должен переключать оформление на тёмную тему без перезагрузки', async () => {
        // Дано: активна светлая тема
        const { setTheme } = mockTheme('light')
        render(<ThemeToggle />)

        // Когда: пользователь открывает меню и выбирает «Тёмная»
        fireEvent.click(getTrigger())
        fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Тёмная' }))

        // Тогда: выбор темы сохраняется через next-themes
        expect(setTheme).toHaveBeenCalledWith('dark')
    })

    it('должен сохранять выбор системной темы', async () => {
        // Дано: активна светлая тема
        const { setTheme } = mockTheme('light')
        render(<ThemeToggle />)

        // Когда: пользователь выбирает «Системная»
        fireEvent.click(getTrigger())
        fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Системная' }))

        // Тогда: тема переключается на системную (следует за ОС)
        expect(setTheme).toHaveBeenCalledWith('system')
    })

    it('должен быть достижим с клавиатуры как нативная кнопка', () => {
        // Дано: переключатель отрисован
        mockTheme('light')
        render(<ThemeToggle />)

        // Когда: фокус переносится на переключатель
        const trigger = getTrigger()
        trigger.focus()

        // Тогда: элемент является кнопкой и получает фокус
        expect(trigger.tagName).toBe('BUTTON')
        expect(trigger).toHaveFocus()
    })

    it('должен рендерить стабильную серверную разметку без рассинхронизации', () => {
        // Дано: серверный рендер без доступа к localStorage
        mockTheme(undefined)

        // Когда: разметка формируется на сервере
        const html = renderToString(<ThemeToggle />)

        // Тогда: сервер отдаёт нейтральный (системный) вариант
        expect(html).toContain('Тема оформления: Системная')
    })

    it('должен в виде строки показывать полноширинную кнопку с подписью «Тема»', () => {
        // Дано: переключатель в развёрнутом сайдбаре
        mockTheme('light')

        // Когда: он отрисован в варианте строки
        render(<ThemeToggle variant="row" />)

        // Тогда: видна кнопка с подписью «Тема», занимающая всю ширину
        const trigger = screen.getByRole('button', { name: 'Тема' })
        expect(trigger).toHaveClass('w-full')
        expect(trigger).toHaveTextContent('Тема')
    })

    it('должен из строки «Тема» открывать выбор из трёх вариантов и сохранять его', async () => {
        // Дано: переключатель в виде строки, активна светлая тема
        const { setTheme } = mockTheme('light')
        render(<ThemeToggle variant="row" />)

        // Когда: пользователь открывает строку «Тема» и выбирает «Тёмная»
        fireEvent.click(screen.getByRole('button', { name: 'Тема' }))
        expect(await screen.findByRole('menuitemradio', { name: 'Светлая' })).toBeInTheDocument()
        expect(screen.getByRole('menuitemradio', { name: 'Системная' })).toBeInTheDocument()
        fireEvent.click(screen.getByRole('menuitemradio', { name: 'Тёмная' }))

        // Тогда: выбор сохраняется через next-themes
        expect(setTheme).toHaveBeenCalledWith('dark')
    })
})
