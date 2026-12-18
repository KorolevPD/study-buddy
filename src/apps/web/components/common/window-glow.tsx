import { cn } from '@workspace/ui/lib/utils'

/**
 * Мягкое лаймовое свечение позади окна (Issue #67).
 *
 * В светлой теме градиент ярче (`bg-primary/30`), иначе лаймовое свечение
 * сливается с белым фоном; в тёмной теме сохраняется прежняя интенсивность
 * (`bg-primary/15`). Эталон — блок «Каталог» (`StoreCatalog`).
 */
export const WINDOW_GLOW_CLASS =
    'pointer-events-none absolute -inset-2 rounded-[2.25rem] bg-primary/30 blur-2xl dark:bg-primary/15'

/**
 * Тонкая лаймовая обводка окна, оформленная так же, как у блока «Каталог»:
 * граница `border-primary/30` и внешнее кольцо `ring-primary/10`.
 *
 * `relative` оставляет поверхность позиционированной, чтобы она рисовалась
 * поверх свечения-соседа (оба элемента с `z-index: auto` — порядок по DOM).
 */
export const WINDOW_SURFACE_CLASS = 'relative border border-primary/30 ring-1 ring-primary/10'

/** Декоративный слой свечения позади окна. Вне потока, не перехватывает клики. */
export function WindowGlow({ className }: { className?: string }) {
    return (
        <div
            aria-hidden="true"
            data-testid="window-glow"
            className={cn(WINDOW_GLOW_CLASS, className)}
        />
    )
}
