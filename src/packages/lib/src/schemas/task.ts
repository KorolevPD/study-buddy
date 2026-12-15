import { z } from 'zod'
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
