/* eslint-disable @next/next/no-img-element */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const {
    getCurrentUserMock,
    redirectMock,
    loginActionMock,
    registerActionMock,
    demoLoginActionMock,
} = vi.hoisted(() => ({
    getCurrentUserMock: vi.fn(),
    redirectMock: vi.fn(),
    loginActionMock: vi.fn(),
    registerActionMock: vi.fn(),
    demoLoginActionMock: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ getCurrentUser: getCurrentUserMock }))
vi.mock('next/navigation', () => ({
    redirect: redirectMock,
    useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/actions/auth', () => ({
    loginAction: loginActionMock,
    registerAction: registerActionMock,
    demoLoginAction: demoLoginActionMock,
}))
vi.mock('@/components/theme-toggle', () => ({
    ThemeToggle: () => <button type="button" aria-label="Тема оформления" />,
}))
vi.mock('next/image', () => ({
    default: ({
        src,
        alt,
        className,
    }: {
        src: string
        alt: string
        className?: string
    }) => <img src={src} alt={alt} className={className} />,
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
    it('должен показывать логотип Study-Buddy и маскот', async () => {
        // Дано/Когда: гость открывает корневой маршрут
        render(await renderPage())

        // Тогда: вместо текстового названия в заголовке показан логотип,
        // а рядом остаётся маскот из публичной папки
        const heading = screen.getByRole('heading', { name: 'Study-Buddy' })
        const logo = screen.getByAltText('Study-Buddy')
        expect(heading).toContainElement(logo)
        expect(logo).toHaveAttribute('src', '/study-buddy-logo-2.png')
        expect(heading.textContent).toBe('')
        expect(screen.getByAltText('Маскот Study-Buddy')).toHaveAttribute(
            'src',
            '/study-buddy-mascot.png'
        )
    })

    it('должен увеличивать логотип на десктопе и сохранять пропорции', async () => {
        // Дано/Когда: гость открыл страницу авторизации
        render(await renderPage())

        // Тогда: логотип занимает доступную ширину, сохраняет пропорции
        // и не обрезается; на десктопе ширина доведена до max-w-md
        const logo = screen.getByAltText('Study-Buddy')
        expect(logo).toHaveClass('h-auto', 'w-full', 'object-contain')
        expect(logo).not.toHaveClass('object-cover')
        expect(logo).not.toHaveClass('h-full')
        expect(screen.getByRole('heading', { name: 'Study-Buddy' })).toHaveClass(
            'lg:max-w-md'
        )
    })

    it('должен немного увеличивать маскота без искажения пропорций', async () => {
        // Дано/Когда: гость открыл страницу авторизации
        render(await renderPage())

        // Тогда: на мобильном и sm размер прежний, на десктопе маскот
        // примерно в 2 раза крупнее, пропорции сохранены
        const mascot = screen.getByAltText('Маскот Study-Buddy')
        expect(mascot).toHaveClass('object-contain')
        expect(mascot).not.toHaveClass('object-cover')
        expect(mascot).not.toHaveClass('border')
        expect(mascot).not.toHaveClass('ring-1')
        expect(mascot.className).not.toMatch(/\brounded-/)
        expect(mascot).toHaveClass('w-48', 'sm:w-56', 'lg:w-[28rem]', 'h-auto')
        expect(mascot).toHaveClass(
            'animate-auth-float',
            'motion-reduce:animate-none'
        )
    })

    it('должен растягивать левую композицию на высоту карточки на десктопе', async () => {
        // Дано/Когда: гость открыл страницу авторизации на десктопе
        const { container } = render(await renderPage())
        const section = container.querySelector('section')

        // Тогда: сетка выравнивает колонки по высоте, секция сохраняет высоту
        // карточки, а элементы идут сверху вниз без центрирования группы
        expect(section?.parentElement).toHaveClass('lg:items-stretch')
        expect(section).toHaveClass(
            'lg:h-full',
            'lg:justify-start',
            'lg:items-start',
            'lg:gap-0'
        )
    })

    it('должен выравнивать края логотипа и описания на десктопе', async () => {
        // Дано/Когда: гость открыл страницу авторизации на десктопе
        render(await renderPage())

        // Тогда: логотип и описание имеют одинаковую ширину max-w-md,
        // поэтому их левый и правый края совпадают
        const heading = screen.getByRole('heading', { name: 'Study-Buddy' })
        const description = screen.getByText(
            'Календарь заданий, общий прогресс и ИИ-помощник — учитесь вместе, не теряя мотивации.'
        )
        expect(heading).toHaveClass('w-full', 'lg:max-w-md')
        expect(description).toHaveClass('w-full', 'max-w-md')
    })

    it('должен сокращать промежутки между элементами на десктопе', async () => {
        // Дано/Когда: гость открыл страницу авторизации на десктопе
        render(await renderPage())

        // Тогда: у секции нет растянутых промежутков, а прозрачные поля
        // логотипа подтянуты отрицательными отступами
        const heading = screen.getByRole('heading', { name: 'Study-Buddy' })
        expect(heading).toHaveClass('lg:-my-8')
    })

    it('должен сохранять текст описания под логотипом', async () => {
        // Дано/Когда: гость открыл страницу авторизации
        render(await renderPage())

        // Тогда: описание осталось дословно прежним
        expect(
            screen.getByText(
                'Календарь заданий, общий прогресс и ИИ-помощник — учитесь вместе, не теряя мотивации.'
            )
        ).toBeInTheDocument()
    })

    it('должен сохранять пиксельные искры вокруг маскота', async () => {
        // Дано/Когда: гость открыл страницу авторизации
        render(await renderPage())

        // Тогда: вокруг маскота есть анимированные искры, скрытые от скринридеров
        const mascot = screen.getByAltText('Маскот Study-Buddy')
        const sparks = mascot.parentElement?.querySelectorAll(
            '.animate-auth-spark'
        )
        expect(sparks?.length).toBeGreaterThan(0)
        sparks?.forEach((spark) => {
            expect(spark).toHaveAttribute('aria-hidden', 'true')
            expect(spark).toHaveClass('pointer-events-none')
        })
    })

    it('должен скрывать фоновую декорацию от скринридеров и кликов', async () => {
        // Дано/Когда: гость открыл страницу авторизации
        render(await renderPage())

        // Тогда: слой фона помечен aria-hidden, не перехватывает клики
        // и расположен в DOM раньше контента (под ним)
        const decoration = screen.getByTestId('auth-background')
        expect(decoration).toHaveAttribute('aria-hidden', 'true')
        expect(decoration).toHaveClass('pointer-events-none')

        // На фоне есть пиксельные квадраты из лаймовой палитры
        const pixels = decoration.querySelectorAll('span')
        expect(pixels.length).toBeGreaterThan(0)
        pixels.forEach((pixel) => {
            expect(pixel).toHaveAttribute('aria-hidden', 'true')
            expect(pixel.className).toMatch(/primary/)
        })

        // Декоративный слой идёт до вкладок формы в разметке
        const form = screen.getByRole('tablist')
        expect(
            decoration.compareDocumentPosition(form) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy()
    })

    it('должен оформлять карточку формой общим лаймовым свечением и рамкой', async () => {
        // Дано/Когда: гость открыл страницу авторизации
        const { container } = render(await renderPage())

        // Тогда: позади карточки есть общее свечение, а сама карточка
        // использует лаймовую рамку и кольцо вместо серого ring по умолчанию
        expect(screen.getByTestId('window-glow')).toBeInTheDocument()
        const card = container.querySelector('[data-slot="card"]')
        expect(card).toHaveClass(
            'relative',
            'border-primary/30',
            'ring-primary/10'
        )
        expect(card).not.toHaveClass('ring-foreground/10')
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

    it('должен показывать кнопку «Демо» неавторизованному посетителю', async () => {
        // Дано/Когда: неавторизованный посетитель открывает /
        render(await renderPage())

        // Тогда: на панели авторизации видна кнопка «Демо»
        expect(
            screen.getByRole('button', { name: 'Демо' })
        ).toBeInTheDocument()
        expect(redirectMock).not.toHaveBeenCalled()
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
