'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@workspace/ui/components/alert-dialog'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Badge } from '@workspace/ui/components/badge'
import { Button } from '@workspace/ui/components/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@workspace/ui/components/dialog'
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@workspace/ui/components/empty'
import {
    InputGroup,
    InputGroupAddon,
    InputGroupButton,
    InputGroupInput,
} from '@workspace/ui/components/input-group'
import { cn } from '@workspace/ui/lib/utils'
import { insufficientPointsMessage } from '@workspace/lib'

import { markRedemptionReceivedAction, redeemItemAction } from '@/actions/store'
import { WINDOW_SURFACE_CLASS, WindowGlow } from '../common/window-glow'

/** Товар каталога магазина. */
export interface StoreProduct {
    id: string
    title: string
    description: string | null
    cost: number
    /** Имя файла изображения из `public` (например, `coffee.png`); null — заглушка. */
    image: string | null
}

/** Статус получения награды (Issue #92). */
export type StoreRedemptionStatus = 'PENDING' | 'RECEIVED'

/** Полученная награда для раздела «Полученные товары». */
export interface StoreRedemption {
    id: string
    itemTitle: string
    cost: number
    promocode: string
    status: StoreRedemptionStatus
    /** Дата получения, уже отформатированная на сервере (без рассинхрона гидрации). */
    createdAtLabel: string
    /** Дата фактической выдачи, если товар уже получен. */
    receivedAtLabel: string | null
    /** PNG-картинка QR с промокодом (data URL). */
    qrDataUrl: string
}

interface StoreCatalogProps {
    pointsBalance: number
    items: StoreProduct[]
    redemptions: StoreRedemption[]
}

/** Отображаемый статус выдачи награды. */
const STATUS_LABELS: Record<StoreRedemptionStatus, string> = {
    PENDING: 'Ожидает получения',
    RECEIVED: 'Получен',
}

/** Промокод, показанный в диалоге. */
interface ShownPromo {
    id: string
    title: string
    cost: number
    promocode: string
    status: StoreRedemptionStatus
    qrDataUrl: string
}

/**
 * Уникальный ключ попытки получения. Один ключ на открытие диалога подтверждения:
 * повторная отправка (двойное нажатие) не создаёт вторую награду (Issue #79).
 */
function newRequestId(): string {
    const cryptoObj = globalThis.crypto
    if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
        return cryptoObj.randomUUID()
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/** Плейсхолдер изображения товара, если у товара нет картинки. */
function StoreImagePlaceholderIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            data-testid="store-image-placeholder"
            className="size-10"
        >
            <rect x="3" y="4" width="18" height="16" rx="3" strokeWidth={1.5} className="stroke-current" />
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

/** Иконка пустого раздела полученных товаров. */
function StoreReceiptIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-6">
            <path
                d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-current"
            />
            <path d="M9 8h6M9 12h6" strokeWidth={1.5} strokeLinecap="round" className="stroke-current" />
        </svg>
    )
}

/**
 * Магазин наград (Issue #79, #92): каталог товаров и раздел «Полученные товары».
 *
 * Оба раздела живут в одном окне: кнопка в шапке переключает каталог и список
 * полученных товаров без смены маршрута. Корзины нет: у каждого товара кнопка
 * «Получить». При нехватке поинтов кнопка неактивна и рядом показана причина с
 * недостающей суммой. Подтверждение открывает диалог с названием, стоимостью и
 * балансом, после подтверждения — диалог с промокодом в виде QR-кода и копируемого
 * текста. Каждой покупке соответствует свой QR-код со статусом «Ожидает получения»
 * / «Получен», который можно отметить простым механизмом без интерфейса сотрудника.
 */
export function StoreCatalog({ pointsBalance, items, redemptions }: StoreCatalogProps) {
    const router = useRouter()
    const [view, setView] = useState<'catalog' | 'received'>('catalog')
    const [confirmItem, setConfirmItem] = useState<StoreProduct | null>(null)
    const [isRedeeming, setIsRedeeming] = useState(false)
    const [formError, setFormError] = useState<string>()
    const [promo, setPromo] = useState<ShownPromo | null>(null)
    const [promoError, setPromoError] = useState<string>()
    const [isMarking, setIsMarking] = useState(false)
    const [copied, setCopied] = useState(false)
    const requestIdRef = useRef<string | null>(null)

    function openConfirm(item: StoreProduct) {
        requestIdRef.current = newRequestId()
        setFormError(undefined)
        setConfirmItem(item)
    }

    function closeConfirm() {
        if (isRedeeming) return
        setConfirmItem(null)
        setFormError(undefined)
    }

    async function handleConfirm() {
        if (!confirmItem) return
        const requestId = requestIdRef.current ?? newRequestId()
        setIsRedeeming(true)
        setFormError(undefined)

        const result = await redeemItemAction({ itemId: confirmItem.id, requestId })
        setIsRedeeming(false)

        if (!result.ok) {
            setFormError(result.formError)
            return
        }

        setConfirmItem(null)
        setCopied(false)
        setPromoError(undefined)
        setPromo({
            id: result.redemption.id,
            title: result.redemption.itemTitle,
            cost: result.redemption.cost,
            promocode: result.redemption.promocode,
            status: result.redemption.status,
            qrDataUrl: result.redemption.qrDataUrl,
        })
        // Обновляем серверные данные: баланс и раздел полученных товаров.
        router.refresh()
    }

    function showRedemptionQr(redemption: StoreRedemption) {
        setCopied(false)
        setPromoError(undefined)
        setPromo({
            id: redemption.id,
            title: redemption.itemTitle,
            cost: redemption.cost,
            promocode: redemption.promocode,
            status: redemption.status,
            qrDataUrl: redemption.qrDataUrl,
        })
    }

    async function handleCopy() {
        if (!promo) return
        try {
            await navigator.clipboard.writeText(promo.promocode)
            setCopied(true)
        } catch {
            // Буфер обмена недоступен: промокод остаётся выделяемым вручную.
        }
    }

    async function handleMarkReceived() {
        if (!promo || promo.status === 'RECEIVED') return
        setIsMarking(true)
        setPromoError(undefined)

        const result = await markRedemptionReceivedAction({ redemptionId: promo.id })
        setIsMarking(false)

        if (!result.ok) {
            setPromoError(result.formError)
            return
        }

        setPromo({ ...promo, status: 'RECEIVED' })
        router.refresh()
    }

    return (
        <div className="relative w-full">
            <WindowGlow />

            <div className="relative flex flex-col gap-6">
                <section
                    aria-labelledby="store-heading"
                    data-testid="store-catalog"
                    className={cn(
                        WINDOW_SURFACE_CLASS,
                        'flex w-full flex-col gap-5 rounded-[1.75rem] bg-card p-4 sm:p-6'
                    )}
                >
                    {/*
                     * Шапка раздела (Issue #100): кнопка переключения слева, заголовок —
                     * строго по центру карточки. На узких экранах шапка складывается в
                     * колонку, чтобы кнопка не наезжала на заголовок и вёрстка не ломалась.
                     * Заголовок набран тем же шрифтом разделов, что и в остальном сайте
                     * (font-heading), в обычном регистре и без избыточного межбуквенного
                     * интервала.
                     */}
                    <header
                        data-testid="store-catalog-header"
                        className="flex flex-col gap-3 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center"
                    >
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                                setView((current) =>
                                    current === 'catalog' ? 'received' : 'catalog'
                                )
                            }
                            className="self-start sm:col-start-1 sm:justify-self-start"
                        >
                            {view === 'catalog' ? 'Полученные товары' : 'В каталог'}
                        </Button>
                        <h2
                            id="store-heading"
                            className="min-w-0 break-words text-center font-heading text-lg font-semibold tracking-tight text-foreground sm:col-start-2"
                        >
                            {view === 'catalog' ? 'Каталог' : 'Полученные товары'}
                        </h2>
                    </header>

                    {view === 'catalog' ? (
                        <div data-testid="store-catalog-view" className="flex flex-col gap-5">
                            <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted px-4 py-3">
                                <span className="text-sm text-muted-foreground">Ваш баланс</span>
                                <span
                                    data-testid="store-points-balance"
                                    className="font-heading text-lg font-semibold text-primary-foreground tabular-nums dark:text-primary"
                                >
                                    {pointsBalance} поинтов
                                </span>
                            </div>

                            <ul
                                data-testid="store-catalog-grid"
                                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
                            >
                                {items.map((item) => {
                                    const affordable = pointsBalance >= item.cost
                                    const hintId = `store-hint-${item.id}`
                                    return (
                                        <li key={item.id} className="flex">
                                            <article className="flex h-full w-full flex-col gap-3 rounded-2xl border border-border/60 bg-muted p-3 transition-transform duration-200 ease-out hover:scale-[1.02] focus-within:scale-[1.02] motion-reduce:transition-none motion-reduce:hover:scale-100">
                                                <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-card text-muted-foreground">
                                                    {item.image ? (
                                                        <Image
                                                            src={`/${item.image}`}
                                                            alt={item.title}
                                                            fill
                                                            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                                                            className="object-cover"
                                                        />
                                                    ) : (
                                                        <StoreImagePlaceholderIcon />
                                                    )}
                                                </div>
                                                <h3 className="font-medium text-foreground">
                                                    {item.title}
                                                </h3>
                                                <p className="font-semibold text-primary-foreground tabular-nums dark:text-primary">
                                                    {item.cost} поинтов
                                                </p>
                                                {!affordable ? (
                                                    <p
                                                        id={hintId}
                                                        data-testid={`store-insufficient-${item.id}`}
                                                        className="text-xs font-medium text-destructive"
                                                    >
                                                        {insufficientPointsMessage(
                                                            item.cost - pointsBalance
                                                        )}
                                                    </p>
                                                ) : null}
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={!affordable}
                                                    aria-describedby={!affordable ? hintId : undefined}
                                                    onClick={() => openConfirm(item)}
                                                    className="mt-auto w-full"
                                                >
                                                    Получить
                                                </Button>
                                            </article>
                                        </li>
                                    )
                                })}
                            </ul>
                        </div>
                    ) : (
                        <div data-testid="store-received-view" className="flex flex-col gap-4">
                            {redemptions.length === 0 ? (
                                <Empty data-testid="store-received-empty">
                                    <EmptyHeader>
                                        <EmptyMedia variant="icon">
                                            <StoreReceiptIcon />
                                        </EmptyMedia>
                                        <EmptyTitle>Пока ничего не получено</EmptyTitle>
                                        <EmptyDescription>
                                            Получите товар из каталога — он появится здесь вместе с
                                            QR-кодом.
                                        </EmptyDescription>
                                    </EmptyHeader>
                                </Empty>
                            ) : (
                                <ul className="flex flex-col gap-3">
                                    {redemptions.map((redemption) => (
                                        <li
                                            key={redemption.id}
                                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted p-3"
                                        >
                                            <div className="flex min-w-0 flex-col gap-1">
                                                <span className="font-medium text-foreground">
                                                    {redemption.itemTitle}
                                                </span>
                                                <span className="text-sm text-muted-foreground">
                                                    {redemption.createdAtLabel} ·{' '}
                                                    {redemption.cost} поинтов
                                                </span>
                                                <Badge
                                                    variant={
                                                        redemption.status === 'RECEIVED'
                                                            ? 'secondary'
                                                            : 'outline'
                                                    }
                                                    data-testid={`store-status-${redemption.id}`}
                                                    className="self-start"
                                                >
                                                    {STATUS_LABELS[redemption.status]}
                                                </Badge>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => showRedemptionQr(redemption)}
                                            >
                                                Показать QR
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </section>
            </div>

            <AlertDialog
                open={confirmItem !== null}
                onOpenChange={(nextOpen) => {
                    if (!nextOpen) closeConfirm()
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Получить товар?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirmItem
                                ? `«${confirmItem.title}» за ${confirmItem.cost} поинтов.`
                                : null}
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <p className="text-sm text-muted-foreground">
                        Ваш баланс:{' '}
                        <span
                            data-testid="store-confirm-balance"
                            className="font-medium text-foreground tabular-nums"
                        >
                            {pointsBalance} поинтов
                        </span>
                    </p>

                    {formError ? (
                        <Alert variant="destructive" className="border-destructive/30 bg-destructive/10">
                            <AlertDescription>{formError}</AlertDescription>
                        </Alert>
                    ) : null}

                    <AlertDialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={isRedeeming}
                            onClick={closeConfirm}
                        >
                            Отмена
                        </Button>
                        <Button type="button" disabled={isRedeeming} onClick={handleConfirm}>
                            {isRedeeming ? 'Получение…' : 'Получить'}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Dialog
                open={promo !== null}
                onOpenChange={(nextOpen) => {
                    if (!nextOpen) setPromo(null)
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Ваш промокод</DialogTitle>
                        <DialogDescription>
                            Покажите QR-код или скопируйте промокод — он сохранён в «Полученных
                            товарах».
                        </DialogDescription>
                    </DialogHeader>

                    {promo ? (
                        <div className="flex flex-col items-center gap-4">
                            <div className="rounded-xl bg-white p-3">
                                <img
                                    src={promo.qrDataUrl}
                                    alt={`QR-код промокода ${promo.promocode}`}
                                    width={208}
                                    height={208}
                                    className="size-52"
                                />
                            </div>
                            <InputGroup className="w-full">
                                <InputGroupInput
                                    readOnly
                                    value={promo.promocode}
                                    aria-label="Промокод"
                                    className="text-center font-mono tracking-[0.3em]"
                                />
                                <InputGroupAddon align="inline-end">
                                    <InputGroupButton type="button" size="sm" onClick={handleCopy}>
                                        {copied ? 'Скопировано' : 'Скопировать'}
                                    </InputGroupButton>
                                </InputGroupAddon>
                            </InputGroup>
                            <div className="flex flex-col items-center gap-2">
                                <p className="text-sm text-muted-foreground">
                                    {promo.title} · {promo.cost} поинтов
                                </p>
                                <Badge
                                    variant={
                                        promo.status === 'RECEIVED' ? 'secondary' : 'outline'
                                    }
                                    data-testid="store-promo-status"
                                >
                                    {STATUS_LABELS[promo.status]}
                                </Badge>
                            </div>

                            {promoError ? (
                                <Alert
                                    variant="destructive"
                                    className="border-destructive/30 bg-destructive/10"
                                >
                                    <AlertDescription>{promoError}</AlertDescription>
                                </Alert>
                            ) : null}

                            {promo.status === 'PENDING' ? (
                                <Button
                                    type="button"
                                    disabled={isMarking}
                                    onClick={handleMarkReceived}
                                    className="w-full"
                                >
                                    {isMarking ? 'Отмечаем…' : 'Отметить как получен'}
                                </Button>
                            ) : null}
                        </div>
                    ) : null}

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setPromo(null)}>
                            Закрыть
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
