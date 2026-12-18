import {
    canChooseTaskGroup,
    canCreateGroupTask,
    canManageTaskPoints,
    getMonthGrid,
    getMonthOfIsoDate,
    isValidIsoDate,
    toLocalIsoDate,
    type CalendarTask,
} from '@workspace/lib'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { listTasksForUser } from '@/lib/task-queries'
import { CalendarView } from '@/components/calendar/calendar-view'

/** Заголовок вкладки: «Календарь» (H1 страницы — «Задания» — не меняем, Issue #98). */
export const metadata = { title: 'Календарь' }

interface CalendarPageProps {
    /**
     * Параметры адреса. `date` (`YYYY-MM-DD`) открывает календарь на месяце
     * этого дня и выделяет его — так с дашборда переходят на нужный день.
     * В Next 16 `searchParams` — это Promise.
     */
    searchParams?: Promise<{ date?: string | string[] }>
}

export default async function CalendarPage({ searchParams }: CalendarPageProps = {}) {
    const user = await requireUser('/calendar')

    const params = (await searchParams) ?? {}
    const rawDate = Array.isArray(params.date) ? params.date[0] : params.date
    const requestedDate = isValidIsoDate(rawDate) ? rawDate : undefined

    const now = new Date()
    const todayIso = toLocalIsoDate(now)
    // Без параметра — текущий месяц с выделенным сегодня (как раньше).
    const focusIso = requestedDate ?? todayIso
    const { year, monthIndex } = getMonthOfIsoDate(focusIso)
    const { startIso, endIso } = getMonthGrid(year, monthIndex)

    let tasks: CalendarTask[] = []
    let initialError: string | undefined

    try {
        tasks = await listTasksForUser(user, startIso, endIso)
    } catch {
        initialError = 'Не удалось загрузить задачи'
    }

    const groups = canChooseTaskGroup(user.role)
        ? await prisma.group.findMany({
              select: { id: true, name: true },
              orderBy: { name: 'asc' },
          })
        : []

    return (
        <div data-calendar-wide className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">Задания</h1>
                <p className="text-muted-foreground">
                    Планируйте дела и отмечайте их на календаре.
                </p>
            </div>

            <CalendarView
                initialYear={year}
                initialMonth={monthIndex}
                todayIso={todayIso}
                initialSelectedDate={focusIso}
                initialTasks={tasks}
                initialError={initialError}
                canCreateGroup={canCreateGroupTask(user.role)}
                canChooseGroup={canChooseTaskGroup(user.role)}
                canManagePoints={canManageTaskPoints(user.role)}
                groups={groups}
            />
        </div>
    )
}
