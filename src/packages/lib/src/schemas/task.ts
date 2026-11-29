import { z } from 'zod'
import { TASK_TYPES } from '../constants'

export const createTaskSchema = z.object({
    title: z.string().min(3, 'Название должно быть не менее 3 символов'),
    description: z.string().optional(),
    deadline: z.string().datetime(),
    type: z.enum([TASK_TYPES.CONTROL, TASK_TYPES.HOMEWORK]),
    isMandatory: z.boolean().default(false),
    points: z.number().int().min(0).default(0),
})

export type CreateTaskInput = z.infer<typeof createTaskSchema>