import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const { routerMock, logoutActionMock } = vi.hoisted(() => ({
    routerMock: { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() },
    logoutActionMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ useRouter: () => routerMock }))
vi.mock('@/actions/auth', () => ({ logoutAction: logoutActionMock }))
vi.mock('@remixicon/react', () => ({ RiLogoutBoxRLine: () => <svg aria-hidden /> }))

import { LogoutButton } from './logout-button'

const DIALOG_TITLE = 'Выйти из аккаунта?'
const DIALOG_DESCRIPTION = 'Вы действительно хотите завершить сеанс?'

function openDialog() {
    fireEvent.click(screen.getByRole('button', { name: 'Выйти' }))
    return screen.getByRole('alertdialog', { name: DIALOG_TITLE })
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Кнопка выхода', () => {
    it('должен рендерить иконочную кнопку с доступным именем и без текста', () => {
        // Дано/Когда: кнопка используется в хедере
        render(<LogoutButton iconOnly />)

        // Тогда: у кнопки есть доступное имя, но нет видимого текста
        const button = screen.getByRole('button', { name: 'Выйти' })
        expect(button.textContent).toBe('')
    })

    it('должен рендерить текстовую кнопку в профиле', () => {
        // Дано/Когда: кнопка используется в блоке «Выход» профиля
        render(<LogoutButton />)

        // Тогда: сохраняется прежний текстовый вид
        expect(screen.getByRole('button', { name: 'Выйти' })).toHaveTextContent('Выйти')
    })

    it('должен открывать диалог подтверждения по иконочной кнопке и не выполнять выход', () => {
        // Дано: пользователь авторизован и находится на странице с шапкой
        render(<LogoutButton iconOnly />)

        // Когда: он нажимает иконочную кнопку выхода в шапке
        const dialog = openDialog()

        // Тогда: открывается диалог с заголовком, текстом и кнопками, а выход не выполняется
        expect(within(dialog).getByText(DIALOG_DESCRIPTION)).toBeInTheDocument()
        expect(within(dialog).getByRole('button', { name: 'Остаться' })).toBeInTheDocument()
        expect(within(dialog).getByRole('button', { name: 'Выйти' })).toBeInTheDocument()
        expect(logoutActionMock).not.toHaveBeenCalled()
    })

    it('должен открывать тот же диалог по текстовой кнопке на странице профиля', () => {
        // Дано: пользователь авторизован и находится на странице профиля
        render(<LogoutButton />)

        // Когда: он нажимает текстовую кнопку «Выйти»
        const dialog = openDialog()

        // Тогда: открывается тот же диалог, а выход не выполняется
        expect(dialog).toHaveAccessibleName(DIALOG_TITLE)
        expect(within(dialog).getByText(DIALOG_DESCRIPTION)).toBeInTheDocument()
        expect(within(dialog).getByRole('button', { name: 'Остаться' })).toBeInTheDocument()
        expect(within(dialog).getByRole('button', { name: 'Выйти' })).toBeInTheDocument()
        expect(logoutActionMock).not.toHaveBeenCalled()
    })

    it('должен завершать сессию и вести на /login после подтверждения', async () => {
        // Дано: открыт диалог подтверждения, выход на сервере успешен
        logoutActionMock.mockResolvedValue({ ok: true, redirectTo: '/login' })
        render(<LogoutButton iconOnly />)
        const dialog = openDialog()

        // Когда: пользователь нажимает «Выйти» в диалоге
        fireEvent.click(within(dialog).getByRole('button', { name: 'Выйти' }))

        // Тогда: выполняется logoutAction и происходит переход на /login
        await waitFor(() => expect(logoutActionMock).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith('/login'))
    })

    it('должен закрывать диалог по кнопке «Остаться» без выхода', async () => {
        // Дано: открыт диалог подтверждения
        render(<LogoutButton />)
        const dialog = openDialog()

        // Когда: пользователь нажимает «Остаться»
        fireEvent.click(within(dialog).getByRole('button', { name: 'Остаться' }))

        // Тогда: диалог закрывается, выход не выполняется
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
        expect(logoutActionMock).not.toHaveBeenCalled()
    })

    it('должен закрывать диалог по клавише Escape без выхода', async () => {
        // Дано: открыт диалог подтверждения
        render(<LogoutButton />)
        openDialog()

        // Когда: пользователь нажимает Escape
        fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })

        // Тогда: диалог закрывается, выход не выполняется
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
        expect(logoutActionMock).not.toHaveBeenCalled()
    })

    it('должен закрывать диалог по клику на оверлей без выхода', async () => {
        // Дано: открыт диалог подтверждения
        render(<LogoutButton />)
        openDialog()
        const backdrop = document.querySelector('[data-slot="alert-dialog-backdrop"]')
        expect(backdrop).not.toBeNull()

        // Когда: пользователь кликает вне области диалога
        fireEvent.click(backdrop as HTMLElement)

        // Тогда: диалог закрывается, выход не выполняется
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
        expect(logoutActionMock).not.toHaveBeenCalled()
    })

    it('должен объявлять заголовок и описание диалога для скринридера', () => {
        // Дано/Когда: открыт диалог подтверждения
        render(<LogoutButton />)
        const dialog = openDialog()

        // Тогда: заголовок и описание связаны с диалогом через aria-labelledby/aria-describedby
        const titleId = dialog.getAttribute('aria-labelledby')
        const descriptionId = dialog.getAttribute('aria-describedby')

        expect(titleId).toBeTruthy()
        expect(descriptionId).toBeTruthy()
        expect(document.getElementById(titleId as string)).toHaveTextContent(DIALOG_TITLE)
        expect(document.getElementById(descriptionId as string)).toHaveTextContent(DIALOG_DESCRIPTION)
    })

    it('должен переводить фокус внутрь диалога и возвращать его на кнопку после закрытия', async () => {
        // Дано: кнопка выхода в фокусе
        render(<LogoutButton />)
        const trigger = screen.getByRole('button', { name: 'Выйти' })
        trigger.focus()

        // Когда: пользователь открывает диалог
        fireEvent.click(trigger)
        const dialog = screen.getByRole('alertdialog', { name: DIALOG_TITLE })

        // Тогда: фокус перемещается внутрь диалога
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))

        // Когда: диалог закрывается
        fireEvent.click(within(dialog).getByRole('button', { name: 'Остаться' }))

        // Тогда: фокус возвращается на кнопку, открывшую диалог
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
        await waitFor(() => expect(document.activeElement).toBe(trigger))
    })

    it('должен блокировать кнопки диалога, пока выход выполняется', async () => {
        // Дано: запрос выхода ещё не завершён
        logoutActionMock.mockReturnValue(new Promise(() => {}))
        render(<LogoutButton />)
        const dialog = openDialog()

        // Когда: пользователь подтверждает выход
        fireEvent.click(within(dialog).getByRole('button', { name: 'Выйти' }))

        // Тогда: кнопки диалога блокируются от повторного нажатия
        await waitFor(() => {
            expect(within(dialog).getByRole('button', { name: 'Остаться' })).toBeDisabled()
            expect(within(dialog).getByRole('button', { name: 'Выйти' })).toBeDisabled()
        })
    })
})
