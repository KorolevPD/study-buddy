import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

const { routerReplaceMock, routerRefreshMock, demoLoginActionMock } =
    vi.hoisted(() => ({
        routerReplaceMock: vi.fn(),
        routerRefreshMock: vi.fn(),
        demoLoginActionMock: vi.fn(),
    }))

vi.mock('next/navigation', () => ({
    useRouter: () => ({
        replace: routerReplaceMock,
        refresh: routerRefreshMock,
    }),
}))
vi.mock('@/actions/auth', () => ({
    loginAction: vi.fn().mockResolvedValue({ ok: false }),
    registerAction: vi.fn().mockResolvedValue({ ok: false }),
    demoLoginAction: demoLoginActionMock,
}))

import { AuthTabs } from './auth-tabs'

type ResizeCallback = ConstructorParameters<typeof ResizeObserver>[0]

let resizeCallbacks: ResizeCallback[] = []
let layoutHeight = 480

class ResizeObserverMock {
    constructor(callback: ResizeCallback) {
        resizeCallbacks.push(callback)
    }

    observe() {}

    unobserve() {}

    disconnect() {}
}

/**
 * Вручную запускает колбэки нашего компонента (у них нет аргументов).
 * Base UI тоже может создавать ResizeObserver — их колбэки не трогаем.
 */
function triggerResize() {
    act(() => {
        for (const callback of resizeCallbacks) {
            if (callback.length === 0) {
                callback([], {} as ResizeObserver)
            }
        }
    })
}

const originalOffsetHeight = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'offsetHeight'
)

function getPanelWrapper() {
    const tablist = screen.getByRole('tablist')
    return tablist.nextElementSibling as HTMLElement
}

beforeEach(() => {
    vi.clearAllMocks()
    layoutHeight = 480
    resizeCallbacks = []
    vi.stubGlobal('ResizeObserver', ResizeObserverMock)

    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
        configurable: true,
        get: () => layoutHeight,
    })

    // Имитируем карточку, уменьшенную входящей анимацией `scale(0.98)`:
    // `getBoundingClientRect()` отдаёт визуально заниженную высоту.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: 100,
        bottom: layoutHeight * 0.98,
        width: 100,
        height: layoutHeight * 0.98,
        toJSON: () => ({}),
    } as DOMRect)
})

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()

    if (originalOffsetHeight) {
        Object.defineProperty(
            HTMLElement.prototype,
            'offsetHeight',
            originalOffsetHeight
        )
    } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'offsetHeight')
    }
})

describe('Панель вкладок авторизации', () => {
    it('должен брать высоту из layout, а не из масштабированного rect', () => {
        // Дано: карточка сжата анимацией scale(0.98)
        // Когда: панель измерила содержимое
        render(<AuthTabs next="/" />)

        // Тогда: высота панели — реальная layout-высота 480px, а не 470.4px
        expect(getPanelWrapper().style.minHeight).toBe('480px')
    })

    it('должен сохранять полную высоту панели после переключения вкладок', () => {
        // Дано: открыта вкладка «Войти»
        render(<AuthTabs next="/" />)

        // Когда: пользователь переключается на «Зарегистрироваться»
        fireEvent.click(
            screen.getByRole('tab', { name: 'Зарегистрироваться' })
        )
        layoutHeight = 560
        triggerResize()

        // Тогда: панель выросла под контент регистрации
        expect(getPanelWrapper().style.minHeight).toBe('560px')

        // Когда: пользователь возвращается на «Войти»
        fireEvent.click(screen.getByRole('tab', { name: 'Войти' }))
        layoutHeight = 480
        triggerResize()

        // Тогда: высота снова соответствует входу, кнопка видна целиком
        expect(getPanelWrapper().style.minHeight).toBe('480px')
        expect(screen.getByRole('button', { name: 'Войти' })).toBeVisible()
    })
})

describe('Кнопка «Демо»', () => {
    it('должна быть видна на обеих вкладках «Войти» и «Зарегистрироваться»', () => {
        // Дано/Когда: гость открыл панель авторизации
        render(<AuthTabs next="/" />)

        // Тогда: кнопка «Демо» видна на вкладке входа
        const demoButton = screen.getByRole('button', { name: 'Демо' })
        expect(demoButton).toBeVisible()

        // Когда: переключились на регистрацию
        fireEvent.click(
            screen.getByRole('tab', { name: 'Зарегистрироваться' })
        )

        // Тогда: кнопка «Демо» остаётся на месте и видна
        expect(screen.getByRole('button', { name: 'Демо' })).toBe(
            demoButton
        )
        expect(demoButton).toBeVisible()
    })

    it('должна открывать сессию и вести на /dashboard при успешном демо-входе', async () => {
        // Дано: Server Action успешно создаёт/находит демо-пользователя
        demoLoginActionMock.mockResolvedValue({
            ok: true,
            redirectTo: '/dashboard',
        })
        render(<AuthTabs next="/" />)

        // Когда: посетитель нажимает «Демо»
        fireEvent.click(screen.getByRole('button', { name: 'Демо' }))

        // Тогда: выполняется переход на /dashboard и обновление данных
        await waitFor(() =>
            expect(routerReplaceMock).toHaveBeenCalledWith('/dashboard')
        )
        expect(routerRefreshMock).toHaveBeenCalled()
    })

    it('должна блокироваться во время запроса и не отправлять повторный запрос', async () => {
        // Дано: запрос демо-входа ещё не завершён
        let resolveDemo!: (value: { ok: true; redirectTo: string }) => void
        demoLoginActionMock.mockReturnValue(
            new Promise((resolve) => {
                resolveDemo = resolve
            })
        )
        render(<AuthTabs next="/" />)
        const demoButton = screen.getByRole('button', { name: 'Демо' })

        // Когда: посетитель дважды быстро кликает по кнопке
        fireEvent.click(demoButton)
        fireEvent.click(demoButton)

        // Тогда: кнопка заблокирована, запрос отправлен один раз
        expect(demoButton).toBeDisabled()
        expect(demoLoginActionMock).toHaveBeenCalledTimes(1)

        resolveDemo({ ok: true, redirectTo: '/dashboard' })
        await waitFor(() =>
            expect(routerReplaceMock).toHaveBeenCalledWith('/dashboard')
        )
    })

    it('должна показывать текст ошибки рядом с панелью и снова становиться активной', async () => {
        // Дано: демо-email занят обычным аккаунтом
        demoLoginActionMock.mockResolvedValue({
            ok: false,
            formError: 'Демо-вход недоступен: email демо-аккаунта занят другим пользователем',
        })
        render(<AuthTabs next="/" />)
        const demoButton = screen.getByRole('button', { name: 'Демо' })

        // Когда: посетитель нажимает «Демо»
        fireEvent.click(demoButton)

        // Тогда: рядом с панелью видна ошибка, кнопка снова активна
        await waitFor(() =>
            expect(screen.getByRole('alert')).toHaveTextContent(
                'Демо-вход недоступен: email демо-аккаунта занят другим пользователем'
            )
        )
        expect(demoButton).not.toBeDisabled()
        expect(routerReplaceMock).not.toHaveBeenCalled()
    })

    it('должна разблокироваться и показывать ошибку при сбое запроса', async () => {
        // Дано: Server Action завершился исключением
        demoLoginActionMock.mockRejectedValue(new Error('network'))
        render(<AuthTabs next="/" />)
        const demoButton = screen.getByRole('button', { name: 'Демо' })

        // Когда: посетитель нажимает «Демо»
        fireEvent.click(demoButton)

        // Тогда: показывается понятная ошибка, кнопка снова активна
        await waitFor(() =>
            expect(screen.getByRole('alert')).toHaveTextContent(
                /Не удалось войти в демо-аккаунт/
            )
        )
        expect(demoButton).not.toBeDisabled()
    })
})
