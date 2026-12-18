/**
 * Каталог магазина наград как ориентир стоимости.
 *
 * Источник истины для цен — таблица `MarketplaceItem` (Issue #79, #92): этот
 * список синхронизирован с миграцией каталога и используется ИИ-оценкой поинтов
 * задания как ориентир стоимости (Issue #81). Названия, цены и идентификаторы
 * совпадают с каталогом магазина.
 */
export interface StoreProduct {
    id: string
    name: string
    points: number
}

/** Шесть товаров каталога — ровно столько требует сетка магазина (Issue #92). */
export const STORE_PRODUCTS: readonly StoreProduct[] = [
    { id: 'coffee-free', name: 'Бесплатный кофе в столовой', points: 100 },
    { id: 'stickers', name: 'Стикерпак Study-Buddy', points: 150 },
    { id: 'keychain', name: 'Брелок', points: 250 },
    { id: 'notebook', name: 'Блокнот с логотипом', points: 350 },
    { id: 'mug', name: 'Термокружка', points: 500 },
    { id: 'longsleeve', name: 'Лонгслив Study-Buddy', points: 800 },
]
