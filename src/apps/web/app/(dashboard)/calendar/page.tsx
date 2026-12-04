import { getMonthGrid, toLocalIsoDate, type CalendarTask } from '@workspace/lib'
import { requireUser } from '@/lib/auth'
import { listTasksForUser } from '@/lib/task-queries'
import { CalendarView } from '@/components/calendar/calendar-view'

export default async function CalendarPage() {
    const user = await requireUser('/calendar')

    const now = new Date()
    const todayIso = toLocalIsoDate(now)
    const { startIso, endIso } = getMonthGrid(now.getFullYear(), now.getMonth())

    let tasks: CalendarTask[] = []
    let initialError: string | undefined

    try {
        tasks = await listTasksForUser(user.id, startIso, endIso)
    } catch {
        initialError = 'Не удалось загрузить задачи'
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">Задания</h1>
                <p className="text-muted-foreground">
                    Планируйте дела и отмечайте их на календаре.
                </p>
            </div>

            <CalendarView
                initialYear={now.getFullYear()}
                initialMonth={now.getMonth()}
                todayIso={todayIso}
                initialTasks={tasks}
                initialError={initialError}
            />
        </div>
    )
}
