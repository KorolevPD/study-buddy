import { taskVisibilityWhere } from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

interface RouteContext {
    params: Promise<{ taskId: string; attachmentId: string }>
}

function notFound(): Response {
    return new Response('Вложение не найдено', { status: 404 })
}

/**
 * Отдаёт изображение-вложение задания из БД (Issue #59).
 *
 * Доступ проверяется по заданию: личная задача видна только автору,
 * групповое — участникам группы. Чужой запрос получает 404 и не раскрывает
 * ни данные задания, ни файл.
 */
export async function GET(_request: Request, { params }: RouteContext): Promise<Response> {
    const user = await getCurrentUser()
    if (!user) {
        return notFound()
    }

    const { taskId, attachmentId } = await params
    if (!taskId || !attachmentId) {
        return notFound()
    }

    const task = await prisma.task.findFirst({
        where: { id: taskId, ...taskVisibilityWhere(user) },
        select: { id: true },
    })
    if (!task) {
        return notFound()
    }

    const attachment = await prisma.taskAttachment.findFirst({
        where: { id: attachmentId, taskId },
        select: { data: true, mimeType: true, sizeBytes: true },
    })
    if (!attachment) {
        return notFound()
    }

    return new Response(
        new Blob([new Uint8Array(attachment.data)], { type: attachment.mimeType }),
        {
            status: 200,
            headers: {
                'Content-Type': attachment.mimeType,
                'Content-Length': String(attachment.sizeBytes),
                'Cache-Control': 'private, max-age=3600',
                'X-Content-Type-Options': 'nosniff',
            },
        }
    )
}
