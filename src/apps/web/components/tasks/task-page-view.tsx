'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
    formatDateRangeLabel,
    type CalendarTask,
    type PointRecipient,
} from '@workspace/lib'
import { RiArrowLeftLine, RiInformationLine } from '@remixicon/react'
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
import { WINDOW_SURFACE_CLASS, WindowGlow } from '@/components/common/window-glow'
import { CloseTaskDialog } from '@/components/tasks/close-task-dialog'
import { TaskInfo } from '@/components/tasks/task-info'

interface TaskPageViewProps {
    task: CalendarTask
    todayIso: string
    /** Показывать ли переключатель «Для всей группы» в форме. */
    canCreateGroup?: boolean
    /** Может ли пользователь выбрать любую группу (Issue #81). */
    canChooseGroup?: boolean
    /** Может ли пользователь назначать поинты (Issue #81). */
    canManagePoints?: boolean
    /** Список всех групп для выбора TEACHER/ADMIN (Issue #81). */
    groups?: readonly { id: string; name: string }[]
    /** Участники группы, которым можно начислить поинты (Issue #88). */
    pointRecipients?: readonly PointRecipient[]
}

/**
 * Полноценная страница задания.
 *
 * Десктоп: информация о задаче слева (~1/4), чат справа (~3/4), чат открыт сразу.
 * Мобильный: чат на весь экран, информация о задаче — в отдельном диалоге по кнопке.
 */
export function TaskPageView({
    task: initialTask,
    todayIso,
    canCreateGroup = false,
    canChooseGroup = false,
    canManagePoints = false,
    groups = [],
    pointRecipients = [],
}: TaskPageViewProps) {
    const router = useRouter()
    const [task, setTask] = useState(initialTask)
    const [isEditing, setIsEditing] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [isInfoOpen, setIsInfoOpen] = useState(false)
    const [isCloseDialogOpen, setIsCloseDialogOpen] = useState(false)

    const info = (
        <TaskInfo
            task={task}
            onEdit={() => setIsEditing(true)}
            onDelete={() => setIsDeleting(true)}
            onCloseTask={() => setIsCloseDialogOpen(true)}
        />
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
                <div className="relative flex min-h-0 flex-1 flex-col">
                    <WindowGlow />
                    <AIChatPanel
                        layout="page"
                        className={WINDOW_SURFACE_CLASS}
                        taskId={task.id}
                        taskTitle={task.title}
                        description={task.description ?? null}
                        attachments={task.attachments}
                        onClose={() => router.push('/calendar')}
                    />
                </div>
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
                    canCreateGroup={canCreateGroup}
                    canChooseGroup={canChooseGroup}
                    canManagePoints={canManagePoints}
                    groups={groups}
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

            {isCloseDialogOpen ? (
                <CloseTaskDialog
                    task={task}
                    recipients={pointRecipients}
                    onClose={() => setIsCloseDialogOpen(false)}
                    onClosed={() => {
                        setTask((current) => ({
                            ...current,
                            status: 'CLOSED',
                            canClose: false,
                        }))
                        router.refresh()
                    }}
                />
            ) : null}
        </div>
    )
}
