import {
    addDays,
    compareIsoDates,
    parseIsoDate,
    type CalendarTask,
} from '@workspace/lib'

/** Сколько ближайших задач показывать в блоке «Ближайшие задачи». */
export const UPCOMING_TASKS_LIMIT = 5

/** Числа для трёх карточек статистики. */
export interface DashboardStats {
    /** Всего задач пользователя. */
    total: number
    /** Задачи, чей период включает сегодня. */
    today: number
    /** Задачи, у которых срок (`endDate`) уже прошёл. */
    overdue: number
}

/** Принадлежит ли сегодняшний день периоду задачи (`startDate <= today <= endDate`). */
export function isTaskActiveOnDay(task: CalendarTask, iso: string): boolean {
    return task.startDate <= iso && task.endDate >= iso
}

/**
 * Статистика дашборда по текущим правилам проекта.
 *
 * Допущения (в модели `Task` пока нет статуса выполнения):
 * - «Всего задач» — все задачи пользователя;
 * - «На сегодня» — задачи, чей период включает сегодня;
 * - «Просрочено» — задачи, у которых `endDate` раньше сегодня.
 */
export function getDashboardStats(
    tasks: readonly CalendarTask[],
    todayIso: string
): DashboardStats {
    let today = 0
    let overdue = 0

    for (const task of tasks) {
        if (isTaskActiveOnDay(task, todayIso)) today += 1
        if (task.endDate < todayIso) overdue += 1
    }

    return { total: tasks.length, today, overdue }
}

/**
 * До пяти ближайших задач, отсортированных по сроку (`endDate`) по возрастанию.
 *
 * Просроченные задачи (`endDate < today`) не попадают в список.
 * Из-за отсутствия статуса в модели все задачи считаются невыполненными.
 */
export function getUpcomingTasks(
    tasks: readonly CalendarTask[],
    todayIso: string,
    limit: number = UPCOMING_TASKS_LIMIT
): CalendarTask[] {
    return [...tasks]
        .filter((task) => task.endDate >= todayIso)
        .sort(
            (a, b) =>
                compareIsoDates(a.endDate, b.endDate) ||
                compareIsoDates(a.startDate, b.startDate) ||
                a.title.localeCompare(b.title, 'ru')
        )
        .slice(0, Math.max(0, limit))
}

/**
 * Семь календарных дат текущей недели (Пн–Вс), содержащей `todayIso`.
 * «Сегодня» берётся в локальной дате пользователя.
 */
export function getCurrentWeekDays(todayIso: string): string[] {
    // getUTCDay(): 0 — воскресенье, поэтому сдвигаем так, чтобы 0 был понедельником.
    const offsetFromMonday = (parseIsoDate(todayIso).getUTCDay() + 6) % 7
    const monday = addDays(todayIso, -offsetFromMonday)

    return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

/** Пара «дата — количество задач» для ячейки полосы недели. */
export interface WeekDayCount {
    iso: string
    count: number
}

/** Считает количество задач на каждый день недели (задача учитывается в каждый день периода). */
export function getWeekDayCounts(
    tasks: readonly CalendarTask[],
    days: readonly string[]
): WeekDayCount[] {
    // Счётчику нужен только факт пересечения с днём, поэтому порядок задач
    // календаря (по приоритету) здесь не применяется.
    return days.map((iso) => ({
        iso,
        count: tasks.filter((task) => isTaskActiveOnDay(task, iso)).length,
    }))
}
