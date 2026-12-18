import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth', () => ({
    requireUser: vi.fn(),
    requireRole: vi.fn(),
    getCurrentUser: vi.fn(),
    ROLE_LABELS: {},
    CHANGE_PASSWORD_PATH: '/change-password',
    canCreateGroupTask: () => false,
    canManageTaskPoints: () => false,
    canChooseTaskGroup: () => false,
}))
vi.mock('@/lib/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/task-queries', () => ({
    listTasksForUser: vi.fn(),
    listAllTasksForUser: vi.fn(),
    getTaskForUser: vi.fn(),
}))
vi.mock('@/lib/store/promo-qr', () => ({ generatePromoQrDataUrl: vi.fn() }))
vi.mock('@/lib/ai/chat-service', () => ({ listChatTasksForUser: vi.fn() }))
vi.mock('@/actions/task', () => ({}))
vi.mock('@/actions/store', () => ({}))
vi.mock('@/actions/auth', () => ({}))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), notFound: vi.fn() }))
vi.mock('@/components/ai/dashboard-ai-chat', () => ({ DashboardAIChat: () => null }))
vi.mock('@/components/dashboard/stats-cards', () => ({ StatsCards: () => null }))
vi.mock('@/components/dashboard/upcoming-tasks', () => ({ UpcomingTasks: () => null }))
vi.mock('@/components/dashboard/week-strip', () => ({ WeekStrip: () => null }))
vi.mock('@/components/dashboard/dashboard-stats', () => ({
    getCurrentWeekDays: vi.fn(),
    getDashboardStats: vi.fn(),
    getUpcomingTasks: vi.fn(),
    getWeekDayCounts: vi.fn(),
}))
vi.mock('@/components/calendar/calendar-view', () => ({ CalendarView: () => null }))
vi.mock('@/components/store/store-catalog', () => ({ StoreCatalog: () => null }))
vi.mock('@/components/tasks/task-page-view', () => ({ TaskPageView: () => null }))

import * as dashboard from './(dashboard)/dashboard/page'
import * as calendar from './(dashboard)/calendar/page'
import * as store from './(dashboard)/store/page'
import * as profile from './(dashboard)/profile/page'
import * as task from './(dashboard)/tasks/[id]/page'
import * as teacher from './teacher/page'
import * as admin from './admin/page'
import * as adminUsers from './admin/users/page'
import * as adminGroups from './admin/groups/page'
import * as adminPrograms from './admin/programs/page'
import * as forbidden from './403/page'
import * as login from './(auth)/login/page'
import * as register from './(auth)/register/page'
import * as forgotPassword from './(auth)/forgot-password/page'
import * as resetPassword from './(auth)/reset-password/page'
import * as changePassword from './change-password/page'
import * as notFound from './not-found'

/** Шаблон заголовка из корневого layout. */
const TEMPLATE = '%s | Study-Buddy'

/**
 * Ожидаемые заголовки вкладок из критериев приёмки Issue #98:
 * маршрут, `metadata.title` страницы и итоговый заголовок с шаблоном.
 */
const PAGE_TITLES: ReadonlyArray<readonly [string, string, string]> = [
    ['/dashboard', dashboard.metadata.title, 'Дашборд | Study-Buddy'],
    ['/calendar', calendar.metadata.title, 'Календарь | Study-Buddy'],
    ['/store', store.metadata.title, 'Магазин | Study-Buddy'],
    ['/profile', profile.metadata.title, 'Профиль | Study-Buddy'],
    ['/tasks/[id]', task.metadata.title, 'Задание | Study-Buddy'],
    ['/teacher', teacher.metadata.title, 'Преподаватель | Study-Buddy'],
    ['/admin', admin.metadata.title, 'Администрирование | Study-Buddy'],
    ['/admin/users', adminUsers.metadata.title, 'Пользователи | Study-Buddy'],
    ['/admin/groups', adminGroups.metadata.title, 'Учебные группы | Study-Buddy'],
    [
        '/admin/programs',
        adminPrograms.metadata.title,
        'Образовательные программы | Study-Buddy',
    ],
    ['/403', forbidden.metadata.title, 'Доступ запрещён | Study-Buddy'],
    ['/login', login.metadata.title, 'Вход | Study-Buddy'],
    ['/register', register.metadata.title, 'Регистрация | Study-Buddy'],
    ['/forgot-password', forgotPassword.metadata.title, 'Сброс пароля | Study-Buddy'],
    ['/reset-password', resetPassword.metadata.title, 'Новый пароль | Study-Buddy'],
    ['/change-password', changePassword.metadata.title, 'Смена пароля | Study-Buddy'],
    ['not-found', notFound.metadata.title, 'Страница не найдена | Study-Buddy'],
]

describe('Заголовки вкладок внутренних страниц (Issue #98)', () => {
    it.each(PAGE_TITLES)(
        'должен давать странице %s заголовок вкладки «%s»',
        (_route, title, expectedFullTitle) => {
            // Дано: страница задаёт только собственное название вкладки
            // Когда: корневой layout применяет шаблон «%s | Study-Buddy»
            const fullTitle = TEMPLATE.replace('%s', title)

            // Тогда: заголовок совпадает с ожидаемым из критериев приёмки
            expect(fullTitle).toBe(expectedFullTitle)
        }
    )
})
