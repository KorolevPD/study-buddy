import { canCreateGroupTask, toLocalIsoDate, type CalendarTask } from '@workspace/lib'
import { requireUser } from '@/lib/auth'
import { listAllTasksForUser } from '@/lib/task-queries'
import { DashboardAIChat } from '@/components/ai/dashboard-ai-chat'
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
        // Маркер расширенной области контента: layout разворачивает такую
        // страницу на 80% ширины вьюпорта (шапка остаётся `max-w-5xl`).
        <div data-dashboard-wide className="w-full">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] lg:items-start">
                <div className="flex min-w-0 flex-col gap-8">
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

                <DashboardAIChat />
            </div>
        </div>
    )
}
