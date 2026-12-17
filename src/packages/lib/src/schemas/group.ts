import { z } from 'zod'
import { GROUP_NAME_MAX_LENGTH } from '../constants'

/** Название учебной группы: обрезаем пробелы, пустое/из пробелов — ошибка. */
export const groupNameSchema = z
    .string({ message: 'Укажите название группы' })
    .trim()
    .min(1, 'Укажите название группы')
    .max(
        GROUP_NAME_MAX_LENGTH,
        `Название группы должно быть не длиннее ${GROUP_NAME_MAX_LENGTH} символов`
    )

export const createGroupSchema = z.object({
    name: groupNameSchema,
})

export const updateGroupSchema = z.object({
    id: z.string().trim().min(1, 'Не указана группа'),
    name: groupNameSchema,
})

export const deleteGroupSchema = z.object({
    id: z.string().trim().min(1, 'Не указана группа'),
})

/** Пустая строка от селекта трактуется как «значение не выбрано» (null). */
const nullableIdSchema = z.preprocess(
    (value) => (value === '' ? null : value),
    z.string().trim().min(1).nullable()
)

/** Сохранение блока «Информация о студенте»: группа и специальность. */
export const studentInfoSchema = z.object({
    groupId: nullableIdSchema,
    programId: nullableIdSchema,
})

export type CreateGroupInput = z.infer<typeof createGroupSchema>
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>
export type DeleteGroupInput = z.infer<typeof deleteGroupSchema>
export type StudentInfoInput = z.infer<typeof studentInfoSchema>
