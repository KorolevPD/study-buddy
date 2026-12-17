'use client'

import type { CalendarTask } from '@workspace/lib'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@workspace/ui/components/dialog'

import { TaskForm, type TaskFormMode } from './task-form'

export type { TaskFormMode } from './task-form'

interface TaskFormDialogProps {
    open: boolean
    mode: TaskFormMode
    /** Заполняется в режиме редактирования. */
    task?: CalendarTask
    /** Дата по умолчанию для создания из ячейки дня. */
    defaultDate?: string
    /** Сегодняшняя дата — резервное значение для пустой формы. */
    todayIso: string
    /** Показывать ли переключатель «Для всей группы». */
    canCreateGroup?: boolean
    /** Может ли пользователь выбрать любую группу (Issue #81). */
    canChooseGroup?: boolean
    /** Может ли пользователь назначать поинты (Issue #81). */
    canManagePoints?: boolean
    /** Список всех групп для выбора TEACHER/ADMIN (Issue #81). */
    groups?: readonly { id: string; name: string }[]
    onClose: () => void
    onSaved: (task: CalendarTask) => void
}

export function TaskFormDialog({
    open,
    mode,
    task,
    defaultDate,
    todayIso,
    canCreateGroup = false,
    canChooseGroup = false,
    canManagePoints = false,
    groups = [],
    onClose,
    onSaved,
}: TaskFormDialogProps) {
    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {mode === 'create' ? 'Новая задача' : 'Редактировать задачу'}
                    </DialogTitle>
                    <DialogDescription>
                        Укажите название, описание и период задачи.
                    </DialogDescription>
                </DialogHeader>

                <TaskForm
                    mode={mode}
                    task={task}
                    defaultDate={defaultDate}
                    todayIso={todayIso}
                    canCreateGroup={canCreateGroup}
                    canChooseGroup={canChooseGroup}
                    canManagePoints={canManagePoints}
                    groups={groups}
                    onClose={onClose}
                    onSaved={onSaved}
                />
            </DialogContent>
        </Dialog>
    )
}
