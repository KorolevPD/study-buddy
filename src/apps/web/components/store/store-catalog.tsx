import { buttonVariants } from '@workspace/ui/components/button'
import { cn } from '@workspace/ui/lib/utils'

import { WINDOW_SURFACE_CLASS, WindowGlow } from '../common/window-glow'

/**
 * Товар-заглушка каталога магазина.
 *
 * Реальной модели данных нет (см. Issue #64): это статический список для
 * демонстрации вёрстки каталога без корзины, заказов и списания поинтов.
 */
interface StoreProduct {
    id: string
    name: string
    points: number
}

/** Шесть заглушек товаров — ровно столько требует сетка каталога. */
const STORE_PRODUCTS: readonly StoreProduct[] = [
    { id: 'stickers', name: 'Стикерпак Study-Buddy', points: 150 },
    { id: 'notebook', name: 'Блокнот с логотипом', points: 300 },
    { id: 'mug', name: 'Термокружка', points: 500 },
    { id: 'longsleeve', name: 'Лонгслив Study-Buddy', points: 800 },
    { id: 'coffee-code', name: 'Промокод на кофе', points: 200 },
    { id: 'coffee-free', name: 'Бесплатный кофе в столовой', points: 100 },
]

/**
 * Декоративная иконка меню каталога: три горизонтальные линии.
 * Прокручивается скринридером как декоративная — клик ничего не делает.
 */
function StoreMenuIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            data-testid="store-menu-icon"
            className="size-6 text-foreground"
        >
            <path
                d="M4 7h16M4 12h16M4 17h16"
                strokeWidth={1.75}
                strokeLinecap="round"
                className="stroke-current"
            />
        </svg>
    )
}

/**
 * Декоративная иконка корзины каталога в лаймовом акценте (`text-primary`).
 * Клик ничего не делает — реальная корзина не входит в задачу.
 */
function StoreCartIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            data-testid="store-cart-icon"
            className="size-6 text-primary"
        >
            <path
                d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.7a1 1 0 0 0 1-.8L20 7H6"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-current"
            />
            <circle cx="9.5" cy="19.5" r="1.3" strokeWidth={1.75} className="stroke-current" />
            <circle cx="17" cy="19.5" r="1.3" strokeWidth={1.75} className="stroke-current" />
        </svg>
    )
}

/** Плейсхолдер изображения товара: картинка-заглушка вместо реального фото. */
function StoreImagePlaceholderIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            data-testid="store-image-placeholder"
            className="size-10"
        >
            <rect
                x="3"
                y="4"
                width="18"
                height="16"
                rx="3"
                strokeWidth={1.5}
                className="stroke-current"
            />
            <circle cx="8.5" cy="9" r="1.5" strokeWidth={1.5} className="stroke-current" />
            <path
                d="m4 18 4.5-4.5 3.5 3.5 2.5-2.5L20 18"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-current"
            />
        </svg>
    )
}

/**
 * Каталог магазина: контейнер с мягким лаймовым свечением, шапкой
 * «КАТАЛОГ» и сеткой из шести карточек-заглушек.
 *
 * Каталог следует активной теме (Issue #67): в светлой теме фон окна белый,
 * текст чёрный, карточки и строка баланса — серые, лаймовые тексты —
 * контрастные (`--primary-foreground`); в тёмной теме каталог тёмный.
 * Принудительный класс `dark` с контейнера убран, цвета берутся из токенов.
 * Функционал корзины намеренно отсутствует.
 */
export function StoreCatalog({ pointsBalance }: { pointsBalance: number }) {
    return (
        <div className="relative w-full">
            {/* Мягкое лаймовое свечение позади контейнера (как на других страницах). */}
            <WindowGlow />

            <section
                aria-labelledby="store-catalog-heading"
                data-testid="store-catalog"
                className={cn(
                    WINDOW_SURFACE_CLASS,
                    'flex w-full flex-col gap-5 rounded-[1.75rem] bg-card p-4 sm:p-6'
                )}
            >
                <header className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
                    <StoreMenuIcon />
                    <h2
                        id="store-catalog-heading"
                        className="text-center font-heading text-lg font-semibold tracking-[0.35em] text-foreground"
                    >
                        КАТАЛОГ
                    </h2>
                    <StoreCartIcon />
                </header>

                <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted px-4 py-3">
                    <span className="text-sm text-muted-foreground">Ваш баланс</span>
                    <span
                        data-testid="store-points-balance"
                        className="font-heading text-lg font-semibold text-primary-foreground tabular-nums dark:text-primary"
                    >
                        {pointsBalance} поинтов
                    </span>
                </div>

                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {STORE_PRODUCTS.map((product) => (
                        <li key={product.id} className="flex">
                            <article className="flex h-full w-full flex-col gap-3 rounded-2xl border border-border/60 bg-muted p-3 transition-transform duration-200 ease-out hover:scale-[1.02] focus-within:scale-[1.02] motion-reduce:transition-none motion-reduce:hover:scale-100">
                                <div
                                    aria-hidden="true"
                                    className="flex aspect-[4/3] items-center justify-center rounded-xl bg-card text-muted-foreground"
                                >
                                    <StoreImagePlaceholderIcon />
                                </div>
                                <h3 className="font-medium text-foreground">{product.name}</h3>
                                <p className="font-semibold text-primary-foreground tabular-nums dark:text-primary">
                                    {product.points} поинтов
                                </p>
                                <button
                                    type="button"
                                    className={cn(
                                        buttonVariants({ variant: 'default', size: 'sm' }),
                                        'mt-auto w-full'
                                    )}
                                >
                                    Добавить в корзину
                                </button>
                            </article>
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    )
}
