'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatDateRangeLabel, type CalendarTask } from '@workspace/lib'
import {
    RiDeleteBin6Line,
    RiEditLine,
    RiExternalLinkLine,
    RiSparkling2Line,
} from '@remixicon/react'
import { Button } from '@workspace/ui/components/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@workspace/ui/components/dialog'
import { cn } from '@workspace/ui/lib/utils'

import { AIChatPanel, AI_CHAT_PANEL_ID } from '../ai/chat-panel'

interface TaskDetailsDialogProps {
    task: CalendarTask
    onClose: () => void
    onEdit: (task: CalendarTask) => void
    onDelete: (task: CalendarTask) => void
}

/** Карточка задачи: вертикальное описание, период, кнопки действий и панель ИИ. */
export function TaskDetailsDialog({ task, onClose, onEdit, onDelete }: TaskDetailsDialogProps) {
    const router = useRouter()
    const [isChatOpen, setIsChatOpen] = useState(false)
    const aiButtonRef = useRef<HTMLButtonElement>(null)
    const wasChatOpenRef = useRef(false)

    // После закрытия панели возвращаем фокус на кнопку, которая её открыла.
    useEffect(() => {
        if (wasChatOpenRef.current && !isChatOpen) {
            aiButtonRef.current?.focus()
        }
        wasChatOpenRef.current = isChatOpen
    }, [isChatOpen])

    return (
        <Dialog
            open
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <DialogContent
                className={cn(
                    // Карточка заметно шире прежней: до 72rem (~1152 px), но в пределах вьюпорта.
                    'sm:max-w-6xl',
                    // При открытом чате фиксируем высоту, чтобы колонки тянулись по области.
                    isChatOpen && 'sm:h-[85vh] sm:overflow-hidden'
                )}
            >
                <div
                    className={cn(
                        'flex flex-col gap-4',
                        isChatOpen && 'sm:h-full sm:flex-row sm:items-stretch'
                    )}
                >
                    <div
                        data-slot="task-details-info"
                        className={cn(
                            'flex flex-col gap-4',
                            // Открыт чат: информация о задаче — около 1/4 ширины.
                            // Чат закрыт: информация занимает всю карточку.
                            isChatOpen
                                ? 'sm:w-1/4 sm:flex-none sm:overflow-y-auto sm:pe-1'
                                : 'sm:flex-1'
                        )}
                    >
                        <DialogHeader>
                            <DialogTitle className="break-words text-xl">{task.title}</DialogTitle>
                            <DialogDescription>
                                {formatDateRangeLabel(task.startDate, task.endDate)}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                            {task.description ? (
                                task.description
                            ) : (
                                <span className="text-muted-foreground">
                                    Описание не добавлено
                                </span>
                            )}
                        </div>

                        <div className="mt-auto flex flex-wrap gap-2 sm:justify-end">
                            <Button
                                type="button"
                                variant="destructive"
                                onClick={() => {
                                    setIsChatOpen(false)
                                    onDelete(task)
                                }}
                            >
                                <RiDeleteBin6Line aria-hidden="true" />
                                Удалить
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                    setIsChatOpen(false)
                                    onEdit(task)
                                }}
                            >
                                <RiEditLine aria-hidden="true" />
                                Редактировать
                            </Button>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => {
                                    setIsChatOpen(false)
                                    onClose()
                                    router.push(`/tasks/${task.id}`)
                                }}
                            >
                                <RiExternalLinkLine aria-hidden="true" />
                                Открыть страницу
                            </Button>
                        </div>

                        <Button
                            ref={aiButtonRef}
                            type="button"
                            className="w-full"
                            aria-expanded={isChatOpen}
                            aria-controls={AI_CHAT_PANEL_ID}
                            onClick={() => setIsChatOpen((open) => !open)}
                        >
                            <RiSparkling2Line aria-hidden="true" />
                            Помощь ИИ
                        </Button>
                    </div>

                    {isChatOpen ? (
                        <AIChatPanel
                            taskId={task.id}
                            taskTitle={task.title}
                            description={task.description ?? null}
                            onClose={() => setIsChatOpen(false)}
                        />
                    ) : null}
                </div>
            </DialogContent>
        </Dialog>
    )
}
