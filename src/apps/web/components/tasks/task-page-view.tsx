'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatDateRangeLabel, type CalendarTask } from '@workspace/lib'
import {
    RiArrowLeftLine,
    RiDeleteBin6Line,
    RiEditLine,
    RiInformationLine,
} from '@remixicon/react'
import { Button } from '@workspace/ui/components/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@workspace/ui/components/dialog'

import { AIChatPanel } from '@/components/ai/chat-panel'
import { DeleteTaskDialog } from '@/components/calendar/task-delete-dialog'
import { TaskFormDialog } from '@/components/calendar/task-form-dialog'

interface TaskPageViewProps {
    task: CalendarTask
    todayIso: string
}

/**
 * Полноценная страница задания.
 *
 * Десктоп: информация о задаче слева (~1/4), чат справа (~3/4), чат открыт сразу.
 * Мобильный: чат на весь экран, информация о задаче — в отдельном диалоге по кнопке.
 */
export function TaskPageView({ task: initialTask, todayIso }: TaskPageViewProps) {
    const router = useRouter()
    const [task, setTask] = useState(initialTask)
    const [isEditing, setIsEditing] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [isInfoOpen, setIsInfoOpen] = useState(false)

    const info = (
        <div className="flex h-full min-h-0 flex-col gap-4">
            <header className="flex flex-col gap-1.5">
                <h1 className="break-words font-heading text-xl font-semibold tracking-tight">
                    {task.title}
                </h1>
                <p className="text-sm text-muted-foreground">
                    {formatDateRangeLabel(task.startDate, task.endDate)}
                </p>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                {task.description ? (
                    task.description
                ) : (
                    <span className="text-muted-foreground">Описание не добавлено</span>
                )}
            </div>

            <div className="mt-auto flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                <Button type="button" variant="outline" onClick={() => setIsEditing(true)}>
                    <RiEditLine aria-hidden="true" />
                    Редактировать
                </Button>
                <Button type="button" variant="destructive" onClick={() => setIsDeleting(true)}>
                    <RiDeleteBin6Line aria-hidden="true" />
                    Удалить
                </Button>
            </div>
        </div>
    )

    return (
        <div className="-m-6 flex min-h-[calc(100svh-4rem)] flex-col lg:m-0 lg:grid lg:h-[calc(100svh-9rem)] lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] lg:gap-6">
            {/* Мобильный: возврат в календарь и открытие информации о задаче. */}
            <div className="flex items-center justify-between gap-2 border-b p-3 lg:hidden">
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => router.push('/calendar')}
                >
                    <RiArrowLeftLine aria-hidden="true" />
                    Календарь
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsInfoOpen(true)}
                >
                    <RiInformationLine aria-hidden="true" />
                    Информация о задаче
                </Button>
            </div>

            {/* Десктоп: информация о задаче слева (~1/4). */}
            <aside
                aria-label="Информация о задаче"
                className="hidden min-h-0 flex-col rounded-2xl border bg-card p-4 lg:flex"
            >
                {info}
            </aside>

            {/* Чат: на мобильном — на весь экран, на десктопе — правая колонка (~3/4). */}
            <div className="flex min-h-0 flex-1 flex-col p-3 lg:p-0">
                <AIChatPanel
                    layout="page"
                    taskId={task.id}
                    taskTitle={task.title}
                    description={task.description ?? null}
                    onClose={() => router.push('/calendar')}
                />
            </div>

            {/* Мобильное окно с информацией о задаче. */}
            <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Информация о задаче</DialogTitle>
                        <DialogDescription>
                            {formatDateRangeLabel(task.startDate, task.endDate)}
                        </DialogDescription>
                    </DialogHeader>
                    {info}
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsInfoOpen(false)}
                    >
                        Вернуться к чату
                    </Button>
                </DialogContent>
            </Dialog>

            {isEditing ? (
                <TaskFormDialog
                    open
                    mode="edit"
                    task={task}
                    todayIso={todayIso}
                    onClose={() => setIsEditing(false)}
                    onSaved={(saved) => {
                        setTask(saved)
                        router.refresh()
                    }}
                />
            ) : null}

            {isDeleting ? (
                <DeleteTaskDialog
                    task={task}
                    onClose={() => setIsDeleting(false)}
                    onDeleted={() => router.push('/calendar')}
                />
            ) : null}
        </div>
    )
}
