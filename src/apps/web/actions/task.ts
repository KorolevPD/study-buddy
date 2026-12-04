'use server'

import { revalidatePath } from 'next/cache'
import {
    createTaskSchema,
    deleteTaskSchema,
    fieldErrorsFromZod,
    parseIsoDate,
    taskRangeSchema,
    updateTaskPeriodSchema,
    updateTaskSchema,
    type TaskListResult,
    type TaskMutationResult,
} from '@workspace/lib'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { listTasksForUser, toCalendarTask } from '@/lib/task-queries'

const AUTH_ERROR = 'Требуется авторизация'
const ACCESS_ERROR = 'Нет доступа к задаче'
const SAVE_ERROR = 'Не удалось сохранить задачу'
const DELETE_ERROR = 'Не удалось удалить задачу'
const LOAD_ERROR = 'Не удалось загрузить задачи'

/** Пустое описание храним как `null`, а не как пустую строку. */
function normalizeDescription(description: string): string | null {
    return description.length > 0 ? description : null
}

/** Создание задачи, принадлежащей текущему пользователю. */
export async function createTaskAction(input: unknown): Promise<TaskMutationResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const parsed = createTaskSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    try {
        const task = await prisma.task.create({
            data: {
                userId: user.id,
                title: parsed.data.title,
                description: normalizeDescription(parsed.data.description),
                startDate: parseIsoDate(parsed.data.startDate),
                endDate: parseIsoDate(parsed.data.endDate),
            },
        })

        revalidatePath('/calendar')
        return {
            ok: true,
            task: toCalendarTask(task),
            message: 'Задача создана',
        }
    } catch {
        return { ok: false, formError: SAVE_ERROR }
    }
}

/** Редактирование своей задачи. Чужая задача не изменяется. */
export async function updateTaskAction(input: unknown): Promise<TaskMutationResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const parsed = updateTaskSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    try {
        // `userId` в условии — атомарная проверка владельца на уровне запроса.
        const { count } = await prisma.task.updateMany({
            where: { id: parsed.data.id, userId: user.id },
            data: {
                title: parsed.data.title,
                description: normalizeDescription(parsed.data.description),
                startDate: parseIsoDate(parsed.data.startDate),
                endDate: parseIsoDate(parsed.data.endDate),
            },
        })

        if (count === 0) {
            return { ok: false, formError: ACCESS_ERROR }
        }

        const task = await prisma.task.findFirst({
            where: { id: parsed.data.id, userId: user.id },
        })
        if (!task) {
            return { ok: false, formError: ACCESS_ERROR }
        }

        revalidatePath('/calendar')
        return {
            ok: true,
            task: toCalendarTask(task),
            message: 'Задача сохранена',
        }
    } catch {
        return { ok: false, formError: SAVE_ERROR }
    }
}

/** Обновление только периода своей задачи (drag/resize на календаре). */
export async function updateTaskPeriodAction(input: unknown): Promise<TaskMutationResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const parsed = updateTaskPeriodSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    try {
        // `userId` в условии — атомарная проверка владельца на уровне запроса.
        const { count } = await prisma.task.updateMany({
            where: { id: parsed.data.id, userId: user.id },
            data: {
                startDate: parseIsoDate(parsed.data.startDate),
                endDate: parseIsoDate(parsed.data.endDate),
            },
        })

        if (count === 0) {
            return { ok: false, formError: ACCESS_ERROR }
        }

        const task = await prisma.task.findFirst({
            where: { id: parsed.data.id, userId: user.id },
        })
        if (!task) {
            return { ok: false, formError: ACCESS_ERROR }
        }

        revalidatePath('/calendar')
        return {
            ok: true,
            task: toCalendarTask(task),
            message: 'Даты задачи сохранены',
        }
    } catch {
        return { ok: false, formError: SAVE_ERROR }
    }
}

/** Удаление своей задачи. Чужая задача не удаляется. */
export async function deleteTaskAction(input: unknown): Promise<TaskMutationResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const parsed = deleteTaskSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    try {
        const { count } = await prisma.task.deleteMany({
            where: { id: parsed.data.id, userId: user.id },
        })

        if (count === 0) {
            return { ok: false, formError: ACCESS_ERROR }
        }

        revalidatePath('/calendar')
        return { ok: true, message: 'Задача удалена' }
    } catch {
        return { ok: false, formError: DELETE_ERROR }
    }
}

/** Задачи текущего пользователя, пересекающиеся с видимым диапазоном календаря. */
export async function getTasksAction(input: unknown): Promise<TaskListResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const parsed = taskRangeSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, formError: 'Некорректный период' }
    }

    try {
        const tasks = await listTasksForUser(
            user.id,
            parsed.data.startDate,
            parsed.data.endDate
        )
        return { ok: true, tasks }
    } catch {
        return { ok: false, formError: LOAD_ERROR }
    }
}
