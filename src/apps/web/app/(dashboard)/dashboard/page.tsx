import { canCreateGroupTask, toLocalIsoDate, type CalendarTask } from '@workspace/lib'
import { requireUser } from '@/lib/auth'
import { listAllTasksForUser } from '@/lib/task-queries'
import { StatsCards } from '@/components/dashboard/stats-cards'
import { UpcomingTasks } from '@/components/dashboard/upcoming-tasks'
import { WeekStrip } from '@/components/dashboard/week-strip'
import {
    getCurrentWeekDays,
    getDashboardStats,
    getUpcomingTasks,
    getWeekDayCounts,
} from '@/components/dashboard/dashboard-stats'

export default async function DashboardPage() {
    const user = await requireUser('/dashboard')

    // «Сегодня» — локальная дата пользователя, неделя текущая (Пн–Вс).
    const todayIso = toLocalIsoDate(new Date())

    let tasks: CalendarTask[] = []
    try {
        tasks = await listAllTasksForUser(user)
    } catch {
        tasks = []
    }

    const stats = getDashboardStats(tasks, todayIso)
    const upcomingTasks = getUpcomingTasks(tasks, todayIso)
    const weekDays = getWeekDayCounts(tasks, getCurrentWeekDays(todayIso))

    return (
        <div className="flex flex-col gap-8">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
                Привет, {user.name}!
            </h1>

            <StatsCards stats={stats} />

            <UpcomingTasks
                tasks={upcomingTasks}
                todayIso={todayIso}
                canCreateGroup={canCreateGroupTask(user.role)}
            />

            <WeekStrip days={weekDays} todayIso={todayIso} />
        </div>
    )
}
