import { z } from 'zod'
import { TASK_POINTS_MAX, TASK_POINTS_MIN } from '../constants'
import { isValidIsoDate } from '../utils/date'

export const TASK_TITLE_MIN_LENGTH = 3
export const TASK_TITLE_MAX_LENGTH = 120
/**
 * Максимальная длина описания задачи. Увеличена до 5000 (Issue #59), чтобы
 * распознанный с изображения текст помещался в валидацию.
 */
export const TASK_DESCRIPTION_MAX_LENGTH = 5000

/** Метаданные вложения задания: байты по спискам и календарю не передаются. */
export interface TaskAttachmentMeta {
    id: string
    mimeType: string
    sizeBytes: number
    position: number
}

/** Статус закрытия задания (Issue #81). */
export type TaskStatus = 'OPEN' | 'CLOSED'

/** Участник группы, которому можно начислить поинты при закрытии задания (Issue #88). */
export interface PointRecipient {
    id: string
    name: string
    role: 'STUDENT' | 'HEADMAN'
}

/** Ошибка закрытия задания без выбранных получателей (Issue #88). */
export const CLOSE_TASK_NO_RECIPIENTS_ERROR = 'Выберите хотя бы одного студента'

/** Задача в том виде, в котором она передаётся из Server Actions в UI. */
export interface CalendarTask {
    id: string
    title: string
    description: string | null
    /** Календарная дата начала, `YYYY-MM-DD`. */
    startDate: string
    /** Календарная дата окончания, `YYYY-MM-DD`. */
    endDate: string
    /**
     * `null` — личная задача; иначе групповое задание (Issue #59).
     * Необязательное поле сохраняет совместимость со старыми фикстурами.
     */
    groupId?: string | null
    /**
     * Может ли текущий пользователь редактировать и удалять задачу.
     * `undefined` трактуется как «можно» для обратной совместимости.
     */
    canEdit?: boolean
    /** Метаданные изображений без байтов: превью грузятся отдельным маршрутом. */
    attachments?: TaskAttachmentMeta[]
    /** Поинты за задание (Issue #81); `null` — задание без поинтов. */
    points?: number | null
    /** Статус закрытия задания (Issue #81). */
    status?: TaskStatus
    /** Может ли текущий пользователь закрыть задание с начислением поинтов. */
    canClose?: boolean
}

export type TaskFieldErrors = Record<string, string>

export type TaskMutationResult =
    | { ok: true; task?: CalendarTask; message?: string }
    | { ok: false; formError?: string; fieldErrors?: TaskFieldErrors }

export type TaskListResult =
    | { ok: true; tasks: CalendarTask[] }
    | { ok: false; formError: string }

const isoDateSchema = z
    .string({ message: 'Укажите дату' })
    .refine(isValidIsoDate, 'Некорректная дата')

/** Поля формы задачи: используются и при создании, и при редактировании. */
export const taskFieldsSchema = z.object({
    title: z
        .string({ message: 'Укажите название' })
        .trim()
        .min(
            TASK_TITLE_MIN_LENGTH,
            `Название должно быть не короче ${TASK_TITLE_MIN_LENGTH} символов`
        )
        .max(
            TASK_TITLE_MAX_LENGTH,
            `Название должно быть не длиннее ${TASK_TITLE_MAX_LENGTH} символов`
        ),
    description: z
        .string()
        .trim()
        .max(
            TASK_DESCRIPTION_MAX_LENGTH,
            `Описание должно быть не длиннее ${TASK_DESCRIPTION_MAX_LENGTH} символов`
        )
        .optional()
        .default(''),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    /** Переключатель «Для всей группы»: доступен только TEACHER/HEADMAN/ADMIN. */
    groupForAll: z.boolean().optional().default(false),
    /**
     * Группа задания для TEACHER/ADMIN (Issue #81): любая существующая группа.
     * `null` — личная задача, `undefined` — поле не передано (старый контракт).
     */
    groupId: z.preprocess(
        (value) => {
            if (value === undefined) return undefined
            if (value === null) return null
            if (typeof value === 'string') {
                const trimmed = value.trim()
                return trimmed.length === 0 ? null : trimmed
            }
            return value
        },
        z.string({ message: 'Некорректная группа' }).min(1, 'Некорректная группа').nullable().optional()
    ),
    /** Поинты за групповое задание (Issue #81). Пустое значение — без поинтов. */
    points: z.preprocess(
        (value) => {
            if (value === undefined) return undefined
            if (value === null) return null
            if (typeof value === 'string') {
                const trimmed = value.trim()
                if (trimmed.length === 0) return null
                return Number(trimmed)
            }
            return value
        },
        z
            .number({ message: 'Укажите целое число поинтов' })
            .int('Поинты должны быть целым числом')
            .min(TASK_POINTS_MIN, `Минимум ${TASK_POINTS_MIN} поинт`)
            .max(TASK_POINTS_MAX, `Максимум ${TASK_POINTS_MAX} поинтов`)
            .nullable()
            .optional()
    ),
})

const periodRefinement = {
    message: 'Дата окончания не может быть раньше даты начала',
    path: ['endDate'],
}

export const createTaskSchema = taskFieldsSchema.refine(
    (data) => data.endDate >= data.startDate,
    periodRefinement
)

export const updateTaskSchema = taskFieldsSchema
    .extend({
        id: z.string({ message: 'Не указана задача' }).min(1, 'Не указана задача'),
    })
    .refine((data) => data.endDate >= data.startDate, periodRefinement)

/** Обновление только периода задачи (drag/resize на календаре). */
export const updateTaskPeriodSchema = z
    .object({
        id: z.string({ message: 'Не указана задача' }).min(1, 'Не указана задача'),
        startDate: isoDateSchema,
        endDate: isoDateSchema,
    })
    .refine((data) => data.endDate >= data.startDate, periodRefinement)

export const deleteTaskSchema = z.object({
    id: z.string({ message: 'Не указана задача' }).min(1, 'Не указана задача'),
})

/** Удаление одного вложения в форме редактирования задания. */
export const deleteTaskAttachmentSchema = z.object({
    taskId: z.string({ message: 'Не указана задача' }).min(1, 'Не указана задача'),
    attachmentId: z.string({ message: 'Не указано вложение' }).min(1, 'Не указано вложение'),
})

/**
 * Закрытие задания с начислением поинтов выбранным получателям (Issue #81, #88).
 * Повторяющиеся id дедуплицируются; пустой список отклоняется.
 */
export const closeTaskSchema = z.object({
    id: z.string({ message: 'Не указана задача' }).min(1, 'Не указана задача'),
    recipientIds: z
        .array(
            z
                .string({ message: 'Некорректный получатель' })
                .trim()
                .min(1, 'Некорректный получатель'),
            { message: CLOSE_TASK_NO_RECIPIENTS_ERROR }
        )
        .min(1, CLOSE_TASK_NO_RECIPIENTS_ERROR)
        .transform((ids) => [...new Set(ids)]),
})

/** Запрос ИИ-оценки поинтов по названию и описанию задания (Issue #81). */
export const estimateTaskPointsSchema = z.object({
    title: z
        .string({ message: 'Укажите название' })
        .trim()
        .min(1, 'Укажите название')
        .max(TASK_TITLE_MAX_LENGTH),
    description: z
        .string()
        .trim()
        .max(TASK_DESCRIPTION_MAX_LENGTH)
        .optional()
        .default(''),
})

export const taskRangeSchema = z
    .object({
        startDate: isoDateSchema,
        endDate: isoDateSchema,
    })
    .refine((data) => data.endDate >= data.startDate, periodRefinement)

export type TaskFormInput = z.infer<typeof taskFieldsSchema>
export type CreateTaskInput = z.infer<typeof createTaskSchema>
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>
export type UpdateTaskPeriodInput = z.infer<typeof updateTaskPeriodSchema>
export type DeleteTaskInput = z.infer<typeof deleteTaskSchema>
export type DeleteTaskAttachmentInput = z.infer<typeof deleteTaskAttachmentSchema>
export type TaskRangeInput = z.infer<typeof taskRangeSchema>
export type CloseTaskInput = z.infer<typeof closeTaskSchema>
export type EstimateTaskPointsInput = z.infer<typeof estimateTaskPointsSchema>

/** Результат ИИ-оценки поинтов для формы задания. */
export type TaskPointsEstimateResult =
    | { ok: true; points: number; reasoning: string }
    | { ok: false; formError: string }
