import {
    canCloseTaskWithPoints,
    canEditTask,
    parseIsoDate,
    taskVisibilityWhere,
    toIsoDate,
    type CalendarTask,
    type TaskAttachmentMeta,
    type TaskStatus,
    type TaskViewer,
} from '@workspace/lib'
import { prisma } from '@/lib/prisma'

/** Только метаданные вложений: байты (`data`) в списки и календарь не попадают. */
const ATTACHMENT_SELECT = {
    id: true,
    mimeType: true,
    sizeBytes: true,
    position: true,
} as const

/** Минимальный набор полей задачи, который нужен календарю. */
interface TaskRecord {
    id: string
    userId: string
    groupId?: string | null
    title: string
    description: string | null
    startDate: Date
    endDate: Date
    /** Может отсутствовать в частичных выборках и тестовых записях. */
    attachments?: TaskAttachmentMeta[]
    /** Поинты задания (Issue #81); отсутствуют в старых тестовых записях. */
    points?: number | null
    status?: TaskStatus
}

/** Приводит запись Prisma к сериализуемому виду с календарными датами. */
export function toCalendarTask(task: TaskRecord, viewer: TaskViewer): CalendarTask {
    const groupId = task.groupId ?? null

    return {
        id: task.id,
        title: task.title,
        description: task.description,
        startDate: toIsoDate(task.startDate),
        endDate: toIsoDate(task.endDate),
        groupId,
        canEdit: canEditTask(viewer, { userId: task.userId, groupId }),
        points: task.points ?? null,
        status: task.status ?? 'OPEN',
        canClose: canCloseTaskWithPoints(viewer, {
            userId: task.userId,
            groupId,
            points: task.points ?? null,
            status: task.status ?? 'OPEN',
        }),
        attachments: (task.attachments ?? []).map((attachment) => ({
            id: attachment.id,
            mimeType: attachment.mimeType,
            sizeBytes: attachment.sizeBytes,
            position: attachment.position,
        })),
    }
}

/**
 * Задачи, видимые пользователю и пересекающиеся с диапазоном дат:
 * собственные личные плюс групповые задания его группы (Issue #59).
 * Чужие личные задачи не возвращаются.
 */
export async function listTasksForUser(
    viewer: TaskViewer,
    startIso: string,
    endIso: string
): Promise<CalendarTask[]> {
    const tasks = await prisma.task.findMany({
        where: {
            ...taskVisibilityWhere(viewer),
            startDate: { lte: parseIsoDate(endIso) },
            endDate: { gte: parseIsoDate(startIso) },
        },
        select: {
            id: true,
            userId: true,
            groupId: true,
            title: true,
            description: true,
            startDate: true,
            endDate: true,
            points: true,
            status: true,
            attachments: {
                select: ATTACHMENT_SELECT,
                orderBy: { position: 'asc' },
            },
        },
        orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
    })

    return tasks.map((task) => toCalendarTask(task, viewer))
}

/**
 * Все задачи, видимые пользователю, без ограничения по диапазону дат —
 * для дашборда. Нужны и прошедшие задачи, и будущие.
 */
export async function listAllTasksForUser(viewer: TaskViewer): Promise<CalendarTask[]> {
    const tasks = await prisma.task.findMany({
        where: taskVisibilityWhere(viewer),
        select: {
            id: true,
            userId: true,
            groupId: true,
            title: true,
            description: true,
            startDate: true,
            endDate: true,
            points: true,
            status: true,
            attachments: {
                select: ATTACHMENT_SELECT,
                orderBy: { position: 'asc' },
            },
        },
        orderBy: [{ endDate: 'asc' }, { startDate: 'asc' }, { createdAt: 'asc' }],
    })

    return tasks.map((task) => toCalendarTask(task, viewer))
}

/**
 * Задача по `id` с проверкой видимости: личная — только владельцу,
 * групповая — участникам группы. Чужая или несуществующая задача
 * возвращается как `null` и не раскрывает данные.
 */
export async function getTaskForUser(
    viewer: TaskViewer,
    taskId: string
): Promise<CalendarTask | null> {
    const task = await prisma.task.findFirst({
        where: {
            id: taskId,
            ...taskVisibilityWhere(viewer),
        },
        select: {
            id: true,
            userId: true,
            groupId: true,
            title: true,
            description: true,
            startDate: true,
            endDate: true,
            points: true,
            status: true,
            attachments: {
                select: ATTACHMENT_SELECT,
                orderBy: { position: 'asc' },
            },
        },
    })

    return task ? toCalendarTask(task, viewer) : null
}
