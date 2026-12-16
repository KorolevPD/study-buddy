import type { TaskPriorityColor } from '@workspace/lib'

/**
 * Единая палитра цветов приоритета задачи.
 *
 * Выражена через семантические токены: красный — `destructive`,
 * жёлтый — `chart-1`, зелёный — `primary`. Используется и в календаре
 * (отрезки задач и точки), и на дашборде (полоски приоритета), чтобы цвета
 * не разъезжались между экранами.
 */

/**
 * Цвет отрезка задачи в сетке календаря (фон, рамка, текст).
 *
 * Зелёный (низкий приоритет) текст в светлой теме — контрастный
 * `--primary-foreground` (тёмно-зелёный, как текст на выделении «сегодня»),
 * иначе светлый `--primary` сливается с белым фоном; в тёмной теме остаётся
 * прежний лаймовый `--primary` (Issue #67).
 */
export const PRIORITY_SEGMENT_TONE: Record<TaskPriorityColor, string> = {
    red: 'border-destructive/40 bg-destructive/15 text-destructive',
    yellow: 'border-chart-1/60 bg-chart-1/20 text-foreground',
    green: 'border-primary/20 bg-primary/10 text-primary-foreground dark:text-primary',
}

/** Сплошной цвет индикатора приоритета: точка в списке или полоска на дашборде. */
export const PRIORITY_SOLID_TONE: Record<TaskPriorityColor, string> = {
    red: 'bg-destructive',
    yellow: 'bg-chart-1',
    green: 'bg-primary',
}

/**
 * Невизуальная подпись приоритета для скринридеров.
 * Приоритет не передаётся только цветом: строки задач содержат эту подпись.
 */
export const PRIORITY_SR_LABEL: Record<TaskPriorityColor, string> = {
    red: 'высокий приоритет',
    yellow: 'средний приоритет',
    green: 'низкий приоритет',
}
