import { addDays, compareIsoDates, type CalendarTask } from '@workspace/lib'

/** Новый период задачи после перетаскивания за тело. */
export interface TaskDateRange {
    startDate: string
    endDate: string
}

/**
 * Сколько задач показывать прямо в ячейке дня на десктопе.
 * Если задач больше, вместо списка выводится компактный счётчик.
 */
export const MAX_VISIBLE_DAY_TASKS = 3

/**
 * Сдвигает задачу целиком на `deltaDays` дней, сохраняя длительность.
 * Используется при перетаскивании задачи за тело.
 */
export function moveTaskDates(
    startDate: string,
    endDate: string,
    deltaDays: number
): TaskDateRange {
    return {
        startDate: addDays(startDate, deltaDays),
        endDate: addDays(endDate, deltaDays),
    }
}

/**
 * Меняет только дату начала (растягивание за левый край).
 * Дата начала не может уйти позже даты окончания.
 */
export function resizeTaskStartDate(
    startDate: string,
    endDate: string,
    newStartDate: string
): TaskDateRange {
    return {
        startDate: newStartDate > endDate ? endDate : newStartDate,
        endDate,
    }
}

/**
 * Меняет только дату окончания (растягивание за правый край).
 * Дата окончания не может уйти раньше даты начала.
 */
export function resizeTaskEndDate(
    startDate: string,
    endDate: string,
    newEndDate: string
): TaskDateRange {
    return {
        startDate,
        endDate: newEndDate < startDate ? startDate : newEndDate,
    }
}

/**
 * Задачи, пересекающиеся с указанным днём, в стабильном порядке:
 * сначала по дате начала, затем по названию.
 */
export function getTasksForDay(
    tasks: readonly CalendarTask[],
    iso: string
): CalendarTask[] {
    return tasks
        .filter((task) => task.startDate <= iso && task.endDate >= iso)
        .sort(
            (a, b) =>
                compareIsoDates(a.startDate, b.startDate) ||
                a.title.localeCompare(b.title, 'ru')
        )
}

/** Склонение счётчика задач: «1 задача», «4 задачи», «5 задач». */
export function formatTaskCount(count: number): string {
    const mod10 = count % 10
    const mod100 = count % 100

    let word = 'задач'
    if (mod10 === 1 && mod100 !== 11) {
        word = 'задача'
    } else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
        word = 'задачи'
    }

    return `${count} ${word}`
}
