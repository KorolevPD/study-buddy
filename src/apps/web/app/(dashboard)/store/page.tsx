import { formatDateLabel, toIsoDate } from '@workspace/lib'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { generatePromoQrDataUrl } from '@/lib/store/promo-qr'
import { StoreCatalog } from '@/components/store/store-catalog'

/** Заголовок вкладки: «Магазин». */
export const metadata = { title: 'Магазин' }

/**
 * Страница магазина: каталог товаров за поинты и история полученных наград.
 *
 * Каталог — фиксированный набор активных `MarketplaceItem` (админ-интерфейса нет),
 * история — `Redemption` текущего пользователя. Баланс поинтов берётся из данных
 * пользователя, поэтому совпадает со страницей профиля. Для каждой полученной
 * награды QR-код промокода собирается на сервере (Issue #79), а статус выдачи
 * (ожидает получения / получен) хранится в БД (Issue #92).
 */
export default async function StorePage() {
    const user = await requireUser('/store')

    const [items, redemptions] = await Promise.all([
        prisma.marketplaceItem.findMany({
            where: { isActive: true },
            orderBy: { cost: 'asc' },
            select: { id: true, title: true, description: true, cost: true, image: true },
        }),
        prisma.redemption.findMany({
            where: { userId: user.id },
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                itemTitle: true,
                cost: true,
                promocode: true,
                status: true,
                receivedAt: true,
                createdAt: true,
            },
        }),
    ])

    const history = await Promise.all(
        redemptions.map(async (redemption) => ({
            id: redemption.id,
            itemTitle: redemption.itemTitle,
            cost: redemption.cost,
            promocode: redemption.promocode,
            status: redemption.status,
            createdAtLabel: formatDateLabel(toIsoDate(redemption.createdAt)),
            receivedAtLabel: redemption.receivedAt
                ? formatDateLabel(toIsoDate(redemption.receivedAt))
                : null,
            qrDataUrl: await generatePromoQrDataUrl(redemption.promocode),
        }))
    )

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">
                    Магазин
                </h1>
                <p className="text-muted-foreground">
                    Обменяйте накопленные поинты на награды и мерч.
                </p>
            </div>

            <StoreCatalog
                pointsBalance={user.pointsBalance}
                items={items}
                redemptions={history}
            />
        </div>
    )
}
