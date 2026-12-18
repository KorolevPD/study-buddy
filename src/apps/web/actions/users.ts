'use server'

import { revalidatePath } from 'next/cache'
import {
    fieldErrorsFromZod,
    updateUserRoleSchema,
    type ActionResult,
} from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const ADMIN_ONLY_ERROR = 'Доступ запрещён'
const AUTH_ERROR = 'Требуется авторизация'
const SELF_ROLE_ERROR = 'Нельзя изменить собственную роль'
const USER_NOT_FOUND_ERROR = 'Пользователь не найден'
const LAST_ADMIN_ERROR = 'Нельзя оставить систему без администратора'

/**
 * Смена роли пользователя администратором.
 * Защищает систему от потери доступа: нельзя менять свою роль и понизить последнего ADMIN.
 */
export async function updateUserRoleAction(input: unknown): Promise<ActionResult> {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
        return { ok: false, formError: AUTH_ERROR }
    }
    if (currentUser.role !== 'ADMIN') {
        return { ok: false, formError: ADMIN_ONLY_ERROR }
    }

    const parsed = updateUserRoleSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const { userId, role } = parsed.data
    if (userId === currentUser.id) {
        return { ok: false, formError: SELF_ROLE_ERROR }
    }

    const target = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true },
    })
    if (!target) {
        return { ok: false, formError: USER_NOT_FOUND_ERROR }
    }

    if (target.role === 'ADMIN' && role !== 'ADMIN') {
        const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } })
        if (adminCount <= 1) {
            return { ok: false, formError: LAST_ADMIN_ERROR }
        }
    }

    await prisma.user.update({
        where: { id: userId },
        data: { role },
    })

    revalidatePath('/admin/users')
    return { ok: true, message: 'Роль обновлена' }
}
