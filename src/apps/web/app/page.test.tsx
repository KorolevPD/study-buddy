/* eslint-disable @next/next/no-img-element */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const { getCurrentUserMock, redirectMock, loginActionMock, registerActionMock } =
    vi.hoisted(() => ({
        getCurrentUserMock: vi.fn(),
        redirectMock: vi.fn(),
        loginActionMock: vi.fn(),
        registerActionMock: vi.fn(),
    }))

vi.mock('@/lib/auth', () => ({ getCurrentUser: getCurrentUserMock }))
vi.mock('next/navigation', () => ({
    redirect: redirectMock,
    useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/actions/auth', () => ({
    loginAction: loginActionMock,
    registerAction: registerActionMock,
}))
vi.mock('@/components/theme-toggle', () => ({
    ThemeToggle: () => <button type="button" aria-label="Тема оформления" />,
}))
vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => (
        <img src={src} alt={alt} />
    ),
}))

import Page from './page'

function renderPage(searchParams: Record<string, string> = {}) {
    return Page({ searchParams: Promise.resolve(searchParams) })
}

beforeEach(() => {
    vi.clearAllMocks()
    redirectMock.mockReset()
    getCurrentUserMock.mockResolvedValue(null)
    loginActionMock.mockResolvedValue({
        ok: false,
        formError: 'Неверный email или пароль',
    })
    registerActionMock.mockResolvedValue({ ok: false })
})

describe('Единая страница авторизации /', () => {
    it('должен показывать брендинг Study-Buddy и маскот', async () => {
        // Дано/Когда: гость открывает корневой маршрут
        render(await renderPage())

        // Тогда: видны название проекта и маскот из публичной папки
        expect(
            screen.getByRole('heading', { name: 'Study-Buddy' })
        ).toBeInTheDocument()
        expect(screen.getByAltText('Маскот Study-Buddy')).toHaveAttribute(
            'src',
            '/study-buddy-mascot.jpg'
        )
    })

    it('должен показывать вкладки «Войти» и «Зарегистрироваться»', async () => {
        // Дано/Когда: гость открывает корневой маршрут
        render(await renderPage())

        // Тогда: есть список вкладок и обе вкладки
        expect(screen.getByRole('tablist')).toBeInTheDocument()
        expect(screen.getByRole('tab', { name: 'Войти' })).toBeInTheDocument()
        expect(
            screen.getByRole('tab', { name: 'Зарегистрироваться' })
        ).toBeInTheDocument()
    })

    it('должен по умолчанию открывать режим входа с полями email и пароль', async () => {
        // Дано/Когда: страница загружена
        render(await renderPage())

        // Тогда: активна вкладка «Войти», а поле «Имя» отсутствует
        expect(screen.getByRole('tab', { name: 'Войти' })).toHaveAttribute(
            'aria-selected',
            'true'
        )
        expect(
            screen.getByRole('tab', { name: 'Зарегистрироваться' })
        ).toHaveAttribute('aria-selected', 'false')
        expect(screen.getByLabelText('Email')).toBeInTheDocument()
        expect(screen.getByLabelText('Пароль')).toBeInTheDocument()
        expect(screen.queryByLabelText('Имя')).not.toBeInTheDocument()
    })

    it('должен переключаться на регистрацию без перезагрузки: появляется обязательное имя', async () => {
        // Дано: открыта страница в режиме входа
        render(await renderPage())

        // Когда: пользователь кликает «Зарегистрироваться»
        fireEvent.click(
            screen.getByRole('tab', { name: 'Зарегистрироваться' })
        )

        // Тогда: вкладка активна, показано поле «Имя» и регистрационный заголовок
        expect(
            screen.getByRole('tab', { name: 'Зарегистрироваться' })
        ).toHaveAttribute('aria-selected', 'true')
        expect(await screen.findByLabelText('Имя')).toBeRequired()
        expect(
            screen.getByRole('heading', { name: 'Рады знакомству!' })
        ).toBeInTheDocument()
        expect(screen.getByLabelText('Email')).toBeInTheDocument()
        expect(screen.getByLabelText('Пароль')).toBeInTheDocument()
    })

    it('должен возвращаться в режим входа: поле «Имя» скрывается', async () => {
        // Дано: активна вкладка «Зарегистрироваться»
        render(await renderPage())
        fireEvent.click(
            screen.getByRole('tab', { name: 'Зарегистрироваться' })
        )
        await screen.findByLabelText('Имя')

        // Когда: пользователь кликает «Войти»
        fireEvent.click(screen.getByRole('tab', { name: 'Войти' }))

        // Тогда: поле «Имя» скрыто, форма снова только для входа
        await waitFor(() =>
            expect(screen.queryByLabelText('Имя')).not.toBeInTheDocument()
        )
        expect(screen.getByRole('heading', { name: 'С возвращением!' })).toBeInTheDocument()
    })

    it('должен открывать вкладку регистрации по параметру mode=register', async () => {
        // Дано/Когда: гость открыл /?mode=register
        render(await renderPage({ mode: 'register' }))

        // Тогда: сразу активна вкладка «Зарегистрироваться» и видно поле «Имя»
        expect(
            screen.getByRole('tab', { name: 'Зарегистрироваться' })
        ).toHaveAttribute('aria-selected', 'true')
        expect(screen.getByLabelText('Имя')).toBeRequired()
    })

    it('должен показывать уведомление о смене пароля при reset=1', async () => {
        // Дано/Когда: открыт /?reset=1
        render(await renderPage({ reset: '1' }))

        // Тогда: видно сообщение «Пароль изменён»
        expect(screen.getByRole('status')).toHaveTextContent(/Пароль изменён/)
    })

    it('должен передавать next в Server Action входа', async () => {
        // Дано: гость открыл страницу с параметром next
        render(await renderPage({ next: '/calendar' }))

        // Когда: он вводит верные данные и отправляет форму
        fireEvent.change(screen.getByLabelText('Email'), {
            target: { value: 'a@b.ru' },
        })
        fireEvent.change(screen.getByLabelText('Пароль'), {
            target: { value: 'secret' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Войти' }))

        // Тогда: Server Action получает безопасный путь возврата
        await waitFor(() =>
            expect(loginActionMock).toHaveBeenCalledWith({
                email: 'a@b.ru',
                password: 'secret',
                next: '/calendar',
            })
        )
    })

    it('должен перенаправлять авторизованного пользователя на /dashboard', async () => {
        // Дано: пользователь уже авторизован
        getCurrentUserMock.mockResolvedValue({ id: 'u1' })
        redirectMock.mockImplementation(() => {
            throw new Error('NEXT_REDIRECT')
        })

        // Когда/Тогда: страница сразу уводит его на дашборд
        await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT')
        expect(redirectMock).toHaveBeenCalledWith('/dashboard')
    })

    it('не должен содержать прежнюю заглушку «Project ready!»', async () => {
        // Дано/Когда: страница загружена
        render(await renderPage())

        // Тогда: старой заглушки нет
        expect(screen.queryByText(/Project ready!/i)).not.toBeInTheDocument()
    })
})
