import {
    canChooseTaskGroup,
    canCreateGroupTask,
    canManageTaskPoints,
    toLocalIsoDate,
    type CalendarTask,
} from '@workspace/lib'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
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

/** Заголовок вкладки: шаблон корневого layout добавит `| Study-Buddy`. */
export const metadata = { title: 'Дашборд' }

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

    const groups = canChooseTaskGroup(user.role)
        ? await prisma.group.findMany({
              select: { id: true, name: true },
              orderBy: { name: 'asc' },
          })
        : []

    return (
        // Маркер расширенной области контента: layout разворачивает такую
        // страницу на всю ширину колонки контента (шапка остаётся `max-w-5xl`).
        <div data-dashboard-wide className="flex w-full flex-col gap-8">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
                Привет, {user.name}!
            </h1>

            {/*
             * Приветствие вынесено над сеткой, чтобы верх колонки ИИ-чата
             * совпадал с верхом блока карточек статистики в левой колонке.
             */}
            <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
                <div className="flex min-w-0 flex-col gap-8">
                    <StatsCards stats={stats} />

                    <UpcomingTasks
                        tasks={upcomingTasks}
                        todayIso={todayIso}
                        canCreateGroup={canCreateGroupTask(user.role)}
                    />

                    <WeekStrip
                        days={weekDays}
                        tasks={tasks}
                        todayIso={todayIso}
                        canCreateGroup={canCreateGroupTask(user.role)}
                        canChooseGroup={canChooseTaskGroup(user.role)}
                        canManagePoints={canManageTaskPoints(user.role)}
                        groups={groups}
                    />
                </div>

                <DashboardAIChat />
            </div>
        </div>
    )
}
