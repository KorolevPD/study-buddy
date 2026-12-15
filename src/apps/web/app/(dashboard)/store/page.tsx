import { requireUser } from '@/lib/auth'
import { StoreCatalog } from '@/components/store/store-catalog'

/**
 * Страница магазина: каталог товаров за поинты.
 *
 * Только UI и заглушки (Issue #64). Баланс поинтов берётся из данных
 * пользователя, поэтому совпадает со страницей профиля.
 */
export default async function StorePage() {
    const user = await requireUser('/store')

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

            <StoreCatalog pointsBalance={user.pointsBalance} />
        </div>
    )
}
