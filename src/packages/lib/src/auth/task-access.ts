import {
    GROUP_TASK_CREATOR_ROLES,
    GROUP_TASK_MANAGER_ROLES,
    POINT_RECIPIENT_ROLES,
    type Role,
} from '../constants'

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

/** Поля задания, нужные для правила закрытия с начислением поинтов (Issue #81). */
export interface TaskPointsAccessTarget extends TaskAccessTarget {
    points?: number | null
    status?: 'OPEN' | 'CLOSED'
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

/** Может ли роль выбирать любую группу для задания (Issue #81). */
export function canChooseTaskGroup(role: Role): boolean {
    return (GROUP_TASK_MANAGER_ROLES as readonly Role[]).includes(role)
}

/** Может ли роль назначать поинты и запускать ИИ-оценку (Issue #81). */
export function canManageTaskPoints(role: Role): boolean {
    return (GROUP_TASK_MANAGER_ROLES as readonly Role[]).includes(role)
}

/**
 * Можно ли закрыть задание с начислением поинтов (Issue #81).
 * Только TEACHER/ADMIN, только групповое задание с положительными поинтами
 * и статусом OPEN.
 */
export function canCloseTaskWithPoints(
    viewer: Pick<TaskViewer, 'role'>,
    task: TaskPointsAccessTarget
): boolean {
    if (!canManageTaskPoints(viewer.role)) return false
    if (task.groupId === null) return false
    if ((task.points ?? 0) <= 0) return false
    return (task.status ?? 'OPEN') === 'OPEN'
}

/** Получает ли роль поинты при закрытии задания. */
export function isPointRecipient(role: Role): boolean {
    return (POINT_RECIPIENT_ROLES as readonly Role[]).includes(role)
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
