import { z } from 'zod'
import { isValidIsoDate } from '../utils/date'

export const TASK_TITLE_MIN_LENGTH = 3
export const TASK_TITLE_MAX_LENGTH = 120
export const TASK_DESCRIPTION_MAX_LENGTH = 2000

/** Задача в том виде, в котором она передаётся из Server Actions в UI. */
export interface CalendarTask {
    id: string
    title: string
    description: string | null
    /** Календарная дата начала, `YYYY-MM-DD`. */
    startDate: string
    /** Календарная дата окончания, `YYYY-MM-DD`. */
    endDate: string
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
export type TaskRangeInput = z.infer<typeof taskRangeSchema>
