import { parseIsoDate, toIsoDate, type CalendarTask } from '@workspace/lib'
import { prisma } from '@/lib/prisma'

/** Минимальный набор полей задачи, который нужен календарю. */
interface TaskRecord {
    id: string
    title: string
    description: string | null
    startDate: Date
    endDate: Date
}

/** Приводит запись Prisma к сериализуемому виду с календарными датами. */
export function toCalendarTask(task: TaskRecord): CalendarTask {
    return {
        id: task.id,
        title: task.title,
        description: task.description,
        startDate: toIsoDate(task.startDate),
        endDate: toIsoDate(task.endDate),
    }
}

/**
 * Задачи пользователя, пересекающиеся с диапазоном дат.
 * Чужие задачи не возвращаются: фильтр по `userId` обязателен.
 */
export async function listTasksForUser(
    userId: string,
    startIso: string,
    endIso: string
): Promise<CalendarTask[]> {
    const tasks = await prisma.task.findMany({
        where: {
            userId,
            startDate: { lte: parseIsoDate(endIso) },
            endDate: { gte: parseIsoDate(startIso) },
        },
        orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
    })

    return tasks.map(toCalendarTask)
}

/**
 * Все задачи пользователя без ограничения по диапазону дат — для дашборда.
 * Нужны и прошедшие задачи (статистика «всего»/«просрочено»), и будущие.
 * Чужие задачи не возвращаются: фильтр по `userId` обязателен.
 */
export async function listAllTasksForUser(userId: string): Promise<CalendarTask[]> {
    const tasks = await prisma.task.findMany({
        where: { userId },
        orderBy: [{ endDate: 'asc' }, { startDate: 'asc' }, { createdAt: 'asc' }],
    })

    return tasks.map(toCalendarTask)
}

/**
 * Задача по `id` с обязательной проверкой владельца.
 * Чужая или несуществующая задача не возвращается (`null`), поэтому
 * вызывающий код не раскрывает данные чужих задач.
 */
export async function getTaskForUser(
    userId: string,
    taskId: string
): Promise<CalendarTask | null> {
    const task = await prisma.task.findFirst({
        where: { id: taskId, userId },
    })

    return task ? toCalendarTask(task) : null
}
