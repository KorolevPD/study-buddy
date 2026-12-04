/**
 * Утилиты календаря. Календарная дата — строка `YYYY-MM-DD`.
 * Все вычисления над датами выполняются в UTC, чтобы не зависеть от часового пояса
 * сервера и клиента. «Сегодня» вычисляется отдельно из локального времени.
 */

export const CALENDAR_WEEKS = 6
export const DAYS_IN_WEEK = 7

export const WEEKDAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const

const MONTH_NAMES = [
    'Январь',
    'Февраль',
    'Март',
    'Апрель',
    'Май',
    'Июнь',
    'Июль',
    'Август',
    'Сентябрь',
    'Октябрь',
    'Ноябрь',
    'Декабрь',
] as const

const MONTH_NAMES_GENITIVE = [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
] as const

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export function pad2(value: number): string {
    return String(value).padStart(2, '0')
}

/** Дата из UTC-компонентов в строку `YYYY-MM-DD`. */
export function toIsoDate(date: Date): string {
    return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

/** Локальная календарная дата (например, «сегодня» для пользователя) в `YYYY-MM-DD`. */
export function toLocalIsoDate(date: Date): string {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** Разбирает календарную дату в `Date` на UTC-полночь. */
export function parseIsoDate(iso: string): Date {
    return new Date(`${iso}T00:00:00.000Z`)
}

/** Проверяет, что строка — существующая календарная дата в формате `YYYY-MM-DD`. */
export function isValidIsoDate(value: unknown): value is string {
    if (typeof value !== 'string') return false
    const match = ISO_DATE_PATTERN.exec(value)
    if (!match) return false
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    if (month < 1 || month > 12 || day < 1 || day > 31) return false
    const date = new Date(Date.UTC(year, month - 1, day))
    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    )
}

/** Прибавляет (или вычитает) дни к календарной дате. */
export function addDays(iso: string, days: number): string {
    const date = parseIsoDate(iso)
    date.setUTCDate(date.getUTCDate() + days)
    return toIsoDate(date)
}

/** Сравнивает две календарные даты: отрицательное, если `a` раньше `b`. */
export function compareIsoDates(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0
}

const MS_PER_DAY = 24 * 60 * 60 * 1000

/**
 * Разница в днях между двумя календарными датами: `a - b`.
 * Положительное значение, если `a` позже `b`.
 */
export function daysBetween(a: string, b: string): number {
    return Math.round((parseIsoDate(a).getTime() - parseIsoDate(b).getTime()) / MS_PER_DAY)
}

/** Уровень приоритета задачи для окрашивания. */
export type TaskPriorityColor = 'red' | 'yellow' | 'green'

/**
 * Приоритет задачи от 1 до 10 — производное значение от текущей даты.
 * Формула:
 * - срок уже прошёл (`today > endDate`) — 10;
 * - задача ещё не началась (`today < startDate`) — 1;
 * - однодневная задача, день которой совпадает с сегодня — 10;
 * - иначе `round(day_index / total_days * 10)`, где `total_days = end - start + 1`,
 *   `day_index = today - start + 1`; если результат 0, приоритет равен 1.
 */
export function calculateTaskPriority(
    startDate: string,
    endDate: string,
    todayIso: string
): number {
    if (todayIso > endDate) return 10
    if (todayIso < startDate) return 1
    if (startDate === endDate) return 10

    const totalDays = daysBetween(endDate, startDate) + 1
    const dayIndex = daysBetween(todayIso, startDate) + 1
    const raw = Math.round((dayIndex / totalDays) * 10)
    return raw === 0 ? 1 : raw
}

/** Цвет задачи по приоритету: `>=7` красный, `3..6` жёлтый, `<=2` зелёный. */
export function getTaskPriorityColor(priority: number): TaskPriorityColor {
    if (priority >= 7) return 'red'
    if (priority >= 3) return 'yellow'
    return 'green'
}

/** Приоритет вместе с цветом — удобно для отрисовки сегмента задачи. */
export interface TaskPriority {
    priority: number
    color: TaskPriorityColor
}

/** Считает приоритет и цвет задачи от текущей даты. */
export function getTaskPriority(
    startDate: string,
    endDate: string,
    todayIso: string
): TaskPriority {
    const priority = calculateTaskPriority(startDate, endDate, todayIso)
    return { priority, color: getTaskPriorityColor(priority) }
}

/** Принадлежит ли дата указанному месяцу (месяц 0–11). */
export function isDateInMonth(iso: string, year: number, monthIndex: number): boolean {
    const date = parseIsoDate(iso)
    return date.getUTCFullYear() === year && date.getUTCMonth() === monthIndex
}

export interface MonthGrid {
    /** Первый видимый день сетки (понедельник). */
    startIso: string
    /** Последний видимый день сетки (воскресенье). */
    endIso: string
    /** Шесть недель по семь календарных дат. */
    weeks: string[][]
}

/**
 * Строит сетку месяца: 6 недель с понедельника по воскресенье.
 * Крайние дни соседних месяцев входят в видимую сетку.
 */
export function getMonthGrid(year: number, monthIndex: number): MonthGrid {
    const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1))
    // 0 — воскресенье, поэтому сдвигаем так, чтобы 0 было понедельником.
    const offsetFromMonday = (firstOfMonth.getUTCDay() + 6) % 7
    const gridStart = new Date(firstOfMonth)
    gridStart.setUTCDate(firstOfMonth.getUTCDate() - offsetFromMonday)

    const startIso = toIsoDate(gridStart)
    const weeks: string[][] = []
    let cursor = startIso
    for (let week = 0; week < CALENDAR_WEEKS; week += 1) {
        const days: string[] = []
        for (let day = 0; day < DAYS_IN_WEEK; day += 1) {
            days.push(cursor)
            cursor = addDays(cursor, 1)
        }
        weeks.push(days)
    }

    return {
        startIso,
        endIso: addDays(startIso, CALENDAR_WEEKS * DAYS_IN_WEEK - 1),
        weeks,
    }
}

/** Заголовок месяца по-русски: «Декабрь 2026». */
export function formatMonthTitle(year: number, monthIndex: number): string {
    return `${MONTH_NAMES[monthIndex]} ${year}`
}

/** Подпись одной даты: «4 декабря 2026». */
export function formatDateLabel(iso: string): string {
    const date = parseIsoDate(iso)
    return `${date.getUTCDate()} ${MONTH_NAMES_GENITIVE[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

/** Подпись периода: одна дата либо диапазон через тире. */
export function formatDateRangeLabel(startIso: string, endIso: string): string {
    if (startIso === endIso) return formatDateLabel(startIso)
    return `${formatDateLabel(startIso)} — ${formatDateLabel(endIso)}`
}

/** Номер дня месяца для календарной даты. */
export function getDayOfMonth(iso: string): number {
    return parseIsoDate(iso).getUTCDate()
}

/** Месяц (0–11) и год календарной даты. */
export function getMonthOfIsoDate(iso: string): { year: number; monthIndex: number } {
    const date = parseIsoDate(iso)
    return { year: date.getUTCFullYear(), monthIndex: date.getUTCMonth() }
}
