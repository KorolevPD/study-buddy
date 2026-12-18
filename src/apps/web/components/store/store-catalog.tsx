'use client'

import { useRef, useState } from 'react'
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

import { redeemItemAction } from '@/actions/store'
import { WINDOW_SURFACE_CLASS, WindowGlow } from '../common/window-glow'

/** Товар каталога магазина. */
export interface StoreProduct {
    id: string
    title: string
    description: string | null
    cost: number
}

/** Полученная награда для блока истории. */
export interface StoreRedemption {
    id: string
    itemTitle: string
    cost: number
    promocode: string
    /** Дата получения, уже отформатированная на сервере (без рассинхрона гидрации). */
    createdAtLabel: string
    /** PNG-картинка QR с промокодом (data URL). */
    qrDataUrl: string
}

interface StoreCatalogProps {
    pointsBalance: number
    items: StoreProduct[]
    redemptions: StoreRedemption[]
}

/** Промокод, показанный в диалоге. */
interface ShownPromo {
    title: string
    cost: number
    promocode: string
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

/** Декоративная иконка меню каталога: три горизонтальные линии. */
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

/** Плейсхолдер изображения товара. */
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

/** Иконка пустой истории полученных товаров. */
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
 * Магазин наград (Issue #79): каталог товаров и блок «Полученные товары».
 *
 * Корзины нет: вместо «Добавить в корзину» у каждого товара кнопка «Получить».
 * При нехватке поинтов кнопка неактивна и рядом показана причина. Подтверждение
 * открывает диалог с названием и стоимостью, после подтверждения — диалог
 * с промокодом в виде QR-кода и копируемого текста. История полученных товаров
 * остаётся внизу страницы и позволяет снова открыть QR.
 */
export function StoreCatalog({ pointsBalance, items, redemptions }: StoreCatalogProps) {
    const router = useRouter()
    const [confirmItem, setConfirmItem] = useState<StoreProduct | null>(null)
    const [isRedeeming, setIsRedeeming] = useState(false)
    const [formError, setFormError] = useState<string>()
    const [promo, setPromo] = useState<ShownPromo | null>(null)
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
        setPromo({
            title: result.redemption.itemTitle,
            cost: result.redemption.cost,
            promocode: result.redemption.promocode,
            qrDataUrl: result.redemption.qrDataUrl,
        })
        // Обновляем серверные данные: баланс и история полученных товаров.
        router.refresh()
    }

    function showHistoryQr(redemption: StoreRedemption) {
        setCopied(false)
        setPromo({
            title: redemption.itemTitle,
            cost: redemption.cost,
            promocode: redemption.promocode,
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

    return (
        <div className="relative w-full">
            <WindowGlow />

            <div className="relative flex flex-col gap-6">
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
                        <span aria-hidden="true" className="size-6" />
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
                        {items.map((item) => {
                            const affordable = pointsBalance >= item.cost
                            const hintId = `store-hint-${item.id}`
                            return (
                                <li key={item.id} className="flex">
                                    <article className="flex h-full w-full flex-col gap-3 rounded-2xl border border-border/60 bg-muted p-3 transition-transform duration-200 ease-out hover:scale-[1.02] focus-within:scale-[1.02] motion-reduce:transition-none motion-reduce:hover:scale-100">
                                        <div
                                            aria-hidden="true"
                                            className="flex aspect-[4/3] items-center justify-center rounded-xl bg-card text-muted-foreground"
                                        >
                                            <StoreImagePlaceholderIcon />
                                        </div>
                                        <h3 className="font-medium text-foreground">{item.title}</h3>
                                        <p className="font-semibold text-primary-foreground tabular-nums dark:text-primary">
                                            {item.cost} поинтов
                                        </p>
                                        {!affordable ? (
                                            <p
                                                id={hintId}
                                                data-testid={`store-insufficient-${item.id}`}
                                                className="text-xs font-medium text-destructive"
                                            >
                                                Недостаточно поинтов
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
                </section>

                <section
                    aria-labelledby="store-history-heading"
                    data-testid="store-history"
                    className={cn(
                        WINDOW_SURFACE_CLASS,
                        'flex w-full flex-col gap-4 rounded-[1.75rem] bg-card p-4 sm:p-6'
                    )}
                >
                    <h2
                        id="store-history-heading"
                        className="font-heading text-lg font-semibold tracking-[0.35em] text-foreground"
                    >
                        ПОЛУЧЕННЫЕ ТОВАРЫ
                    </h2>

                    {redemptions.length === 0 ? (
                        <Empty data-testid="store-history-empty">
                            <EmptyHeader>
                                <EmptyMedia variant="icon">
                                    <StoreReceiptIcon />
                                </EmptyMedia>
                                <EmptyTitle>Пока ничего не получено</EmptyTitle>
                                <EmptyDescription>
                                    Получите товар из каталога — он появится здесь вместе с промокодом.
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
                                    <div className="flex min-w-0 flex-col">
                                        <span className="font-medium text-foreground">
                                            {redemption.itemTitle}
                                        </span>
                                        <span className="text-sm text-muted-foreground">
                                            {redemption.createdAtLabel} · {redemption.cost} поинтов
                                        </span>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => showHistoryQr(redemption)}
                                    >
                                        Показать QR
                                    </Button>
                                </li>
                            ))}
                        </ul>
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
                            Покажите QR-код или скопируйте промокод — он сохранён в «Полученных товарах».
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
                            <p className="text-sm text-muted-foreground">
                                {promo.title} · {promo.cost} поинтов
                            </p>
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
