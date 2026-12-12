import { formatDateLabel, type CalendarTask } from '@workspace/lib'
import { Card, CardContent } from '@workspace/ui/components/card'
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from '@workspace/ui/components/empty'

/**
 * Ближайшие задачи: до пяти штук, отсортированы по сроку по возрастанию.
 * «Срок» — это `endDate`. Предмет и тип задания показываются, только когда
 * в модели `Task` появятся соответствующие поля (сейчас их нет).
 */
export function UpcomingTasks({ tasks }: { tasks: readonly CalendarTask[] }) {
    return (
        <section className="flex flex-col gap-3" aria-labelledby="upcoming-tasks-heading">
            <h2
                id="upcoming-tasks-heading"
                className="font-heading text-xl font-semibold tracking-tight"
            >
                Ближайшие задачи
            </h2>

            {tasks.length === 0 ? (
                <Empty className="border border-dashed">
                    <EmptyHeader>
                        <EmptyTitle>Ближайших задач нет</EmptyTitle>
                        <EmptyDescription>
                            Добавьте задачу в календаре — она появится здесь.
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : (
                <Card className="[--card-spacing:0px]">
                    <CardContent>
                        <ul className="flex flex-col divide-y">
                            {tasks.map((task) => (
                                <li
                                    key={task.id}
                                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3"
                                >
                                    <span className="min-w-0 truncate font-medium">
                                        {task.title}
                                    </span>
                                    <span className="shrink-0 text-sm text-muted-foreground">
                                        до {formatDateLabel(task.endDate)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}
        </section>
    )
}
