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

/** Максимум изображений-вложений у задания (Issue #59). */
export const TASK_ATTACHMENT_MAX_COUNT = 5

/** Максимальный размер одного изображения задания — 5 МБ. */
export const TASK_ATTACHMENT_MAX_SIZE_BYTES = 5 * 1024 * 1024

/** Максимальный суммарный размер изображений задания — 15 МБ. */
export const TASK_ATTACHMENT_TOTAL_MAX_SIZE_BYTES = 15 * 1024 * 1024

/**
 * Поддерживаемые форматы вложений задания.
 * SVG, GIF и PDF отклоняются: SVG — из-за XSS при отдаче с нашего домена,
 * GIF/PDF — вне объёма Issue #59.
 */
export const TASK_ATTACHMENT_ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
] as const

export type TaskAttachmentMimeType = (typeof TASK_ATTACHMENT_ALLOWED_MIME_TYPES)[number]

/** Роли, которым доступен переключатель «Для всей группы». */
export const GROUP_TASK_CREATOR_ROLES = ['ADMIN', 'TEACHER', 'HEADMAN'] as const

/** Роли, которые могут изменять любое групповое задание. */
export const GROUP_TASK_MANAGER_ROLES = ['ADMIN', 'TEACHER'] as const

/**
 * Роли, которые могут назначать поинты и закрывать задания (Issue #81).
 * Совпадает с ролями, управляющими групповыми заданиями.
 */
export const TASK_POINTS_MANAGER_ROLES = ['ADMIN', 'TEACHER'] as const

/** Роли участников группы, которым начисляются поинты при закрытии задания. */
export const POINT_RECIPIENT_ROLES = ['STUDENT', 'HEADMAN'] as const

/** Минимальное и максимальное количество поинтов за задание (Issue #81). */
export const TASK_POINTS_MIN = 1
export const TASK_POINTS_MAX = 100_000

/** RAG по документам программы (Issue #69): размер фрагмента текста PDF. */
export const PROGRAM_RAG_CHUNK_MAX_CHARS = 1200

/** RAG по документам программы: перекрытие соседних фрагментов. */
export const PROGRAM_RAG_CHUNK_OVERLAP_CHARS = 180

/** RAG по документам программы: сколько лучших фрагментов передаётся в промпт. */
export const PROGRAM_RAG_TOP_K = 4

/** RAG по документам программы: минимальная косинусная близость фрагмента. */
export const PROGRAM_RAG_MIN_SCORE = 0.3

/** RAG по документам программы: предельная длина контекста из фрагментов. */
export const PROGRAM_RAG_MAX_CONTEXT_CHARS = 6000

/** Размер пачки текстов для одного запроса эмбеддингов. */
export const PROGRAM_RAG_EMBEDDINGS_BATCH_SIZE = 16

/** Максимальная длина названия учебной группы (Issue #58). */
export const GROUP_NAME_MAX_LENGTH = 100

/** Длина промокода, выдаваемого при получении награды (Issue #79). */
export const PROMOCODE_LENGTH = 8

/** Алфавит промокода: заглавные латинские буквы и цифры (`A-Z0-9`). */
export const PROMOCODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'