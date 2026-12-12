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

/** Непрерывный отрезок задачи внутри одной недели календаря. */
export interface WeekSegment {
    task: CalendarTask
    /** Индекс колонки начала (0 — понедельник). */
    startCol: number
    /** Индекс колонки окончания (6 — воскресенье), включительно. */
    endCol: number
    /** Задача началась раньше этой недели — левый край не скругляем. */
    continuesBefore: boolean
    /** Задача заканчивается позже этой недели — правый край не скругляем. */
    continuesAfter: boolean
    /** Вертикальная полоса, чтобы отрезки не перекрывались. */
    lane: number
}

export interface WeekLayout {
    segments: WeekSegment[]
    laneCount: number
}

/**
 * Раскладывает задачи недели по дорожкам (lanes) так, чтобы пересекающиеся
 * по дням отрезки не накладывались друг на друга. Задача, выходящая за границы
 * недели, обрезается по её краю.
 */
export function layoutWeek(week: readonly string[], tasks: readonly CalendarTask[]): WeekLayout {
    if (week.length === 0) return { segments: [], laneCount: 0 }

    const weekStart = week[0]
    const weekEnd = week[week.length - 1]
    if (!weekStart || !weekEnd) return { segments: [], laneCount: 0 }

    const candidates = tasks
        .filter((task) => task.startDate <= weekEnd && task.endDate >= weekStart)
        .map((task) => {
            const startCol = task.startDate < weekStart ? 0 : week.indexOf(task.startDate)
            const endCol = task.endDate > weekEnd ? week.length - 1 : week.indexOf(task.endDate)
            return {
                task,
                startCol,
                endCol,
                continuesBefore: task.startDate < weekStart,
                continuesAfter: task.endDate > weekEnd,
            }
        })
        .filter(
            (segment) =>
                segment.startCol >= 0 && segment.endCol >= 0 && segment.startCol <= segment.endCol
        )
        .sort(
            (a, b) =>
                a.startCol - b.startCol ||
                b.endCol - a.endCol ||
                a.task.title.localeCompare(b.task.title, 'ru')
        )

    const laneEnds: number[] = []
    const segments: WeekSegment[] = candidates.map((segment) => {
        let lane = laneEnds.findIndex((endCol) => endCol < segment.startCol)
        if (lane === -1) {
            lane = laneEnds.length
            laneEnds.push(segment.endCol)
        } else {
            laneEnds[lane] = segment.endCol
        }
        return { ...segment, lane }
    })

    return { segments, laneCount: laneEnds.length }
}

/**
 * Задачи, пересекающиеся с указанным днём, в стабильном порядке:
 * сначала по дате начала, затем по названию.
 */
export function getTasksForDay(tasks: readonly CalendarTask[], iso: string): CalendarTask[] {
    return tasks
        .filter((task) => task.startDate <= iso && task.endDate >= iso)
        .sort(
            (a, b) =>
                compareIsoDates(a.startDate, b.startDate) || a.title.localeCompare(b.title, 'ru')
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
