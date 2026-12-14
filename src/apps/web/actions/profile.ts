'use server'

import { revalidatePath } from 'next/cache'
import {
    changePasswordSchema,
    fieldErrorsFromZod,
    updateNameSchema,
    validateAvatarFile,
    AVATAR_EMPTY_ERROR,
    type ActionResult,
} from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import { hashPassword, verifyPassword } from '@/lib/password'
import { prisma } from '@/lib/prisma'
import { removeUserAvatar, uploadUserAvatar } from '@/lib/supabase-storage'

const AUTH_ERROR = 'Требуется авторизация'
const AVATAR_UPLOAD_ERROR = 'Не удалось загрузить аватар'
const AVATAR_DELETE_ERROR = 'Не удалось удалить фото'

/** Аватар виден в хедере на всех страницах `(dashboard)`, поэтому обновляем и layout. */
function revalidateAvatarViews(): void {
    revalidatePath('/profile')
    revalidatePath('/dashboard', 'layout')
}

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
        data: {
            passwordHash: await hashPassword(parsed.data.newPassword),
            mustChangePassword: false,
        },
    })

    revalidatePath('/profile')
    return { ok: true, message: 'Пароль изменён' }
}

/** Загрузка или замена аватара текущего пользователя. */
export async function uploadAvatarAction(formData: FormData): Promise<ActionResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const file = formData.get('avatar')
    if (!(file instanceof File)) {
        return { ok: false, fieldErrors: { avatar: AVATAR_EMPTY_ERROR } }
    }

    // Валидация до обращения к Storage: при ошибке запрос к хранилищу не отправляется.
    const validation = validateAvatarFile(file)
    if (!validation.ok) {
        return { ok: false, fieldErrors: { avatar: validation.message } }
    }

    try {
        const publicUrl = await uploadUserAvatar(user.id, file, validation.mimeType)
        await prisma.user.update({
            where: { id: user.id },
            data: { avatarUrl: publicUrl },
        })

        revalidateAvatarViews()
        return { ok: true, message: 'Аватар обновлён' }
    } catch {
        return { ok: false, formError: AVATAR_UPLOAD_ERROR }
    }
}

/** Удаление аватара текущего пользователя. */
export async function deleteAvatarAction(): Promise<ActionResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    try {
        await removeUserAvatar(user.id)
        await prisma.user.update({
            where: { id: user.id },
            data: { avatarUrl: null },
        })

        revalidateAvatarViews()
        return { ok: true, message: 'Фото удалено' }
    } catch {
        return { ok: false, formError: AVATAR_DELETE_ERROR }
    }
}
