export const ROLES = {
    ADMIN: 'ADMIN',
    TEACHER: 'TEACHER',
    HEADMAN: 'HEADMAN',
    STUDENT: 'STUDENT',
} as const

export type Role = typeof ROLES[keyof typeof ROLES]

/** Человекочитаемые названия ролей — общие для сервера и клиента. */
export const ROLE_LABELS: Record<Role, string> = {
    ADMIN: 'Администратор',
    TEACHER: 'Преподаватель',
    HEADMAN: 'Староста',
    STUDENT: 'Студент',
}

export const TASK_TYPES = {
    CONTROL: 'CONTROL',
    HOMEWORK: 'HOMEWORK',
} as const

export type TaskType = typeof TASK_TYPES[keyof typeof TASK_TYPES]

/** Дневной лимит токенов ИИ на одного пользователя (сутки UTC). */
export const AI_DAILY_TOKEN_LIMIT = 100_000

/** Максимум запросов к ИИ-чату за одну минуту на пользователя. */
export const AI_RATE_LIMIT_PER_MINUTE = 20

/** Сколько последних сообщений истории отправлять провайдеру. */
export const AI_CHAT_HISTORY_LIMIT = 20

/** Таймаут одного запроса к провайдеру ИИ. */
export const AI_CHAT_TIMEOUT_MS = 60_000

/** Максимальный размер загружаемого аватара — 5 МБ (Issue #56). */
export const AVATAR_MAX_SIZE_BYTES = 5 * 1024 * 1024

/** Максимальный размер PDF документа программы — 20 МБ (Issue #56). */
export const PROGRAM_DOCUMENT_MAX_SIZE_BYTES = 20 * 1024 * 1024

/** Поддерживаемые форматы изображений аватара. */
export const AVATAR_ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export type AvatarMimeType = (typeof AVATAR_ALLOWED_MIME_TYPES)[number]