import { NextResponse, type NextRequest } from 'next/server'
import {
    AUTH_PAGES,
    canAccessPath,
    findAccessRule,
    isProtectedPath,
    ROUTES_AVAILABLE_TO_ALL_ROLES,
} from '@workspace/lib'
import type { Role } from '@workspace/db'
import { prisma } from '@/lib/prisma'
import { SESSION_COOKIE, verifySessionToken } from '@/lib/session'

/**
 * Роль в подписанной cookie может устареть: администратор только что изменил роль,
 * а пользователь ещё не перелогинился. Для ролевых разделов берём актуальную роль
 * из БД; при недоступности БД остаётся оптимистичная проверка по cookie.
 */
async function resolveRole(userId: string, cookieRole: Role): Promise<Role> {
    try {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true },
        })
        return user?.role ?? cookieRole
    } catch {
        return cookieRole
    }
}

/**
 * В Next.js 16 файл `middleware.ts` переименован в `proxy.ts` (функциональность та же).
 * Здесь — оптимистичная проверка сессии и ролей; для ролевых разделов роль сверяется
 * с БД, чтобы смена роли применялась без перелогина. Окончательная проверка выполняется
 * на страницах и в Server Actions.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
    const { pathname } = request.nextUrl
    const token = request.cookies.get(SESSION_COOKIE)?.value
    const session = verifySessionToken(token)

    // Авторизованный пользователь не должен видеть формы входа и регистрации.
    if (session && AUTH_PAGES.includes(pathname)) {
        return NextResponse.redirect(new URL('/dashboard', request.url))
    }

    if (!isProtectedPath(pathname)) {
        return NextResponse.next()
    }

    // Неавторизованного отправляем на вход, сохраняя исходный адрес для возврата.
    if (!session) {
        const query = request.nextUrl.searchParams.toString()
        const returnTo = query ? `${pathname}?${query}` : pathname
        const loginUrl = new URL('/login', request.url)
        loginUrl.searchParams.set('next', returnTo)
        const response = NextResponse.redirect(loginUrl)
        if (token) response.cookies.delete(SESSION_COOKIE)
        return response
    }

    // Для ролевых разделов роль берём из БД: cookie могла устареть после смены роли.
    const rule = findAccessRule(pathname)
    const isRoleRestricted =
        rule !== null && !ROUTES_AVAILABLE_TO_ALL_ROLES.includes(rule.prefix)

    if (isRoleRestricted) {
        const actualRole = await resolveRole(session.userId, session.role)
        if (!canAccessPath(actualRole, pathname)) {
            return NextResponse.redirect(new URL('/403', request.url))
        }
        return NextResponse.next()
    }

    // Роль не подходит под матрицу доступа раздела.
    if (!canAccessPath(session.role, pathname)) {
        return NextResponse.redirect(new URL('/403', request.url))
    }

    return NextResponse.next()
}

export const config = {
    matcher: [
        '/login',
        '/register',
        '/dashboard/:path*',
        '/calendar/:path*',
        '/tasks/:path*',
        '/profile/:path*',
        '/change-password',
        '/admin/:path*',
        '/teacher/:path*',
    ],
}
