import { AVATAR_ALLOWED_MIME_TYPES, AVATAR_MAX_SIZE_BYTES, type AvatarMimeType } from '../constants'

/** Минимальный набор полей файла, нужный для проверки аватара. */
export interface AvatarFileLike {
    type: string
    size: number
}

export const AVATAR_TYPE_ERROR = 'Поддерживаются только изображения JPG, PNG или WebP'
export const AVATAR_SIZE_ERROR = 'Размер файла не должен превышать 2 МБ'
export const AVATAR_EMPTY_ERROR = 'Выберите файл изображения'

export type AvatarFileValidation =
    | { ok: true; mimeType: AvatarMimeType }
    | { ok: false; message: string }

/**
 * Проверяет тип и размер файла аватара.
 * Чистая функция: используется и на клиенте (до отправки), и на сервере (перед Storage).
 */
export function validateAvatarFile(file: AvatarFileLike): AvatarFileValidation {
    if (file.size <= 0) {
        return { ok: false, message: AVATAR_EMPTY_ERROR }
    }

    if (!(AVATAR_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
        return { ok: false, message: AVATAR_TYPE_ERROR }
    }

    if (file.size > AVATAR_MAX_SIZE_BYTES) {
        return { ok: false, message: AVATAR_SIZE_ERROR }
    }

    return { ok: true, mimeType: file.type as AvatarMimeType }
}

/** Расширение файла для хранения в Storage, выводится из MIME-типа. */
export function avatarExtensionForMime(mimeType: AvatarMimeType): string {
    switch (mimeType) {
        case 'image/png':
            return 'png'
        case 'image/webp':
            return 'webp'
        default:
            return 'jpg'
    }
}
