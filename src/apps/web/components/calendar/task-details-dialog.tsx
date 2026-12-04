'use client'

import { formatDateRangeLabel, type CalendarTask } from '@workspace/lib'
import { Button } from '@workspace/ui/components/button'
import { Card, CardContent } from '@workspace/ui/components/card'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@workspace/ui/components/dialog'
import { Field, FieldLabel } from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'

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

/** Демонстрационная история. Реальный ИИ-чат в задачу не входит. */
const DEMO_MESSAGES: readonly DemoMessage[] = [
    {
        role: 'assistant',
        content:
            'Привет! Я помогу расставить приоритеты и подскажу, когда лучше взяться за эту задачу.',
    },
    {
        role: 'user',
        content: 'С чего начать подготовку по этой задаче?',
    },
    {
        role: 'assistant',
        content:
            'Разбей работу на небольшие шаги и начни с самого крупного. Двигайся по плану заранее, а не в день сдачи.',
    },
]

/** Заглушка чата с ИИ: история сообщений и неактивное поле ввода. */
function TaskAiChat() {
    return (
        <Card size="sm">
            <CardContent className="flex flex-col gap-2">
                <h3 id="task-ai-chat-title" className="text-sm font-semibold">
                    Чат с ИИ
                </h3>

                <div
                    role="log"
                    aria-live="polite"
                    aria-label="История сообщений с ИИ"
                    className="flex max-h-40 flex-col gap-2 overflow-y-auto"
                >
                    {DEMO_MESSAGES.map((message, index) => (
                        <div
                            key={index}
                            className={
                                message.role === 'user'
                                    ? 'ml-auto max-w-[85%] rounded-lg bg-primary/10 px-2 py-1 text-xs'
                                    : 'mr-auto max-w-[85%] rounded-lg bg-background px-2 py-1 text-xs'
                            }
                        >
                            <span className="sr-only">
                                {message.role === 'user' ? 'Вы: ' : 'ИИ: '}
                            </span>
                            {message.content}
                        </div>
                    ))}
                </div>

                <form
                    className="flex items-end gap-2"
                    aria-describedby="task-ai-chat-hint"
                    onSubmit={(event) => event.preventDefault()}
                >
                    <Field className="flex-1">
                        <FieldLabel htmlFor="task-ai-chat-input" className="sr-only">
                            Сообщение ИИ-помощнику
                        </FieldLabel>
                        <Input
                            id="task-ai-chat-input"
                            placeholder="Напишите сообщение…"
                            autoComplete="off"
                            disabled
                        />
                    </Field>
                    <Button type="submit" variant="secondary" disabled>
                        Отправить
                    </Button>
                </form>

                <p id="task-ai-chat-hint" className="text-xs text-muted-foreground">
                    Отправка сообщений пока недоступна — это демонстрация интерфейса.
                </p>
            </CardContent>
        </Card>
    )
}

/** Карточка задачи: полное описание, период, чат с ИИ и действия. */
export function TaskDetailsDialog({ task, onClose, onEdit, onDelete }: TaskDetailsDialogProps) {
    return (
        <Dialog
            open
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="break-words">{task.title}</DialogTitle>
                    <DialogDescription>
                        {formatDateRangeLabel(task.startDate, task.endDate)}
                    </DialogDescription>
                </DialogHeader>

                <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                    {task.description ? task.description : (
                        <span className="text-muted-foreground">Описание не добавлено</span>
                    )}
                </div>

                <TaskAiChat />

                <DialogFooter>
                    <Button type="button" variant="destructive" onClick={() => onDelete(task)}>
                        Удалить
                    </Button>
                    <Button type="button" onClick={() => onEdit(task)}>
                        Редактировать
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
