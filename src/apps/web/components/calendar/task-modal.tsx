'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { CalendarTask } from '@workspace/lib'
import { RiDeleteBin6Line, RiEditLine } from '@remixicon/react'
import { RiArrowLeftLine, RiCloseLine, RiExternalLinkLine } from '@remixicon/react'
import { Button } from '@workspace/ui/components/button'
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from '@workspace/ui/components/dialog'
import { cn } from '@workspace/ui/lib/utils'

import { AIChatPanel } from '../ai/chat-panel'
import { IconActionButton } from '../common/icon-action-button'
import { WINDOW_SURFACE_CLASS, WindowGlow } from '../common/window-glow'
import { CloseTaskDialog } from '../tasks/close-task-dialog'
import { TaskInfo } from '../tasks/task-info'
import { useIsDesktop } from '@/lib/use-media-query'
import { DeleteTaskDialog } from './task-delete-dialog'
import { TaskForm } from './task-form'

interface TaskModalProps {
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
    onClose: () => void
    /** Задача сохранена — нужно обновить календарь. */
    onSaved: (task: CalendarTask) => void
    /** Задача удалена — нужно убрать её из календаря. */
    onDeleted: (id: string) => void
}

/**
 * Единое модальное окно задачи на десктопе.
 *
 * Ширина 70–80% вьюпорта, две колонки: слева информация о задаче и команды
 * (редактирование встроено в колонку, без второго модального окна), справа —
 * сразу открытый ИИ-чат. Мобильный сценарий остаётся за `TaskDetailsDialog`.
 */
export function TaskModal({
    task: initialTask,
    todayIso,
    canCreateGroup = false,
    canChooseGroup = false,
    canManagePoints = false,
    groups = [],
    onClose,
    onSaved,
    onDeleted,
}: TaskModalProps) {
    const router = useRouter()
    const isDesktop = useIsDesktop()
    const [task, setTask] = useState(initialTask)
    const [isEditing, setIsEditing] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [isClosingTask, setIsClosingTask] = useState(false)
    const canEdit = task.canEdit !== false

    function handleSaved(saved: CalendarTask) {
        setTask(saved)
        setIsEditing(false)
        onSaved(saved)
    }

    function handleDeleted(id: string) {
        setIsDeleting(false)
        onDeleted(id)
        onClose()
    }

    function handleOpenPage() {
        onClose()
        router.push(`/tasks/${task.id}`)
    }

    return (
        <>
            <Dialog
                open
                onOpenChange={(nextOpen) => {
                    if (!nextOpen) onClose()
                }}
            >
                <DialogContent
                    data-task-modal
                    className="h-[85svh] max-h-[85svh] gap-0 overflow-y-visible border-0 bg-transparent p-0 shadow-none sm:h-[85vh] sm:max-h-[85vh] sm:w-[75vw] sm:max-w-[75vw] sm:p-0"
                >
                    <WindowGlow />

                    <div
                        data-testid="task-modal-surface"
                        className={cn(
                            WINDOW_SURFACE_CLASS,
                            'flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-background'
                        )}
                    >
                        {isDesktop ? (
                            <div className="absolute end-3 top-3 z-10 flex gap-1">
                                <IconActionButton
                                    label="Открыть страницу"
                                    icon={<RiExternalLinkLine aria-hidden="true" />}
                                    onClick={handleOpenPage}
                                />
                                <IconActionButton
                                    label="Закрыть окно задачи"
                                    icon={<RiCloseLine aria-hidden="true" />}
                                    onClick={onClose}
                                />
                            </div>
                        ) : (
                            <div
                                data-testid="task-modal-mobile-actions"
                                className="flex shrink-0 items-center justify-end gap-1 border-b p-3"
                            >
                                {canEdit && !isEditing ? (
                                    <IconActionButton
                                        label="Редактировать"
                                        icon={<RiEditLine aria-hidden="true" />}
                                        onClick={() => setIsEditing(true)}
                                    />
                                ) : null}
                                <IconActionButton
                                    label="Открыть страницу"
                                    icon={<RiExternalLinkLine aria-hidden="true" />}
                                    onClick={handleOpenPage}
                                />
                                {canEdit && !isEditing ? (
                                    <IconActionButton
                                        label="Удалить"
                                        icon={<RiDeleteBin6Line aria-hidden="true" />}
                                        onClick={() => setIsDeleting(true)}
                                    />
                                ) : null}
                                <IconActionButton
                                    label="Закрыть окно задачи"
                                    icon={<RiCloseLine aria-hidden="true" />}
                                    onClick={onClose}
                                />
                            </div>
                        )}

                        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
                            {/* Левая колонка: информация о задаче и команды либо форма редактирования. */}
                            <div className="flex min-h-0 max-h-[45%] shrink-0 flex-col gap-3 overflow-y-auto border-b p-4 md:max-h-none md:w-[28%] md:min-w-0 md:shrink md:overflow-y-auto md:border-b-0 md:border-r md:p-6">
                                {isEditing ? (
                                    <>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="self-start"
                                            onClick={() => setIsEditing(false)}
                                        >
                                            <RiArrowLeftLine aria-hidden="true" />
                                            Назад к задаче
                                        </Button>
                                        <DialogTitle className="font-heading text-lg font-semibold">
                                            Редактировать задачу
                                        </DialogTitle>
                                        <TaskForm
                                            mode="edit"
                                            task={task}
                                            todayIso={todayIso}
                                            canCreateGroup={canCreateGroup}
                                            canChooseGroup={canChooseGroup}
                                            canManagePoints={canManagePoints}
                                            groups={groups}
                                            onClose={() => setIsEditing(false)}
                                            onSaved={handleSaved}
                                        />
                                    </>
                                ) : (
                                    <TaskInfo
                                        task={task}
                                        title={
                                            <DialogTitle className="break-words text-xl">
                                                {task.title}
                                            </DialogTitle>
                                        }
                                        onEdit={() => setIsEditing(true)}
                                        onDelete={() => setIsDeleting(true)}
                                        onCloseTask={
                                            task.canClose
                                                ? () => setIsClosingTask(true)
                                                : undefined
                                        }
                                        closeTaskLabel="Закрыть задачу"
                                        hideActions={!isDesktop}
                                    />
                                )}
                            </div>

                            {/* Правая колонка: ИИ-чат без внешней обёртки, вплотную к краям окна. */}
                            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                                <AIChatPanel
                                    layout="page"
                                    seamless
                                    taskId={task.id}
                                    taskTitle={task.title}
                                    description={task.description ?? null}
                                    attachments={task.attachments}
                                />
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {isDeleting ? (
                <DeleteTaskDialog
                    task={task}
                    onClose={() => setIsDeleting(false)}
                    onDeleted={handleDeleted}
                />
            ) : null}

            {isClosingTask ? (
                <CloseTaskDialog
                    task={task}
                    onClose={() => setIsClosingTask(false)}
                    onClosed={() => {
                        const closedTask: CalendarTask = {
                            ...task,
                            status: 'CLOSED',
                            canClose: false,
                        }
                        setTask(closedTask)
                        onSaved(closedTask)
                    }}
                />
            ) : null}
        </>
    )
}
