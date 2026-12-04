'use client'

import { useState } from 'react'
import Image from 'next/image'
import { formatDateRangeLabel, type CalendarTask } from '@workspace/lib'
import {
    RiCloseLine,
    RiDeleteBin6Line,
    RiEditLine,
    RiSendPlane2Line,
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
import { Field, FieldLabel } from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
import { cn } from '@workspace/ui/lib/utils'

interface TaskDetailsDialogProps {
    task: CalendarTask
    onClose: () => void
    onEdit: (task: CalendarTask) => void
    onDelete: (task: CalendarTask) => void
}

interface DemoMessage {
    role: 'user' | 'assistant'
    content: string
}

/** Идентификатор панели чата — связывает кнопку «Помощь ИИ» и саму панель. */
const AI_PANEL_ID = 'task-ai-panel'

/** Путь к приложенному исходному файлу маскота Study-Buddy. */
const MASCOT_SRC = '/study-buddy-mascot.jpg'

/** Демонстрационная история. Реальный ИИ-чат в задачу не входит. */
const DEMO_MESSAGES: readonly DemoMessage[] = [
    {
        role: 'assistant',
        content:
            'Привет! Я Study-Buddy. Я уже изучил задание и готов помочь. С какой частью у тебя возникли трудности?',
    },
    {
        role: 'user',
        content: 'Можешь объяснить, что нужно сделать в этой задаче?',
    },
    {
        role: 'assistant',
        content:
            'Конечно! Давай разберёмся вместе. Разбей работу на небольшие шаги и начни с самого крупного — так проще уложиться в срок.',
    },
]

/** Малое изображение маскота в истории сообщений (декоративное). */
function MessageAvatar() {
    return (
        <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted"
        >
            <Image src={MASCOT_SRC} alt="" width={32} height={32} className="size-8 object-cover" />
        </span>
    )
}

/**
 * Выдвижная панель ИИ-помощника.
 * На десктопе — колонка справа от карточки, на мобильном — на весь экран.
 * Отправка сообщений — визуальная заглушка: форма ничего не отправляет.
 */
function AiHelpPanel({ onClose }: { onClose: () => void }) {
    return (
        <aside
            id={AI_PANEL_ID}
            aria-label="Панель ИИ-помощника"
            className={cn(
                // Мобильный: на весь экран поверх карточки.
                'fixed inset-0 z-50 flex flex-col bg-background',
                // Десктоп: колонка справа внутри диалога.
                'sm:static sm:inset-auto sm:z-auto sm:max-h-[70vh] sm:w-80 sm:shrink-0 sm:rounded-2xl sm:bg-card sm:ring-1 sm:ring-foreground/10'
            )}
        >
            <header className="flex items-start gap-3 border-b p-4">
                <Image
                    src={MASCOT_SRC}
                    alt="Маскот Study-Buddy"
                    width={48}
                    height={48}
                    className="size-12 shrink-0 rounded-xl object-cover"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h3 className="font-heading text-base font-semibold">ИИ-помощник</h3>
                    <p className="text-xs text-muted-foreground">
                        Я помогу разобраться в задании, объясню материал и подскажу решение!
                    </p>
                </div>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Закрыть панель ИИ-помощника"
                    onClick={onClose}
                >
                    <RiCloseLine aria-hidden="true" />
                </Button>
            </header>

            <div
                role="log"
                aria-live="polite"
                aria-label="История сообщений с ИИ"
                className="flex flex-1 flex-col gap-3 overflow-y-auto p-4"
            >
                {DEMO_MESSAGES.map((message, index) => (
                    <div
                        key={index}
                        className={cn(
                            'flex items-end gap-2',
                            message.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                        )}
                    >
                        {message.role === 'assistant' ? <MessageAvatar /> : null}
                        <div
                            className={cn(
                                'max-w-[85%] rounded-2xl px-3 py-2 text-sm',
                                message.role === 'user'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'bg-muted text-foreground'
                            )}
                        >
                            <span className="sr-only">
                                {message.role === 'user' ? 'Вы: ' : 'ИИ: '}
                            </span>
                            {message.content}
                        </div>
                    </div>
                ))}
            </div>

            <form
                className="flex items-end gap-2 border-t p-4"
                aria-describedby="task-ai-chat-hint"
                onSubmit={(event) => event.preventDefault()}
            >
                <Field className="flex-1">
                    <FieldLabel htmlFor="task-ai-chat-input" className="sr-only">
                        Сообщение ИИ-помощнику
                    </FieldLabel>
                    <Input
                        id="task-ai-chat-input"
                        placeholder="Написать сообщение…"
                        autoComplete="off"
                    />
                </Field>
                <Button type="submit" size="icon" aria-label="Отправить сообщение">
                    <RiSendPlane2Line aria-hidden="true" />
                </Button>
            </form>

            <p id="task-ai-chat-hint" className="border-t px-4 py-2 text-xs text-muted-foreground">
                Отправка сообщений пока недоступна — это демонстрация интерфейса.
            </p>
        </aside>
    )
}

/** Карточка задачи: вертикальное описание, период, кнопки действий и выдвижная панель ИИ. */
export function TaskDetailsDialog({ task, onClose, onEdit, onDelete }: TaskDetailsDialogProps) {
    const [isChatOpen, setIsChatOpen] = useState(false)

    return (
        <Dialog
            open
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <DialogContent className={cn('sm:max-w-lg', isChatOpen && 'sm:max-w-4xl')}>
                <div className="flex flex-col gap-4 sm:flex-row">
                    <div className="flex flex-1 flex-col gap-4">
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
                        </div>

                        <Button
                            type="button"
                            className="w-full"
                            aria-expanded={isChatOpen}
                            aria-controls={AI_PANEL_ID}
                            onClick={() => setIsChatOpen((open) => !open)}
                        >
                            <RiSparkling2Line aria-hidden="true" />
                            Помощь ИИ
                        </Button>
                    </div>

                    {isChatOpen ? <AiHelpPanel onClose={() => setIsChatOpen(false)} /> : null}
                </div>
            </DialogContent>
        </Dialog>
    )
}
