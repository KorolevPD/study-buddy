import { notFound } from 'next/navigation'
import {
    POINT_RECIPIENT_ROLES,
    canChooseTaskGroup,
    canCreateGroupTask,
    canManageTaskPoints,
    toLocalIsoDate,
    type PointRecipient,
} from '@workspace/lib'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getTaskForUser } from '@/lib/task-queries'
import { TaskPageView } from '@/components/tasks/task-page-view'

interface TaskPageProps {
    params: Promise<{ id: string }>
}

/** Заголовок вкладки: «Задание» (без названия задачи — требование Issue #98). */
export const metadata = { title: 'Задание' }

/**
 * Полноценная страница задания.
 *
 * Задача читается в Server Component с обязательной проверкой владельца:
 * чужая или несуществующая задача даёт 404 и не раскрывает данных.
 */
export default async function TaskPage({ params }: TaskPageProps) {
    const { id } = await params
    const user = await requireUser(`/tasks/${id}`)

    const task = await getTaskForUser(user, id)
    if (!task) {
        notFound()
    }

    const todayIso = toLocalIsoDate(new Date())
    const groups = canChooseTaskGroup(user.role)
        ? await prisma.group.findMany({
              select: { id: true, name: true },
              orderBy: { name: 'asc' },
          })
        : []

    let pointRecipients: PointRecipient[] = []
    if (task.canClose && task.groupId) {
        const members = await prisma.user.findMany({
            where: {
                groupId: task.groupId,
                role: { in: [...POINT_RECIPIENT_ROLES] },
            },
            select: { id: true, name: true, role: true },
            orderBy: { name: 'asc' },
        })
        pointRecipients = members.map((member) => ({
            id: member.id,
            name: member.name,
            role: member.role === 'HEADMAN' ? 'HEADMAN' : 'STUDENT',
        }))
    }

    return (
        <TaskPageView
            task={task}
            todayIso={todayIso}
            canCreateGroup={canCreateGroupTask(user.role)}
            canChooseGroup={canChooseTaskGroup(user.role)}
            canManagePoints={canManageTaskPoints(user.role)}
            groups={groups}
            pointRecipients={pointRecipients}
        />
    )
}
