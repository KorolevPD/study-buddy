import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'

import { StoreCatalog } from './store-catalog'

describe('Каталог магазина', () => {
    it('должен показывать заголовок «КАТАЛОГ» между иконкой меню и иконкой корзины', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={150} />)

        // Тогда: по центру шапки — заголовок «КАТАЛОГ» белыми заглавными буквами
        const heading = screen.getByRole('heading', { name: 'КАТАЛОГ' })
        expect(heading).toBeInTheDocument()
        expect(heading).toHaveClass('text-foreground')

        // Тогда: слева — декоративная иконка меню, справа — лаймовая иконка корзины
        expect(screen.getByTestId('store-menu-icon')).toBeInTheDocument()
        expect(screen.getByTestId('store-cart-icon')).toHaveClass('text-primary')
    })

    it('должен оформлять контейнер каталога как тёмную панель с лаймовой обводкой и свечением', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={0} />)

        // Тогда: контейнер тёмный, скруглён, с лаймовой обводкой и лаймовым свечением
        const container = screen.getByTestId('store-catalog')
        expect(container).toHaveClass('dark')
        expect(container).toHaveClass('rounded-[1.75rem]')
        expect(container).toHaveClass('border-primary/30')
        expect(container).toHaveClass('ring-primary/10')
    })

    it('должен отображать ровно 6 карточек товаров-заглушек', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={0} />)

        // Тогда: в каталоге ровно шесть карточек
        expect(screen.getAllByRole('listitem')).toHaveLength(6)
    })

    it('должен показывать в каждой карточке заглушку изображения, название, поинты и кнопку', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={0} />)

        // Тогда: у каждой карточки есть все четыре обязательных элемента
        const cards = screen.getAllByRole('listitem')
        for (const card of cards) {
            expect(within(card).getByTestId('store-image-placeholder')).toBeInTheDocument()
            expect(within(card).getByRole('heading')).toBeInTheDocument()
            expect(within(card).getByText(/\d+ поинтов/)).toBeInTheDocument()
            expect(
                within(card).getByRole('button', { name: 'Добавить в корзину' })
            ).toBeInTheDocument()
        }
    })

    it('должен раскладывать сетку в одну колонку на мобильном и в три на десктопе', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={0} />)

        // Тогда: одна колонка по умолчанию, три — на широком экране без горизонтальной прокрутки
        const grid = screen.getAllByRole('list')[0]
        expect(grid).toHaveClass('grid-cols-1')
        expect(grid).toHaveClass('lg:grid-cols-3')
    })

    it('должен плавно и слегка увеличивать карточку при наведении', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={0} />)

        // Тогда: карточка увеличивается с плавным переходом, уважая reduced-motion
        const card = screen.getAllByRole('listitem')[0]?.querySelector('article')
        expect(card).not.toBeNull()
        expect(card).toHaveClass('hover:scale-[1.02]')
        expect(card).toHaveClass('transition-transform')
        expect(card).toHaveClass('motion-reduce:hover:scale-100')
    })

    it('должен отображать текущий баланс поинтов пользователя', () => {
        // Дано: у пользователя 1234 поинта
        // Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={1234} />)

        // Тогда: на странице показан этот баланс
        expect(screen.getByTestId('store-points-balance')).toHaveTextContent('1234 поинтов')
    })

    it('должен ничего не делать при нажатии на декоративные иконки меню и корзины', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={0} />)

        // Тогда: иконки декоративные для скринридера и не являются интерактивными элементами
        const menu = screen.getByTestId('store-menu-icon')
        const cart = screen.getByTestId('store-cart-icon')
        expect(menu).toHaveAttribute('aria-hidden', 'true')
        expect(cart).toHaveAttribute('aria-hidden', 'true')

        // Тогда: нажатие на них не бросает ошибок и ничего не открывает
        expect(() => fireEvent.click(menu)).not.toThrow()
        expect(() => fireEvent.click(cart)).not.toThrow()
    })

    it('должен не ломаться и не менять данные при нажатии «Добавить в корзину»', () => {
        // Дано/Когда: открыт каталог магазина
        render(<StoreCatalog pointsBalance={0} />)

        // Тогда: клик по кнопке не бросает ошибок, карточки остаются на месте
        const [firstButton] = screen.getAllByRole('button', { name: 'Добавить в корзину' })
        if (!firstButton) throw new Error('Ожидалась кнопка «Добавить в корзину»')
        expect(() => fireEvent.click(firstButton)).not.toThrow()
        expect(screen.getAllByRole('listitem')).toHaveLength(6)
    })
})
