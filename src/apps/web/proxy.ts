import { NextResponse, type NextRequest } from 'next/server'
import { AUTH_PAGES, canAccessPath, isProtectedPath } from '@workspace/lib'
import { SESSION_COOKIE, verifySessionToken } from '@/lib/session'

/**
 * В Next.js 16 файл `middleware.ts` переименован в `proxy.ts` (функциональность та же).
 * Здесь — оптимистичная проверка сессии и ролей по подписанной cookie.
 * Окончательная проверка выполняется на страницах и в Server Actions через БД.
 */
export function proxy(request: NextRequest): NextResponse {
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
        '/admin/:path*',
        '/teacher/:path*',
    ],
}
