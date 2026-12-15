import {
    TASK_ATTACHMENT_ALLOWED_MIME_TYPES,
    TASK_ATTACHMENT_MAX_COUNT,
    TASK_ATTACHMENT_MAX_SIZE_BYTES,
    TASK_ATTACHMENT_TOTAL_MAX_SIZE_BYTES,
    type TaskAttachmentMimeType,
} from '../constants'

/** Минимальный набор полей файла, нужный для проверки вложения. */
export interface TaskAttachmentFileLike {
    type: string
    size: number
    name?: string
}

export const TASK_ATTACHMENT_EMPTY_ERROR = 'Выберите файл изображения'
export const TASK_ATTACHMENT_TYPE_ERROR =
    'Поддерживаются только изображения JPG, PNG или WebP'
export const TASK_ATTACHMENT_SIZE_ERROR = 'Каждое изображение должно быть не больше 5 МБ'
export const TASK_ATTACHMENT_TOTAL_SIZE_ERROR =
    'Суммарный размер изображений не должен превышать 15 МБ'
export const TASK_ATTACHMENT_COUNT_ERROR =
    'К заданию можно прикрепить не больше 5 изображений'
export const TASK_ATTACHMENT_SIGNATURE_ERROR =
    'Содержимое файла не совпадает с форматом изображения JPG, PNG или WebP'

export type TaskAttachmentValidation =
    | { ok: true; mimeType: TaskAttachmentMimeType }
    | { ok: false; message: string }

/** Проверяет заявленный MIME-тип и размер одного файла. */
export function validateTaskAttachmentFile(
    file: TaskAttachmentFileLike
): TaskAttachmentValidation {
    if (!(file.size > 0)) {
        return { ok: false, message: TASK_ATTACHMENT_EMPTY_ERROR }
    }

    if (!(TASK_ATTACHMENT_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
        return { ok: false, message: TASK_ATTACHMENT_TYPE_ERROR }
    }

    if (file.size > TASK_ATTACHMENT_MAX_SIZE_BYTES) {
        return { ok: false, message: TASK_ATTACHMENT_SIZE_ERROR }
    }

    return { ok: true, mimeType: file.type as TaskAttachmentMimeType }
}

export interface TaskAttachmentBatchParams {
    files: readonly TaskAttachmentFileLike[]
    /** Сколько вложений уже привязано к заданию (при редактировании). */
    existingCount?: number
    /** Суммарный размер уже привязанных вложений в байтах. */
    existingTotalBytes?: number
}

export type TaskAttachmentBatchValidation = { ok: true } | { ok: false; message: string }

/**
 * Проверяет набор новых файлов вместе с уже прикреплёнными:
 * количество, размер каждого и суммарный размер.
 *
 * Чистая функция: одинаково работает на клиенте (до отправки) и на сервере
 * (перед записью), поэтому лимиты нельзя обойти, отключив проверку в UI.
 */
export function validateTaskAttachmentBatch({
    files,
    existingCount = 0,
    existingTotalBytes = 0,
}: TaskAttachmentBatchParams): TaskAttachmentBatchValidation {
    if (existingCount + files.length > TASK_ATTACHMENT_MAX_COUNT) {
        return { ok: false, message: TASK_ATTACHMENT_COUNT_ERROR }
    }

    let totalBytes = existingTotalBytes
    for (const file of files) {
        const validation = validateTaskAttachmentFile(file)
        if (!validation.ok) return validation
        totalBytes += file.size
    }

    if (totalBytes > TASK_ATTACHMENT_TOTAL_MAX_SIZE_BYTES) {
        return { ok: false, message: TASK_ATTACHMENT_TOTAL_SIZE_ERROR }
    }

    return { ok: true }
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
    if (bytes.length < signature.length) return false
    return signature.every((value, index) => bytes[index] === value)
}

/**
 * Определяет формат изображения по сигнатуре байтов.
 * Заявленный MIME от браузера не используется: переименованный файл
 * (например, `.png` с содержимым другого типа) должен отклоняться.
 */
export function sniffImageMimeType(bytes: Uint8Array): TaskAttachmentMimeType | null {
    if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg'
    if (startsWith(bytes, PNG_SIGNATURE)) return 'image/png'
    // WebP: "RIFF" <4 байта размера> "WEBP".
    if (
        bytes.length >= 12 &&
        startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
    ) {
        return 'image/webp'
    }
    return null
}

/**
 * Сверяет заявленный MIME с фактической сигнатурой файла.
 * Возвращает формат из сигнатуры либо понятную ошибку.
 */
export function validateTaskAttachmentSignature(
    declaredType: string,
    bytes: Uint8Array
): TaskAttachmentValidation {
    const actual = sniffImageMimeType(bytes)
    if (!actual || actual !== declaredType) {
        return { ok: false, message: TASK_ATTACHMENT_SIGNATURE_ERROR }
    }
    return { ok: true, mimeType: actual }
}
