'use server'

import { revalidatePath } from 'next/cache'
import { fieldErrorsFromZod, redeemItemSchema, type FieldErrors } from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { generatePromoQrDataUrl } from '@/lib/store/promo-qr'
import { generatePromocode } from '@/lib/store/promocode'

const AUTH_ERROR = 'Требуется авторизация'
const INVALID_REQUEST_ERROR = 'Некорректный запрос'
const ITEM_NOT_FOUND_ERROR = 'Товар не найден'
/** Ошибка баланса — дословно по критерию приёмки Issue #79. */
const INSUFFICIENT_POINTS_ERROR = 'Недостаточно поинтов'
const REDEEM_ERROR = 'Не удалось получить товар. Попробуйте снова.'

/** Сколько раз перегенерировать промокод при крайне редкой коллизии unique. */
const PROMOCODE_ATTEMPTS = 5

/** Полученная награда в виде, безопасном для передачи в UI. */
export interface RedeemResultItem {
    id: string
    itemId: string
    itemTitle: string
    cost: number
    promocode: string
    /** ISO-строка: Server Action не отдаёт `Date` в клиентский компонент. */
    createdAt: string
    /** PNG-картинка QR с промокодом (data URL), сгенерирована на сервере. */
    qrDataUrl: string
}

export type RedeemResult =
    | { ok: true; redemption: RedeemResultItem }
    | { ok: false; formError: string; fieldErrors?: FieldErrors }

/** Сигнал о нехватке поинтов: выбрасывается внутри транзакции, чтобы её откатить. */
class InsufficientPointsError extends Error {}

function isUniqueViolation(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: unknown }).code === 'P2002'
    )
}

/**
 * Получение товара из магазина (Issue #79).
 *
 * Пошагово:
 * 1. Авторизация и валидация входа (`itemId`, `requestId`).
 * 2. Идемпотентность: если награда с таким `requestId` уже создана — возвращаем её
 *    (двойное нажатие не создаёт вторую запись и не списывает поинты дважды).
 * 3. Товар должен существовать и быть активным.
 * 4. В транзакции: атомарное списание поинтов с условием `pointsBalance >= cost`
 *    (защита от гонки с изменением баланса) и создание записи с уникальным промокодом.
 * 5. Промокод уникален в БД; при коллизии транзакция повторяется с новым кодом.
 */
export async function redeemItemAction(input: unknown): Promise<RedeemResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const parsed = redeemItemSchema.safeParse(input)
    if (!parsed.success) {
        return {
            ok: false,
            formError: INVALID_REQUEST_ERROR,
            fieldErrors: fieldErrorsFromZod(parsed.error),
        }
    }

    const { itemId, requestId } = parsed.data

    // Идемпотентность до любых списаний: повторная отправка того же запроса.
    const existing = await prisma.redemption.findUnique({ where: { requestId } })
    if (existing) {
        return { ok: true, redemption: await toResultItem(existing) }
    }

    const item = await prisma.marketplaceItem.findUnique({ where: { id: itemId } })
    if (!item || !item.isActive) {
        return { ok: false, formError: ITEM_NOT_FOUND_ERROR }
    }

    // Быстрая проверка по данным сессии: понятная ошибка без записи.
    if (user.pointsBalance < item.cost) {
        return { ok: false, formError: INSUFFICIENT_POINTS_ERROR }
    }

    for (let attempt = 0; attempt < PROMOCODE_ATTEMPTS; attempt += 1) {
        const promocode = generatePromocode()
        try {
            const redemption = await prisma.$transaction(async (tx) => {
                // Атомарное списание: пройдёт только если баланса хватает прямо сейчас.
                const updated = await tx.user.updateMany({
                    where: { id: user.id, pointsBalance: { gte: item.cost } },
                    data: { pointsBalance: { decrement: item.cost } },
                })
                if (updated.count === 0) {
                    throw new InsufficientPointsError()
                }

                return tx.redemption.create({
                    data: {
                        userId: user.id,
                        itemId: item.id,
                        itemTitle: item.title,
                        cost: item.cost,
                        promocode,
                        requestId,
                    },
                })
            })

            revalidatePath('/store')
            return { ok: true, redemption: await toResultItem(redemption) }
        } catch (error) {
            if (error instanceof InsufficientPointsError) {
                return { ok: false, formError: INSUFFICIENT_POINTS_ERROR }
            }
            if (isUniqueViolation(error)) {
                // Гонка по requestId (параллельное двойное нажатие) — вернём готовую запись.
                const concurrent = await prisma.redemption.findUnique({ where: { requestId } })
                if (concurrent) {
                    return { ok: true, redemption: await toResultItem(concurrent) }
                }
                // Иначе это коллизия промокода — пробуем другой код.
                continue
            }
            return { ok: false, formError: REDEEM_ERROR }
        }
    }

    return { ok: false, formError: REDEEM_ERROR }
}

/** Приводит запись Prisma к форме для UI, добавляя QR-код промокода. */
async function toResultItem(redemption: {
    id: string
    itemId: string
    itemTitle: string
    cost: number
    promocode: string
    createdAt: Date
}): Promise<RedeemResultItem> {
    return {
        id: redemption.id,
        itemId: redemption.itemId,
        itemTitle: redemption.itemTitle,
        cost: redemption.cost,
        promocode: redemption.promocode,
        createdAt: redemption.createdAt.toISOString(),
        qrDataUrl: await generatePromoQrDataUrl(redemption.promocode),
    }
}
