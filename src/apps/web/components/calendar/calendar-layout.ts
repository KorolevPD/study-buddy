import { addDays, calculateTaskPriority, type CalendarTask } from '@workspace/lib'

/** Новый период задачи после перетаскивания за тело. */
export interface TaskDateRange {
    startDate: string
    endDate: string
}

/**
 * Сколько задач показывать прямо в ячейке дня на десктопе.
 * Если задач больше, остаются только самые ранние по дедлайну, а снизу
 * выводится `+N` с количеством скрытых задач.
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
 * Единое правило порядка задач в календаре: приоритет по убыванию (10 → 1),
 * при равном приоритете — название по алфавиту в русской локали, затем `id`.
 *
 * Приоритет пересчитывается от текущей даты (`calculateTaskPriority`), поэтому
 * порядок зависит от «сегодня» и меняется день ото дня. Дата начала на порядок
 * не влияет. Явный tie-breaker по `id` нужен, чтобы при полном совпадении
 * приоритета и названия порядок не зависел от исходного массива.
 */
export function compareTasksByPriority(
    a: CalendarTask,
    b: CalendarTask,
    todayIso: string
): number {
    const byPriority =
        calculateTaskPriority(b.startDate, b.endDate, todayIso) -
        calculateTaskPriority(a.startDate, a.endDate, todayIso)
    if (byPriority !== 0) return byPriority

    const byTitle = a.title.localeCompare(b.title, 'ru')
    if (byTitle !== 0) return byTitle

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/**
 * Задачи переполненного дня для показа в ячейке: сначала с самым ранним
 * дедлайном (`endDate`), при равенстве — в обычном порядке приоритета.
 */
export function getOverflowPreviewTasks(
    tasks: readonly CalendarTask[],
    todayIso: string,
    limit: number = MAX_VISIBLE_DAY_TASKS
): CalendarTask[] {
    return [...tasks]
        .sort(
            (a, b) =>
                a.endDate.localeCompare(b.endDate) ||
                compareTasksByPriority(a, b, todayIso)
        )
        .slice(0, limit)
}

/** Скрытые задачи по дням недели: день → id задач, не рисуемых в этой ячейке. */
export type HiddenTasksByDay = ReadonlyMap<string, ReadonlySet<string>>

/**
 * Раскладывает задачи недели по дорожкам (lanes) так, чтобы пересекающиеся
 * по дням отрезки не накладывались друг на друга. Задача, выходящая за границы
 * недели, обрезается по её краю.
 *
 * Порядок дорожек сверху вниз — тот же, что и порядок задач в списках:
 * сначала более приоритетные, при равенстве — по названию. Раскладка жадно
 * кладёт отрезок в первую свободную дорожку, поэтому из двух пересекающихся
 * отрезков более приоритетный всегда оказывается выше.
 */
export function layoutWeek(
    week: readonly string[],
    tasks: readonly CalendarTask[],
    todayIso: string,
    hiddenTasksByDay: HiddenTasksByDay = new Map()
): WeekLayout {
    if (week.length === 0) return { segments: [], laneCount: 0 }

    const weekStart = week[0]
    const weekEnd = week[week.length - 1]
    if (!weekStart || !weekEnd) return { segments: [], laneCount: 0 }

    const candidates = tasks
        .filter((task) => task.startDate <= weekEnd && task.endDate >= weekStart)
        .sort((a, b) => compareTasksByPriority(a, b, todayIso))
        .flatMap((task) => {
            const fullStartCol =
                task.startDate < weekStart ? 0 : week.indexOf(task.startDate)
            const fullEndCol =
                task.endDate > weekEnd ? week.length - 1 : week.indexOf(task.endDate)
            if (fullStartCol < 0 || fullEndCol < 0 || fullStartCol > fullEndCol) return []

            // В переполненной ячейке показываются только самые ранние по
            // дедлайну задачи. Остальные пересекающие её задачи разрезаются
            // и не рисуются в этой ячейке, но остаются на соседних днях.
            const runs: Array<{ startCol: number; endCol: number }> = []
            let runStart: number | null = null
            for (let col = fullStartCol; col <= fullEndCol; col += 1) {
                const day = week[col]
                const hidden =
                    day !== undefined && (hiddenTasksByDay.get(day)?.has(task.id) ?? false)
                if (!hidden) {
                    if (runStart === null) runStart = col
                } else if (runStart !== null) {
                    runs.push({ startCol: runStart, endCol: col - 1 })
                    runStart = null
                }
            }
            if (runStart !== null) {
                runs.push({ startCol: runStart, endCol: fullEndCol })
            }

            return runs.map((run) => ({
                task,
                startCol: run.startCol,
                endCol: run.endCol,
                continuesBefore: task.startDate < weekStart || run.startCol > fullStartCol,
                continuesAfter: task.endDate > weekEnd || run.endCol < fullEndCol,
            }))
        })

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
 * Задачи, пересекающиеся с указанным днём, в порядке календаря:
 * сначала по приоритету (10 → 1), при равенстве — по названию.
 */
export function getTasksForDay(
    tasks: readonly CalendarTask[],
    iso: string,
    todayIso: string
): CalendarTask[] {
    return tasks
        .filter((task) => task.startDate <= iso && task.endDate >= iso)
        .sort((a, b) => compareTasksByPriority(a, b, todayIso))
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
