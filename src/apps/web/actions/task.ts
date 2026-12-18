'use server'

import { revalidatePath } from 'next/cache'
import {
    GROUP_TASK_MANAGER_ROLES,
    POINT_RECIPIENT_ROLES,
    TASK_ATTACHMENT_MAX_COUNT,
    TASK_ATTACHMENT_TOTAL_MAX_SIZE_BYTES,
    canChooseTaskGroup,
    canCloseTaskWithPoints,
    canCreateGroupTask,
    canEditTask,
    canManageTaskPoints,
    closeTaskSchema,
    createTaskSchema,
    deleteTaskAttachmentSchema,
    deleteTaskSchema,
    estimateTaskPointsSchema,
    fieldErrorsFromZod,
    parseIsoDate,
    taskRangeSchema,
    updateTaskPeriodSchema,
    updateTaskSchema,
    validateTaskAttachmentFile,
    validateTaskAttachmentSignature,
    type PointRecipient,
    type TaskListResult,
    type TaskMutationResult,
    type TaskPointsEstimateResult,
    type TaskViewer,
} from '@workspace/lib'
import { getCurrentUser, type SessionUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { listTasksForUser, toCalendarTask } from '@/lib/task-queries'
import { getAIProvider } from '@/lib/ai/provider'
import {
    recognitionErrorKind,
    recognizeImageText,
} from '@/lib/ai/recognition'
import {
    estimateTaskPoints,
    pointsEstimateErrorKind,
} from '@/lib/ai/points-estimate'
import { STORE_PRODUCTS } from '@/lib/store-products'

const AUTH_ERROR = 'Требуется авторизация'
const ACCESS_ERROR = 'Нет доступа к задаче'
const SAVE_ERROR = 'Не удалось сохранить задачу'
const DELETE_ERROR = 'Не удалось удалить задачу'
const LOAD_ERROR = 'Не удалось загрузить задачи'
const RECOGNITION_CONFIG_ERROR = 'ИИ-помощник не настроен. Сообщите администратору.'
const POINTS_CONFIG_ERROR = 'ИИ-помощник не настроен. Сообщите администратору.'
const POINTS_PROVIDER_ERROR =
    'Не удалось получить оценку поинтов. Попробуйте ещё раз или укажите поинты вручную.'
const POINTS_ACCESS_ERROR = 'Только преподаватель или администратор может оценивать поинты'
const GROUP_NOT_FOUND_ERROR = 'Группа не найдена'
const CLOSE_ACCESS_ERROR = 'Недостаточно прав для закрытия задания'
const CLOSE_UNAVAILABLE_ERROR = 'Задание уже закрыто или недоступно для закрытия'
const CLOSE_RECIPIENTS_ERROR = 'Выберите получателей из участников группы'
const CLOSE_ERROR = 'Не удалось закрыть задание'

/** Метаданные вложения: байты (`data`) не возвращаются в UI. */
const ATTACHMENT_SELECT = {
    id: true,
    mimeType: true,
    sizeBytes: true,
    position: true,
} as const

const TASK_SELECT = {
    id: true,
    userId: true,
    groupId: true,
    title: true,
    description: true,
    startDate: true,
    endDate: true,
    points: true,
    status: true,
    attachments: {
        select: ATTACHMENT_SELECT,
        orderBy: { position: 'asc' as const },
    },
} as const

/** Результат распознавания текста с изображения до сохранения задания. */
export type TaskRecognitionResult =
    | { ok: true; text: string; tokensUsed: number; estimated: boolean }
    | { ok: false; formError: string }

/** Получатели поинтов для диалога закрытия задания (Issue #90). */
export type PointRecipientsResult =
    | { ok: true; recipients: PointRecipient[] }
    | { ok: false; formError: string }

interface PreparedAttachment {
    data: Buffer
    mimeType: string
    sizeBytes: number
    position: number
}

function viewerOf(user: SessionUser): TaskViewer {
    return { id: user.id, role: user.role, groupId: user.groupId }
}

/** Пустое описание храним как `null`, а не как пустую строку. */
function normalizeDescription(description: string): string | null {
    return description.length > 0 ? description : null
}

function isFormData(input: unknown): input is FormData {
    return typeof FormData !== 'undefined' && input instanceof FormData
}

/**
 * Ограничение записи по роли: студент и староста меняют только своё,
 * TEACHER/ADMIN — ещё и существующие групповые задания (Issue #59).
 * Для студента условие совпадает с прежним `{ id, userId }`.
 */
function editScope(
    user: SessionUser
):
    | { userId: string }
    | { OR: Array<{ userId: string } | { groupId: { not: null } }> } {
    if ((GROUP_TASK_MANAGER_ROLES as readonly string[]).includes(user.role)) {
        return { OR: [{ userId: user.id }, { groupId: { not: null } }] }
    }
    return { userId: user.id }
}

type GroupResolution =
    | { ok: true; groupId: string | null | undefined }
    | { ok: false; fieldErrors: Record<string, string> }

/**
 * Определяет группу задания (Issue #81).
 *
 * TEACHER/ADMIN могут выбрать любую существующую группу (`groupId`), а пустое
 * значение означает личную задачу. HEADMAN по-прежнему может создать задание
 * только для своей группы через `groupForAll`. Студент группу не задаёт.
 */
async function resolveGroupId(
    user: SessionUser,
    data: { groupForAll: boolean; groupId?: string | null }
): Promise<GroupResolution> {
    if (canChooseTaskGroup(user.role)) {
        if (data.groupId !== undefined) {
            if (data.groupId === null) return { ok: true, groupId: null }
            const group = await prisma.group.findUnique({
                where: { id: data.groupId },
                select: { id: true },
            })
            if (!group) {
                return { ok: false, fieldErrors: { groupId: GROUP_NOT_FOUND_ERROR } }
            }
            return { ok: true, groupId: data.groupId }
        }
        // Совместимость со старым контрактом без явного groupId.
        return {
            ok: true,
            groupId: data.groupForAll && user.groupId ? user.groupId : null,
        }
    }

    if (canCreateGroupTask(user.role)) {
        return {
            ok: true,
            groupId: data.groupForAll && user.groupId ? user.groupId : null,
        }
    }

    return { ok: true, groupId: undefined }
}

/**
 * Поинты может задавать только TEACHER/ADMIN и только для группового задания.
 * Для личной задачи поинты сбрасываются в null (Issue #81).
 */
function pointsDataFor(
    user: SessionUser,
    points: number | null | undefined,
    groupId: string | null | undefined
): { points?: number | null } {
    if (!canManageTaskPoints(user.role) || points === undefined) return {}
    if (!groupId) return { points: null }
    return { points }
}

function readFormValues(formData: FormData): Record<string, unknown> {
    const groupValue = formData.get('groupForAll')
    const groupIdValue = formData.has('groupId') ? formData.get('groupId') : undefined
    const pointsValue = formData.has('points') ? formData.get('points') : undefined
    return {
        id: formData.get('id') ?? undefined,
        title: formData.get('title') ?? '',
        description: formData.get('description') ?? '',
        startDate: formData.get('startDate') ?? '',
        endDate: formData.get('endDate') ?? '',
        groupForAll:
            groupValue === 'true' || groupValue === 'on' || groupValue === '1',
        ...(groupIdValue !== undefined
            ? { groupId: typeof groupIdValue === 'string' ? groupIdValue : '' }
            : {}),
        ...(pointsValue !== undefined
            ? { points: typeof pointsValue === 'string' ? pointsValue : '' }
            : {}),
    }
}

function readFormFiles(formData: FormData): File[] {
    return formData
        .getAll('attachments')
        .filter((value): value is File => value instanceof File && value.size > 0)
}

/**
 * Готовит вложения к записи.
 *
 * Ошибки типа и сигнатуры не блокируют сохранение задания: такие файлы
 * пропускаются с понятным предупреждением, а задание сохраняется без них.
 * Превышение количества или суммарного размера — ошибка всей формы:
 * пользователь должен убрать лишние файлы, частично записанных данных нет.
 */
async function prepareAttachments(
    files: readonly File[],
    existingCount = 0,
    existingTotalBytes = 0
): Promise<
    | { ok: true; attachments: PreparedAttachment[]; warnings: string[] }
    | { ok: false; message: string }
> {
    if (files.length === 0) return { ok: true, attachments: [], warnings: [] }

    if (existingCount + files.length > TASK_ATTACHMENT_MAX_COUNT) {
        return {
            ok: false,
            message: `К заданию можно прикрепить не больше ${TASK_ATTACHMENT_MAX_COUNT} изображений`,
        }
    }

    const warnings: string[] = []
    const candidates: Array<{
        bytes: Uint8Array
        mimeType: string
    }> = []

    for (const file of files) {
        const declared = validateTaskAttachmentFile(file)
        if (!declared.ok) {
            // Неподдерживаемый формат отклоняем поштучно, остальное сохраняем.
            warnings.push(declared.message)
            continue
        }

        const bytes = new Uint8Array(await file.arrayBuffer())
        const signature = validateTaskAttachmentSignature(declared.mimeType, bytes)
        if (!signature.ok) {
            warnings.push(signature.message)
            continue
        }

        candidates.push({ bytes, mimeType: signature.mimeType })
    }

    const totalBytes = candidates.reduce(
        (total, candidate) => total + candidate.bytes.byteLength,
        existingTotalBytes
    )
    if (totalBytes > TASK_ATTACHMENT_TOTAL_MAX_SIZE_BYTES) {
        return {
            ok: false,
            message: 'Суммарный размер изображений не должен превышать 15 МБ',
        }
    }

    return {
        ok: true,
        warnings,
        attachments: candidates.map((candidate, index) => ({
            data: Buffer.from(candidate.bytes),
            mimeType: candidate.mimeType,
            sizeBytes: candidate.bytes.byteLength,
            position: existingCount + index,
        })),
    }
}

function saveMessage(base: string, warnings: readonly string[]): string {
    return warnings.length === 0 ? base : `${base}. Вложения отклонены: ${warnings[0]}`
}

/** Создание задачи, принадлежащей текущему пользователю или его группе. */
export async function createTaskAction(input: unknown): Promise<TaskMutationResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const formData = isFormData(input) ? input : null
    const raw = formData ? readFormValues(formData) : input
    const files = formData ? readFormFiles(formData) : []

    const parsed = createTaskSchema.safeParse(raw)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    const prepared = await prepareAttachments(files)
    if (!prepared.ok) {
        return { ok: false, formError: prepared.message }
    }

    try {
        const groupResolution = await resolveGroupId(user, parsed.data)
        if (!groupResolution.ok) {
            return { ok: false, fieldErrors: groupResolution.fieldErrors }
        }
        const groupId = groupResolution.groupId
        const task = await prisma.task.create({
            data: {
                userId: user.id,
                ...(groupId !== undefined ? { groupId } : {}),
                ...pointsDataFor(user, parsed.data.points, groupId),
                title: parsed.data.title,
                description: normalizeDescription(parsed.data.description),
                startDate: parseIsoDate(parsed.data.startDate),
                endDate: parseIsoDate(parsed.data.endDate),
                ...(prepared.attachments.length > 0
                    ? { attachments: { create: prepared.attachments } }
                    : {}),
            },
            select: TASK_SELECT,
        })

        revalidatePath('/calendar')
        return {
            ok: true,
            task: toCalendarTask(task, viewerOf(user)),
            message: saveMessage('Задача создана', prepared.warnings),
        }
    } catch {
        return { ok: false, formError: SAVE_ERROR }
    }
}

/** Редактирование доступной задачи. Чужая личная задача не изменяется. */
export async function updateTaskAction(input: unknown): Promise<TaskMutationResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const formData = isFormData(input) ? input : null
    const raw = formData ? readFormValues(formData) : input
    const files = formData ? readFormFiles(formData) : []

    const parsed = updateTaskSchema.safeParse(raw)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    try {
        const groupResolution = await resolveGroupId(user, parsed.data)
        if (!groupResolution.ok) {
            return { ok: false, fieldErrors: groupResolution.fieldErrors }
        }
        const groupId = groupResolution.groupId

        if (!formData) {
            // Совместимость с прежним контрактом без файлов: условие доступа
            // остаётся в `where` одного атомарного `updateMany`.
            const { count } = await prisma.task.updateMany({
                where: { id: parsed.data.id, ...editScope(user) },
                data: {
                    title: parsed.data.title,
                    description: normalizeDescription(parsed.data.description),
                    startDate: parseIsoDate(parsed.data.startDate),
                    endDate: parseIsoDate(parsed.data.endDate),
                    ...(groupId !== undefined ? { groupId } : {}),
                    ...pointsDataFor(user, parsed.data.points, groupId),
                },
            })

            if (count === 0) {
                return { ok: false, formError: ACCESS_ERROR }
            }

            const task = await prisma.task.findFirst({
                where: { id: parsed.data.id, ...editScope(user) },
                select: TASK_SELECT,
            })
            if (!task) {
                return { ok: false, formError: ACCESS_ERROR }
            }

            revalidatePath('/calendar')
            return {
                ok: true,
                task: toCalendarTask(task, viewerOf(user)),
                message: 'Задача сохранена',
            }
        }

        const existing = await prisma.task.findFirst({
            where: { id: parsed.data.id, ...editScope(user) },
            select: {
                id: true,
                userId: true,
                groupId: true,
                attachments: { select: { id: true, sizeBytes: true } },
            },
        })
        if (!existing) {
            return { ok: false, formError: ACCESS_ERROR }
        }
        if (!canEditTask(viewerOf(user), existing)) {
            return { ok: false, formError: ACCESS_ERROR }
        }

        const existingTotalBytes = existing.attachments.reduce(
            (total, attachment) => total + attachment.sizeBytes,
            0
        )
        const prepared = await prepareAttachments(
            files,
            existing.attachments.length,
            existingTotalBytes
        )
        if (!prepared.ok) {
            return { ok: false, formError: prepared.message }
        }

        const data = {
            title: parsed.data.title,
            description: normalizeDescription(parsed.data.description),
            startDate: parseIsoDate(parsed.data.startDate),
            endDate: parseIsoDate(parsed.data.endDate),
            ...(groupId !== undefined ? { groupId } : {}),
            ...pointsDataFor(user, parsed.data.points, groupId),
        }

        const task =
            prepared.attachments.length > 0
                ? await prisma.$transaction(async (transaction) => {
                      return transaction.task.update({
                          where: { id: parsed.data.id },
                          data: {
                              ...data,
                              attachments: { create: prepared.attachments },
                          },
                          select: TASK_SELECT,
                      })
                  })
                : await prisma.task.update({
                      where: { id: parsed.data.id },
                      data,
                      select: TASK_SELECT,
                  })

        revalidatePath('/calendar')
        return {
            ok: true,
            task: toCalendarTask(task, viewerOf(user)),
            message: saveMessage('Задача сохранена', prepared.warnings),
        }
    } catch {
        return { ok: false, formError: SAVE_ERROR }
    }
}

/** Обновление только периода доступной задачи (drag/resize на календаре). */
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
        // Условие доступа в `where` — атомарная проверка на уровне запроса.
        const { count } = await prisma.task.updateMany({
            where: { id: parsed.data.id, ...editScope(user) },
            data: {
                startDate: parseIsoDate(parsed.data.startDate),
                endDate: parseIsoDate(parsed.data.endDate),
            },
        })

        if (count === 0) {
            return { ok: false, formError: ACCESS_ERROR }
        }

        const task = await prisma.task.findFirst({
            where: { id: parsed.data.id, ...editScope(user) },
            select: TASK_SELECT,
        })
        if (!task) {
            return { ok: false, formError: ACCESS_ERROR }
        }

        revalidatePath('/calendar')
        return {
            ok: true,
            task: toCalendarTask(task, viewerOf(user)),
            message: 'Даты задачи сохранены',
        }
    } catch {
        return { ok: false, formError: SAVE_ERROR }
    }
}

/** Удаление доступной задачи. Чужая личная задача не удаляется. */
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
            where: { id: parsed.data.id, ...editScope(user) },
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

/**
 * Удаление одного вложения в форме редактирования. Проверяет доступ к
 * заданию: после удаления URL файла начинает отдавать 404 (Issue #59).
 */
export async function deleteTaskAttachmentAction(input: unknown): Promise<TaskMutationResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const parsed = deleteTaskAttachmentSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
    }

    try {
        const task = await prisma.task.findFirst({
            where: { id: parsed.data.taskId, ...editScope(user) },
            select: { id: true, userId: true, groupId: true },
        })
        if (!task || !canEditTask(viewerOf(user), task)) {
            return { ok: false, formError: ACCESS_ERROR }
        }

        const { count } = await prisma.taskAttachment.deleteMany({
            where: { id: parsed.data.attachmentId, taskId: parsed.data.taskId },
        })
        if (count === 0) {
            return { ok: false, formError: 'Вложение не найдено' }
        }

        revalidatePath('/calendar')
        return { ok: true, message: 'Вложение удалено' }
    } catch {
        return { ok: false, formError: 'Не удалось удалить вложение' }
    }
}

/**
 * Распознавание текста с изображения до сохранения задания (Issue #59).
 * Файл в БД не пишется: клиент получает только текст для поля «Описание».
 */
export async function recognizeTaskImageAction(
    formData: FormData
): Promise<TaskRecognitionResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }

    const file = formData.get('file')
    if (!(file instanceof File)) {
        return { ok: false, formError: 'Выберите изображение для распознавания' }
    }

    const declared = validateTaskAttachmentFile(file)
    if (!declared.ok) {
        return { ok: false, formError: declared.message }
    }

    const bytes = new Uint8Array(await file.arrayBuffer())
    const signature = validateTaskAttachmentSignature(declared.mimeType, bytes)
    if (!signature.ok) {
        return { ok: false, formError: signature.message }
    }

    let provider
    try {
        provider = getAIProvider()
    } catch {
        return { ok: false, formError: RECOGNITION_CONFIG_ERROR }
    }

    const taskIdValue = formData.get('taskId')
    const taskId =
        typeof taskIdValue === 'string' && taskIdValue.length > 0 ? taskIdValue : null

    try {
        const result = await recognizeImageText({
            userId: user.id,
            bytes,
            mimeType: signature.mimeType,
            provider,
            taskId,
        })
        return { ok: true, ...result }
    } catch (error) {
        // Для доменных ошибок показываем понятный текст с моментом сброса
        // лимита; технические детали провайдера не раскрываем.
        const kind = recognitionErrorKind(error)
        return {
            ok: false,
            formError:
                kind === 'provider_error'
                    ? 'Не удалось распознать текст на изображении. Попробуйте ещё раз.'
                    : (error as Error).message,
        }
    }
}

/**
 * ИИ-оценка поинтов задания (Issue #81): анализирует название и описание,
 * ориентируется на стоимость товаров магазина и поинты существующих заданий.
 * Возвращает предложенное число и обоснование; поле поинтов остаётся ручным.
 */
export async function estimateTaskPointsAction(
    input: unknown
): Promise<TaskPointsEstimateResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }
    if (!canManageTaskPoints(user.role)) {
        return { ok: false, formError: POINTS_ACCESS_ERROR }
    }

    const parsed = estimateTaskPointsSchema.safeParse(input)
    if (!parsed.success) {
        return {
            ok: false,
            formError:
                parsed.error.issues[0]?.message ??
                'Заполните название и описание задания',
        }
    }

    let provider
    try {
        provider = getAIProvider()
    } catch {
        return { ok: false, formError: POINTS_CONFIG_ERROR }
    }

    try {
        const existingTasks = await prisma.task.findMany({
            where: { points: { gt: 0 } },
            select: { title: true, points: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
        })

        const result = await estimateTaskPoints({
            userId: user.id,
            title: parsed.data.title,
            description: parsed.data.description,
            storeProducts: STORE_PRODUCTS,
            existingTasks: existingTasks
                .filter((task): task is { title: string; points: number } =>
                    typeof task.points === 'number' && task.points > 0
                )
                .map((task) => ({ title: task.title, points: task.points })),
            provider,
        })

        return { ok: true, points: result.points, reasoning: result.reasoning }
    } catch (error) {
        const kind = pointsEstimateErrorKind(error)
        if (kind === 'provider_error') {
            return { ok: false, formError: POINTS_PROVIDER_ERROR }
        }
        return { ok: false, formError: (error as Error).message }
    }
}

/**
 * Закрытие группового задания с поинтами (Issue #81, #88): TEACHER/ADMIN
 * переводит задание в статус CLOSED и начисляет поинты только выбранным
 * получателям из числа STUDENT/HEADMAN группы. Поинты доступны сразу.
 * Пустой список и чужие id отклоняются до изменения статуса; повторное
 * закрытие отклоняется атомарным условием `status = OPEN` и уникальностью
 * `PointTransaction(taskId, userId)`.
 */
export async function closeTaskAction(input: unknown): Promise<TaskMutationResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }
    if (!canManageTaskPoints(user.role)) {
        return { ok: false, formError: CLOSE_ACCESS_ERROR }
    }

    const parsed = closeTaskSchema.safeParse(input)
    if (!parsed.success) {
        return {
            ok: false,
            formError: parsed.error.issues[0]?.message ?? CLOSE_ERROR,
            fieldErrors: fieldErrorsFromZod(parsed.error),
        }
    }

    const { id, recipientIds } = parsed.data

    try {
        const now = new Date()
        const result = await prisma.$transaction(async (transaction) => {
            const task = await transaction.task.findUnique({
                where: { id },
                select: { id: true, groupId: true, points: true },
            })
            if (!task || !task.groupId || !task.points || task.points <= 0) {
                return { ok: false as const, formError: CLOSE_UNAVAILABLE_ERROR }
            }

            const recipients = await transaction.user.findMany({
                where: {
                    id: { in: recipientIds },
                    groupId: task.groupId,
                    role: { in: [...POINT_RECIPIENT_ROLES] },
                },
                select: { id: true },
            })
            if (recipients.length !== recipientIds.length) {
                return { ok: false as const, formError: CLOSE_RECIPIENTS_ERROR }
            }

            const { count } = await transaction.task.updateMany({
                where: {
                    id,
                    groupId: { not: null },
                    points: { gt: 0 },
                    status: 'OPEN',
                },
                data: { status: 'CLOSED', closedAt: now },
            })
            if (count === 0) {
                return { ok: false as const, formError: CLOSE_UNAVAILABLE_ERROR }
            }

            const points = task.points
            const validRecipientIds = recipients.map((recipient) => recipient.id)
            await transaction.pointTransaction.createMany({
                data: validRecipientIds.map((userId) => ({
                    userId,
                    taskId: task.id,
                    amount: points,
                    availableAt: now,
                })),
            })
            await transaction.user.updateMany({
                where: { id: { in: validRecipientIds } },
                data: { pointsBalance: { increment: points } },
            })

            return {
                ok: true as const,
                message: `Задание закрыто. Поинты начислены: ${validRecipientIds.length}`,
            }
        })

        if (!result.ok) {
            return result
        }

        revalidatePath('/calendar')
        revalidatePath(`/tasks/${id}`)
        revalidatePath('/dashboard')
        revalidatePath('/profile')
        revalidatePath('/store')
        revalidatePath('/teacher')
        return { ok: true, message: result.message }
    } catch {
        return { ok: false, formError: CLOSE_ERROR }
    }
}

/**
 * Участники группы задания, которым можно начислить поинты при закрытии.
 * Нужны модальному окну задачи, открытому из календаря или дашборда, где
 * список участников заранее неизвестен.
 */
export async function getPointRecipientsAction(taskId: unknown): Promise<PointRecipientsResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: AUTH_ERROR }
    }
    if (!canManageTaskPoints(user.role)) {
        return { ok: false, formError: POINTS_ACCESS_ERROR }
    }
    if (typeof taskId !== 'string' || taskId.length === 0) {
        return { ok: false, formError: CLOSE_UNAVAILABLE_ERROR }
    }

    try {
        const task = await prisma.task.findUnique({
            where: { id: taskId },
            select: {
                id: true,
                userId: true,
                groupId: true,
                points: true,
                status: true,
            },
        })
        if (
            !task ||
            !canCloseTaskWithPoints(
                { role: user.role },
                {
                    userId: task.userId,
                    groupId: task.groupId,
                    points: task.points,
                    status: task.status,
                }
            )
        ) {
            return { ok: false, formError: CLOSE_UNAVAILABLE_ERROR }
        }

        const members = await prisma.user.findMany({
            where: {
                groupId: task.groupId,
                role: { in: [...POINT_RECIPIENT_ROLES] },
            },
            select: { id: true, name: true, role: true },
            orderBy: { name: 'asc' },
        })

        return {
            ok: true,
            recipients: members.map((member) => ({
                id: member.id,
                name: member.name,
                role: member.role === 'HEADMAN' ? 'HEADMAN' : 'STUDENT',
            })),
        }
    } catch {
        return { ok: false, formError: CLOSE_ERROR }
    }
}

/** Задачи, видимые пользователю и пересекающиеся с диапазоном календаря. */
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
            viewerOf(user),
            parsed.data.startDate,
            parsed.data.endDate
        )
        return { ok: true, tasks }
    } catch {
        return { ok: false, formError: LOAD_ERROR }
    }
}
