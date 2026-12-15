import { GROUP_TASK_CREATOR_ROLES, GROUP_TASK_MANAGER_ROLES, type Role } from '../constants'

/** Пользователь, от имени которого проверяется доступ к заданию. */
export interface TaskViewer {
    id: string
    role: Role
    groupId: string | null
}

/** Минимальные поля задания, нужные для правил доступа. */
export interface TaskAccessTarget {
    userId: string
    groupId: string | null
}

/**
 * Видно ли задание пользователю.
 *
 * Личная задача (`groupId = null`) видна только автору. Групповое задание
 * видно автору и любому пользователю той же группы.
 */
export function canViewTask(viewer: TaskViewer, task: TaskAccessTarget): boolean {
    if (task.userId === viewer.id) return true
    return (
        task.groupId !== null &&
        viewer.groupId !== null &&
        task.groupId === viewer.groupId
    )
}

/**
 * Может ли пользователь редактировать и удалять задание.
 *
 * Личную задачу меняет только владелец. Групповое — автор, а также
 * TEACHER и ADMIN; остальные студенты группы видят его только на чтение.
 */
export function canEditTask(viewer: TaskViewer, task: TaskAccessTarget): boolean {
    if (task.groupId === null) {
        return task.userId === viewer.id
    }

    if (task.userId === viewer.id) return true
    return (GROUP_TASK_MANAGER_ROLES as readonly Role[]).includes(viewer.role)
}

/** Доступен ли пользователю переключатель «Для всей группы». */
export function canCreateGroupTask(role: Role): boolean {
    return (GROUP_TASK_CREATOR_ROLES as readonly Role[]).includes(role)
}

/**
 * Условие Prisma для чтения заданий пользователя: собственные задачи
 * плюс задания его группы. Используется в выборках, чтобы чужие личные
 * задачи не попадали в список.
 */
export function taskVisibilityWhere(viewer: TaskViewer):
    | { userId: string }
    | { OR: Array<{ userId: string } | { groupId: string }> } {
    if (!viewer.groupId) return { userId: viewer.id }
    return { OR: [{ userId: viewer.id }, { groupId: viewer.groupId }] }
}
