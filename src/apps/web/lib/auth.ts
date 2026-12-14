import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Role } from '@workspace/db'
import { prisma } from '@/lib/prisma'
import { avatarUrlFor } from '@/lib/file-urls'
import {
    SESSION_COOKIE,
    SESSION_MAX_AGE_SECONDS,
    signSession,
    verifySessionToken,
    type SessionPayload,
} from '@/lib/session'

/** Пользователь, безопасный для передачи в UI: без `passwordHash`. */
export interface SessionUser {
    id: string
    email: string
    name: string
    role: Role
    avatarUrl: string | null
    groupId: string | null
    programId: string | null
    mustChangePassword: boolean
    pointsBalance: number
}

/** Страница обязательной смены пароля (bootstrap-админ, Issue #54). */
export const CHANGE_PASSWORD_PATH = '/change-password'

export { ROLE_LABELS } from '@workspace/lib'

const USER_SELECT = {
    id: true,
    email: true,
    name: true,
    role: true,
    avatarUpdatedAt: true,
    groupId: true,
    programId: true,
    mustChangePassword: true,
    pointsBalance: true,
} as const

/** Читает и проверяет подпись сессионной cookie. */
export async function getSession(): Promise<SessionPayload | null> {
    const cookieStore = await cookies()
    const token = cookieStore.get(SESSION_COOKIE)?.value
    return verifySessionToken(token)
}

/**
 * Возвращает текущего пользователя из БД или `null`.
 * Cookie проверяется криптографически, данные пользователя всегда берутся из БД.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
    const session = await getSession()
    if (!session) return null

    const user = await prisma.user.findUnique({
        where: { id: session.userId },
        select: USER_SELECT,
    })
    if (!user) return null

    const { avatarUpdatedAt, ...rest } = user
    return { ...rest, avatarUrl: avatarUrlFor(user.id, avatarUpdatedAt) }
}

/** Создаёт (перезаписывает) сессионную cookie для пользователя. */
export async function createSession(user: { id: string; role: Role }): Promise<void> {
    const payload: SessionPayload = {
        userId: user.id,
        role: user.role,
        exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
    }

    const cookieStore = await cookies()
    cookieStore.set(SESSION_COOKIE, signSession(payload), {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: SESSION_MAX_AGE_SECONDS,
    })
}

/** Удаляет сессионную cookie. */
export async function destroySession(): Promise<void> {
    const cookieStore = await cookies()
    cookieStore.delete(SESSION_COOKIE)
}

/**
 * Требует авторизации. Иначе — редирект на `/login` с возвратом на исходную страницу.
 * Используется в Server Components.
 */
export async function requireUser(nextPath = '/dashboard'): Promise<SessionUser> {
    const user = await getCurrentUser()
    if (!user) {
        redirect(`/login?next=${encodeURIComponent(nextPath)}`)
    }
    // Пароль, установленный при развёртывании, нужно сменить до доступа к разделам.
    if (user.mustChangePassword && nextPath !== CHANGE_PASSWORD_PATH) {
        redirect(CHANGE_PASSWORD_PATH)
    }
    return user
}

/**
 * Требует авторизации и одной из указанных ролей.
 * Неавторизованного отправляет на `/login`, пользователя без прав — на `/403`.
 */
export async function requireRole(
    allowedRoles: readonly Role[],
    path: string
): Promise<SessionUser> {
    const user = await requireUser(path)
    if (!allowedRoles.includes(user.role)) {
        redirect('/403')
    }
    return user
}
