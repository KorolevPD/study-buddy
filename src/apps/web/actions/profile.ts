'use server'

import { revalidatePath } from 'next/cache'
import {
    changePasswordSchema,
    fieldErrorsFromZod,
    isPointRecipient,
    studentInfoSchema,
    updateNameSchema,
    validateAvatarFile,
    AVATAR_EMPTY_ERROR,
    type ActionResult,
} from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import { hashPassword, verifyPassword } from '@/lib/password'
import { prisma } from '@/lib/prisma'

const AUTH_ERROR = 'Требуется авторизация'
const AVATAR_UPLOAD_ERROR = 'Не удалось загрузить аватар'
const AVATAR_DELETE_ERROR = 'Не удалось удалить фото'
const GROUP_NOT_FOUND_ERROR = 'Выбранная группа не найдена'
const PROGRAM_NOT_FOUND_ERROR = 'Выбранная программа не найдена'
const STUDENT_INFO_SAVE_ERROR = 'Не удалось сохранить данные. Попробуйте снова.'
const STUDENT_INFO_ROLE_ERROR = 'Информация о студенте доступна только студентам и старостам'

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

/**
 * Сохранение блока «Информация о студенте»: учебная группа и специальность.
 * Обе связи проверяются на существование до записи; при ошибке БД ранее
 * сохранённые значения не меняются (одна атомарная операция update).
 */
export async function updateStudentInfoAction(input: unknown): Promise<ActionResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }
    if (!isPointRecipient(user.role)) {
        return { ok: false, formError: STUDENT_INFO_ROLE_ERROR }
    }

    const parsed = studentInfoSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const { groupId, programId } = parsed.data

    if (groupId !== null) {
        const group = await prisma.group.findUnique({
            where: { id: groupId },
            select: { id: true },
        })
        if (!group) {
            return {
                ok: false,
                formError: GROUP_NOT_FOUND_ERROR,
                fieldErrors: { groupId: GROUP_NOT_FOUND_ERROR },
            }
        }
    }

    if (programId !== null) {
        const program = await prisma.studyProgram.findUnique({
            where: { id: programId },
            select: { id: true },
        })
        if (!program) {
            return {
                ok: false,
                formError: PROGRAM_NOT_FOUND_ERROR,
                fieldErrors: { programId: PROGRAM_NOT_FOUND_ERROR },
            }
        }
    }

    try {
        await prisma.user.update({
            where: { id: user.id },
            data: { groupId, programId },
        })
    } catch {
        return { ok: false, formError: STUDENT_INFO_SAVE_ERROR }
    }

    revalidatePath('/profile')
    return { ok: true, message: 'Данные студента сохранены' }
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

    // Валидация до записи в БД: при ошибке файл не сохраняется, прежний аватар остаётся.
    const validation = validateAvatarFile(file)
    if (!validation.ok) {
        return { ok: false, fieldErrors: { avatar: validation.message } }
    }

    try {
        const bytes = Buffer.from(await file.arrayBuffer())
        // Аватар хранится в БД одной записью пользователя: замена не создаёт дубликатов.
        await prisma.user.update({
            where: { id: user.id },
            data: {
                avatarData: bytes,
                avatarMimeType: validation.mimeType,
                avatarUpdatedAt: new Date(),
            },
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
        await prisma.user.update({
            where: { id: user.id },
            data: { avatarData: null, avatarMimeType: null, avatarUpdatedAt: null },
        })

        revalidateAvatarViews()
        return { ok: true, message: 'Фото удалено' }
    } catch {
        return { ok: false, formError: AVATAR_DELETE_ERROR }
    }
}
