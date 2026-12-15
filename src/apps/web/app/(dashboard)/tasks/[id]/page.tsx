import { notFound } from 'next/navigation'
import { canCreateGroupTask, toLocalIsoDate } from '@workspace/lib'
import { requireUser } from '@/lib/auth'
import { getTaskForUser } from '@/lib/task-queries'
import { TaskPageView } from '@/components/tasks/task-page-view'

interface TaskPageProps {
    params: Promise<{ id: string }>
}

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

    return (
        <TaskPageView
            task={task}
            todayIso={todayIso}
            canCreateGroup={canCreateGroupTask(user.role)}
        />
    )
}
