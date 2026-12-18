import type { Role } from '../constants'

/**
 * Правила доступа к защищённым разделам приложения.
 * Используются и в proxy (оптимистичная проверка), и на страницах, и в Server Actions.
 */
export interface RouteAccessRule {
    /** Префикс пути, например `/admin`. */
    prefix: string
    /** Роли, которым разрешён раздел. */
    roles: readonly Role[]
}

const ALL_ROLES: readonly Role[] = ['ADMIN', 'TEACHER', 'HEADMAN', 'STUDENT']

export const ROUTE_ACCESS_RULES: readonly RouteAccessRule[] = [
    { prefix: '/admin', roles: ['ADMIN'] },
    { prefix: '/teacher', roles: ['ADMIN', 'TEACHER'] },
    { prefix: '/dashboard', roles: ALL_ROLES },
    { prefix: '/calendar', roles: ALL_ROLES },
    { prefix: '/tasks', roles: ALL_ROLES },
    { prefix: '/profile', roles: ALL_ROLES },
    { prefix: '/change-password', roles: ALL_ROLES },
]

/** Пути, требующие авторизации. */
export const PROTECTED_PATH_PREFIXES: readonly string[] = ROUTE_ACCESS_RULES.map(
    (rule) => rule.prefix
)

/** Разделы, доступные любой авторизованной роли: роль в проверке не участвует. */
export const ROUTES_AVAILABLE_TO_ALL_ROLES: readonly string[] = ROUTE_ACCESS_RULES.filter(
    (rule) => rule.roles.length === ALL_ROLES.length
).map((rule) => rule.prefix)

/** Страницы авторизации: авторизованному пользователю они не показываются. */
export const AUTH_PAGES: readonly string[] = ['/login', '/register']

export function matchesPrefix(pathname: string, prefix: string): boolean {
    return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/** Возвращает правило доступа для пути или `null`, если путь не защищён. */
export function findAccessRule(pathname: string): RouteAccessRule | null {
    return (
        ROUTE_ACCESS_RULES.find((rule) => matchesPrefix(pathname, rule.prefix)) ??
        null
    )
}

export function isProtectedPath(pathname: string): boolean {
    return findAccessRule(pathname) !== null
}

/** Есть ли у роли доступ к пути. Неавторизованный пользователь (`null`) доступа не имеет. */
export function canAccessPath(role: Role | null, pathname: string): boolean {
    const rule = findAccessRule(pathname)
    if (!rule) return true
    if (!role) return false
    return rule.roles.includes(role)
}

/**
 * Безопасно вычисляет адрес возврата после входа.
 * Разрешены только внутренние пути, иначе возвращается `fallback`.
 */
export function resolveRedirectPath(
    rawNext: unknown,
    fallback = '/dashboard'
): string {
    if (typeof rawNext !== 'string') return fallback
    const value = rawNext.trim()
    if (!value.startsWith('/')) return fallback
    // `//evil.com` и `/\evil.com` браузер трактует как внешний адрес.
    if (value.startsWith('//') || value.startsWith('/\\')) return fallback
    if (AUTH_PAGES.includes(value)) return fallback
    return value
}
