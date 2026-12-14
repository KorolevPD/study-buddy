import Image from 'next/image'
import type { TaskAttachmentMeta } from '@workspace/lib'
import { cn } from '@workspace/ui/lib/utils'

interface TaskAttachmentsProps {
    taskId: string
    attachments?: TaskAttachmentMeta[]
    className?: string
}

/** URL отдачи вложения из БД: проверка доступа выполняется на сервере. */
export function taskAttachmentUrl(taskId: string, attachmentId: string): string {
    return `/api/tasks/${encodeURIComponent(taskId)}/attachments/${encodeURIComponent(attachmentId)}`
}

/**
 * Превью изображений задания (Issue #59).
 *
 * Байты по спискам не передаются: каждая картинка грузится отдельным
 * маршрутом с проверкой доступа. Ссылка открывает полное изображение,
 * доступное имя описывает действие для скринридера.
 */
export function TaskAttachments({ taskId, attachments = [], className }: TaskAttachmentsProps) {
    if (attachments.length === 0) return null

    return (
        <ul
            aria-label="Изображения задания"
            className={cn('flex flex-wrap gap-2', className)}
        >
            {attachments.map((attachment, index) => (
                <li key={attachment.id}>
                    <a
                        href={taskAttachmentUrl(taskId, attachment.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Открыть изображение ${index + 1}`}
                        className="block overflow-hidden rounded-lg ring-1 ring-foreground/10 transition-shadow hover:ring-foreground/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        <Image
                            src={taskAttachmentUrl(taskId, attachment.id)}
                            alt={`Вложение задания ${index + 1}`}
                            width={96}
                            height={96}
                            unoptimized
                            className="size-24 object-cover"
                        />
                    </a>
                </li>
            ))}
        </ul>
    )
}
