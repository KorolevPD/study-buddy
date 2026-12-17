'use server'

import { revalidatePath } from 'next/cache'
import {
    createGroupSchema,
    deleteGroupSchema,
    fieldErrorsFromZod,
    updateGroupSchema,
    type ActionResult,
} from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const AUTH_ERROR = 'Требуется авторизация'
const ADMIN_ONLY_ERROR = 'Доступ запрещён'
const GROUP_NOT_FOUND_ERROR = 'Группа не найдена'
const GROUP_DUPLICATE_ERROR = 'Группа с таким названием уже существует'
const GROUP_CREATE_ERROR = 'Не удалось создать группу'
const GROUP_RENAME_ERROR = 'Не удалось переименовать группу'
const GROUP_DELETE_ERROR = 'Не удалось удалить группу'

function isUniqueViolation(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: unknown }).code === 'P2002'
    )
}

function isNotFoundError(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: unknown }).code === 'P2025'
    )
}

async function adminError(): Promise<{ ok: false; formError: string } | null> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }
    if (user.role !== 'ADMIN') {
        return { ok: false, formError: ADMIN_ONLY_ERROR }
    }
    return null
}

function revalidateGroupViews(): void {
    revalidatePath('/admin/groups')
    // Название и наличие группы отображаются в блоке «Информация о студенте».
    revalidatePath('/profile')
}

/** Создание учебной группы администратором (Issue #58). */
export async function createGroupAction(input: unknown): Promise<ActionResult> {
    const denied = await adminError()
    if (denied) return denied

    const parsed = createGroupSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const { name } = parsed.data

    const existing = await prisma.group.findUnique({
        where: { name },
        select: { id: true },
    })
    if (existing) {
        return { ok: false, fieldErrors: { name: GROUP_DUPLICATE_ERROR } }
    }

    try {
        await prisma.group.create({ data: { name } })
    } catch (error) {
        if (isUniqueViolation(error)) {
            return { ok: false, fieldErrors: { name: GROUP_DUPLICATE_ERROR } }
        }
        return { ok: false, formError: GROUP_CREATE_ERROR }
    }

    revalidateGroupViews()
    return { ok: true, message: `Группа «${name}» создана` }
}

/** Переименование учебной группы. Профили студентов читают актуальное название из БД. */
export async function renameGroupAction(input: unknown): Promise<ActionResult> {
    const denied = await adminError()
    if (denied) return denied

    const parsed = updateGroupSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const { id, name } = parsed.data

    const group = await prisma.group.findUnique({
        where: { id },
        select: { id: true, name: true },
    })
    if (!group) {
        return { ok: false, formError: GROUP_NOT_FOUND_ERROR }
    }
    if (group.name === name) {
        return { ok: true, message: 'Название группы не изменилось' }
    }

    const duplicate = await prisma.group.findUnique({
        where: { name },
        select: { id: true },
    })
    if (duplicate && duplicate.id !== id) {
        return { ok: false, fieldErrors: { name: GROUP_DUPLICATE_ERROR } }
    }

    try {
        await prisma.group.update({ where: { id }, data: { name } })
    } catch (error) {
        if (isUniqueViolation(error)) {
            return { ok: false, fieldErrors: { name: GROUP_DUPLICATE_ERROR } }
        }
        if (isNotFoundError(error)) {
            return { ok: false, formError: GROUP_NOT_FOUND_ERROR }
        }
        return { ok: false, formError: GROUP_RENAME_ERROR }
    }

    revalidateGroupViews()
    return { ok: true, message: 'Группа переименована' }
}

/**
 * Удаление учебной группы. Студенты не удаляются: внешний ключ
 * User.groupId с `onDelete: SetNull` переводит их в «Не назначена».
 */
export async function deleteGroupAction(input: unknown): Promise<ActionResult> {
    const denied = await adminError()
    if (denied) return denied

    const parsed = deleteGroupSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    try {
        await prisma.group.delete({ where: { id: parsed.data.id } })
    } catch (error) {
        if (isNotFoundError(error)) {
            return { ok: false, formError: GROUP_NOT_FOUND_ERROR }
        }
        return { ok: false, formError: GROUP_DELETE_ERROR }
    }

    revalidateGroupViews()
    return { ok: true, message: 'Группа удалена' }
}
