-- Issue #79: фиктивный каталог магазина наград.
-- Тот же набор товаров, что был статическим списком в вёрстке (Issue #64).
-- Идемпотентно: ON CONFLICT DO NOTHING, повторное применение безопасно.

INSERT INTO "MarketplaceItem" ("id", "title", "description", "cost", "isActive", "createdAt", "updatedAt")
VALUES
    ('stickers', 'Стикерпак Study-Buddy', 'Набор стикеров с логотипом сервиса.', 150, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('notebook', 'Блокнот с логотипом', 'Бумажный блокнот в твёрдой обложке.', 300, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('mug', 'Термокружка', 'Термокружка 350 мл с логотипом Study-Buddy.', 500, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('longsleeve', 'Лонгслив Study-Buddy', 'Лонгслив с принтом, размер на выбор.', 800, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('coffee-code', 'Промокод на кофе', 'Промокод на напиток в кофейне-партнёре.', 200, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('coffee-free', 'Бесплатный кофе в столовой', 'Купон на бесплатный кофе в столовой.', 100, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
