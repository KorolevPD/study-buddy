/**
 * Товар-заглушка каталога магазина.
 *
 * Реальной модели данных нет (см. Issue #64): это статический список для
 * демонстрации вёрстки каталога без корзины, заказов и списания поинтов.
 * Список также используется ИИ-оценкой поинтов задания как ориентир стоимости
 * (Issue #81).
 */
export interface StoreProduct {
    id: string
    name: string
    points: number
}

/** Шесть заглушек товаров — ровно столько требует сетка каталога. */
export const STORE_PRODUCTS: readonly StoreProduct[] = [
    { id: 'stickers', name: 'Стикерпак Study-Buddy', points: 150 },
    { id: 'notebook', name: 'Блокнот с логотипом', points: 300 },
    { id: 'mug', name: 'Термокружка', points: 500 },
    { id: 'longsleeve', name: 'Лонгслив Study-Buddy', points: 800 },
    { id: 'coffee-code', name: 'Промокод на кофе', points: 200 },
    { id: 'coffee-free', name: 'Бесплатный кофе в столовой', points: 100 },
]
