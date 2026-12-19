import { z } from 'zod'

/**
 * Получение товара из магазина (Issue #79).
 *
 * `itemId` — идентификатор товара каталога. `requestId` — ключ идемпотентности,
 * который клиент генерирует один раз на попытку подтверждения: повторная отправка
 * того же ключа (например, двойное нажатие) не создаёт вторую запись.
 */
export const redeemItemSchema = z.object({
    itemId: z.string().trim().min(1, 'Не выбран товар'),
    requestId: z.string().trim().min(1, 'Отсутствует идентификатор запроса'),
})

export type RedeemItemInput = z.infer<typeof redeemItemSchema>

/**
 * Отметка полученной награды как выданной (Issue #92).
 *
 * `redemptionId` — идентификатор конкретной покупки. Простой механизм смены
 * статуса «Ожидает получения» → «Получен» без отдельного интерфейса сотрудника.
 */
export const markRedemptionReceivedSchema = z.object({
    redemptionId: z.string().trim().min(1, 'Не выбрана награда'),
})

export type MarkRedemptionReceivedInput = z.infer<typeof markRedemptionReceivedSchema>
