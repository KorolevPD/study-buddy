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

/** Максимальный размер загружаемого аватара — 2 МБ. */
export const AVATAR_MAX_SIZE_BYTES = 2 * 1024 * 1024

/** Поддерживаемые форматы изображений аватара. */
export const AVATAR_ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export type AvatarMimeType = (typeof AVATAR_ALLOWED_MIME_TYPES)[number]