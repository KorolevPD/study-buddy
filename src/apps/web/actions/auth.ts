'use server'

import { revalidatePath } from 'next/cache'
import {
    fieldErrorsFromZod,
    forgotPasswordSchema,
    loginSchema,
    normalizeEmail,
    registerSchema,
    resetPasswordSchema,
    resolveRedirectPath,
    type ActionResult,
} from '@workspace/lib'
import { createSession, destroySession } from '@/lib/auth'
import {
    DEMO_USER_EMAIL,
    DEMO_USER_NAME,
    DEMO_USER_PASSWORD,
    isDemoAccount,
} from '@/lib/demo'
import {
    generateResetToken,
    hashPassword,
    hashResetToken,
    verifyPassword,
} from '@/lib/password'
import { prisma } from '@/lib/prisma'

/** Время жизни ссылки сброса пароля — 1 час. */
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000

/** Нейтральное сообщение, не раскрывающее существование аккаунта. */
const PASSWORD_RESET_MESSAGE = 'Если аккаунт существует, письмо отправлено'

/** Демо-email занят обычным аккаунтом: не меняем его и не открываем сессию. */
const DEMO_EMAIL_TAKEN_ERROR =
    'Демо-вход недоступен: email демо-аккаунта занят другим пользователем'

function isUniqueViolation(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'P2002'
    )
}

function getAppUrl(): string {
    return process.env.APP_URL ?? 'http://localhost:3000'
}

function readNext(value: unknown): string | undefined {
    if (typeof value !== 'object' || value === null) return undefined
    const next = (value as { next?: unknown }).next
    return typeof next === 'string' ? next : undefined
}

/** Регистрация: создаёт пользователя с ролью STUDENT и сразу открывает сессию. */
export async function registerAction(input: unknown): Promise<ActionResult> {
    const parsed = registerSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const email = normalizeEmail(parsed.data.email)
    const existing = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
    })
    if (existing) {
        return { ok: false, fieldErrors: { email: 'Email уже занят' } }
    }

    let user: { id: string; role: 'ADMIN' | 'TEACHER' | 'HEADMAN' | 'STUDENT' }
    try {
        user = await prisma.user.create({
            data: {
                name: parsed.data.name,
                email,
                passwordHash: await hashPassword(parsed.data.password),
                role: 'STUDENT',
            },
            select: { id: true, role: true },
        })
    } catch (error) {
        // Гонка двух одновременных регистраций: уникальный индекс ловит дубликат.
        if (isUniqueViolation(error)) {
            return { ok: false, fieldErrors: { email: 'Email уже занят' } }
        }
        throw error
    }

    await createSession(user)
    revalidatePath('/')

    return { ok: true, redirectTo: '/dashboard' }
}

/** Вход по email и паролю. Общая ошибка не раскрывает, существует ли аккаунт. */
export async function loginAction(input: unknown): Promise<ActionResult> {
    const parsed = loginSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const email = normalizeEmail(parsed.data.email)
    const user = await prisma.user.findUnique({ where: { email } })

    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
        return { ok: false, formError: 'Неверный email или пароль' }
    }

    await createSession({ id: user.id, role: user.role })
    revalidatePath('/')

    return { ok: true, redirectTo: resolveRedirectPath(readNext(input)) }
}

/** Открывает сессию демо-пользователя и возвращает путь на дашборд. */
async function openDemoSession(user: {
    id: string
    role: 'ADMIN' | 'TEACHER' | 'HEADMAN' | 'STUDENT'
}): Promise<ActionResult> {
    await createSession({ id: user.id, role: user.role })
    revalidatePath('/')
    return { ok: true, redirectTo: '/dashboard' }
}

/**
 * Вход в демонстрационный аккаунт без пароля (Issue #78).
 * Идемпотентно создаёт демо-пользователя при отсутствии; существующую запись
 * не перезаписывает. При гонке создания (P2002) повторно читает запись.
 * Пароль демо задан константой на сервере и не возвращается в ответе.
 */
export async function demoLoginAction(): Promise<ActionResult> {
    const existing = await prisma.user.findUnique({
        where: { email: DEMO_USER_EMAIL },
    })

    if (existing) {
        if (!isDemoAccount(existing)) {
            return { ok: false, formError: DEMO_EMAIL_TAKEN_ERROR }
        }
        return openDemoSession(existing)
    }

    let user: {
        id: string
        role: 'ADMIN' | 'TEACHER' | 'HEADMAN' | 'STUDENT'
    }
    try {
        user = await prisma.user.create({
            data: {
                name: DEMO_USER_NAME,
                email: DEMO_USER_EMAIL,
                passwordHash: await hashPassword(DEMO_USER_PASSWORD),
                role: 'STUDENT',
                groupId: null,
                mustChangePassword: false,
            },
            select: { id: true, role: true },
        })
    } catch (error) {
        // Одновременный двойной клик или гонка с регистрацией: уникальный email.
        if (!isUniqueViolation(error)) {
            throw error
        }
        const raced = await prisma.user.findUnique({
            where: { email: DEMO_USER_EMAIL },
        })
        if (!raced) {
            throw error
        }
        if (!isDemoAccount(raced)) {
            return { ok: false, formError: DEMO_EMAIL_TAKEN_ERROR }
        }
        return openDemoSession(raced)
    }

    return openDemoSession(user)
}

/** Выход: удаляет сессионную cookie. */
export async function logoutAction(): Promise<ActionResult> {
    await destroySession()
    revalidatePath('/')
    return { ok: true, redirectTo: '/login' }
}

/**
 * Запрос сброса пароля. Ответ всегда нейтральный, чтобы нельзя было перебрать аккаунты.
 * В dev возвращается ссылка для ручной проверки (в production — только отправка письма).
 */
export async function requestPasswordResetAction(input: unknown): Promise<ActionResult> {
    const parsed = forgotPasswordSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const email = normalizeEmail(parsed.data.email)
    const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
    })

    let devResetUrl: string | undefined

    if (user) {
        const rawToken = generateResetToken()
        const tokenHash = hashResetToken(rawToken)
        const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS)

        // Новый запрос инвалидирует предыдущие неиспользованные ссылки.
        await prisma.passwordResetToken.deleteMany({
            where: { userId: user.id, usedAt: null },
        })
        await prisma.passwordResetToken.create({
            data: { tokenHash, userId: user.id, expiresAt },
        })

        const resetUrl = `${getAppUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`
        if (process.env.NODE_ENV !== 'production') {
            console.info('[auth] Ссылка сброса пароля:', resetUrl)
            devResetUrl = resetUrl
        }
        // Здесь в будущем будет вызов провайдера отправки писем.
    }

    return { ok: true, message: PASSWORD_RESET_MESSAGE, devResetUrl }
}

/** Установка нового пароля по одноразовому токену из письма. */
export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
    const parsed = resetPasswordSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const tokenHash = hashResetToken(parsed.data.token)
    const resetToken = await prisma.passwordResetToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, usedAt: true, expiresAt: true },
    })

    if (
        !resetToken ||
        resetToken.usedAt !== null ||
        resetToken.expiresAt.getTime() <= Date.now()
    ) {
        return { ok: false, formError: 'Ссылка недействительна или истекла' }
    }

    const passwordHash = await hashPassword(parsed.data.password)

    await prisma.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash },
    })
    await prisma.passwordResetToken.update({
        where: { id: resetToken.id },
        data: { usedAt: new Date() },
    })
    // Остальные ссылки пользователя тоже становятся недействительными.
    await prisma.passwordResetToken.deleteMany({
        where: { userId: resetToken.userId, usedAt: null },
    })

    revalidatePath('/')

    return { ok: true, redirectTo: '/login?reset=1' }
}
