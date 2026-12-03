'use server'

import { revalidatePath } from 'next/cache'
import {
    changePasswordSchema,
    fieldErrorsFromZod,
    updateNameSchema,
    type ActionResult,
} from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import { hashPassword, verifyPassword } from '@/lib/password'
import { prisma } from '@/lib/prisma'

const AUTH_ERROR = 'Требуется авторизация'

/** Изменение имени текущего пользователя. */
export async function updateNameAction(input: unknown): Promise<ActionResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const parsed = updateNameSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    await prisma.user.update({
        where: { id: user.id },
        data: { name: parsed.data.name },
    })

    revalidatePath('/profile')
    return { ok: true, message: 'Имя сохранено' }
}

/** Смена пароля: требуется верный текущий пароль. */
export async function changePasswordAction(input: unknown): Promise<ActionResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const parsed = changePasswordSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const record = await prisma.user.findUnique({
        where: { id: user.id },
        select: { passwordHash: true },
    })
    if (!record || !(await verifyPassword(parsed.data.currentPassword, record.passwordHash))) {
        return { ok: false, fieldErrors: { currentPassword: 'Неверный текущий пароль' } }
    }

    await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(parsed.data.newPassword) },
    })

    revalidatePath('/profile')
    return { ok: true, message: 'Пароль изменён' }
}
