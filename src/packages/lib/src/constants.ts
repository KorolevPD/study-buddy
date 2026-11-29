export const ROLES = {
    ADMIN: 'ADMIN',
    TEACHER: 'TEACHER',
    HEADMAN: 'HEADMAN',
    STUDENT: 'STUDENT',
} as const

export type Role = typeof ROLES[keyof typeof ROLES]

export const TASK_TYPES = {
    CONTROL: 'CONTROL',
    HOMEWORK: 'HOMEWORK',
} as const

export type TaskType = typeof TASK_TYPES[keyof typeof TASK_TYPES]

export const AI_DAILY_TOKEN_LIMIT = 10000 // Пример лимита