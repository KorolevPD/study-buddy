import { createClient } from '@supabase/supabase-js'
import { avatarExtensionForMime, type AvatarMimeType } from '@workspace/lib'

/** Публичный bucket для аватаров (см. Issue #10 и ARCHITECTURE.md §4.5). */
export const AVATAR_BUCKET = 'avatars'

/** Публичный bucket для PDF образовательных программ (см. Issue #54). */
export const PROGRAM_DOCUMENTS_BUCKET = 'program-documents'

/** Создаёт Storage-клиент с сервисным ключом. Бросает, если окружение не настроено. */
function getStorageClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey =
        process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!url || !serviceKey) {
        throw new Error('Supabase Storage не настроен: отсутствуют переменные окружения')
    }

    return createClient(url, serviceKey).storage
}

/** Детерминированный путь объекта в bucket: `<userId>/avatar.<ext>`. */
export function avatarObjectPath(userId: string, mimeType: AvatarMimeType): string {
    return `${userId}/avatar.${avatarExtensionForMime(mimeType)}`
}

/**
 * Загружает (перезаписывает) аватар пользователя в публичный bucket.
 * Возвращает публичный URL сохранённого объекта.
 */
export async function uploadUserAvatar(
    userId: string,
    file: File,
    mimeType: AvatarMimeType
): Promise<string> {
    const storage = getStorageClient()
    const path = avatarObjectPath(userId, mimeType)

    const { error } = await storage.from(AVATAR_BUCKET).upload(path, file, {
        contentType: mimeType,
        upsert: true,
    })
    if (error) {
        throw new Error(error.message)
    }

    const { data } = storage.from(AVATAR_BUCKET).getPublicUrl(path)
    return data.publicUrl
}

/** Удаляет все объекты аватара пользователя из bucket. */
export async function removeUserAvatar(userId: string): Promise<void> {
    const storage = getStorageClient()

    const { data, error } = await storage.from(AVATAR_BUCKET).list(userId)
    if (error) {
        throw new Error(error.message)
    }

    const paths = (data ?? []).map((item) => `${userId}/${item.name}`)
    if (paths.length === 0) return

    const { error: removeError } = await storage.from(AVATAR_BUCKET).remove(paths)
    if (removeError) {
        throw new Error(removeError.message)
    }
}

/**
 * Загружает (перезаписывает) PDF программы в публичный bucket `program-documents`.
 * `path` уже включает каталог программы. Возвращает публичный URL объекта.
 */
export async function uploadProgramDocument(
    path: string,
    data: ArrayBuffer | Uint8Array
): Promise<string> {
    const storage = getStorageClient()

    const { error } = await storage.from(PROGRAM_DOCUMENTS_BUCKET).upload(path, data, {
        contentType: 'application/pdf',
        upsert: true,
    })
    if (error) {
        throw new Error(error.message)
    }

    const { data: publicData } = storage.from(PROGRAM_DOCUMENTS_BUCKET).getPublicUrl(path)
    return publicData.publicUrl
}
