import { describe, expect, it } from 'vitest'
import {
    AVATAR_EMPTY_ERROR,
    AVATAR_MAX_SIZE_BYTES,
    AVATAR_SIZE_ERROR,
    AVATAR_TYPE_ERROR,
    getAvatarInitial,
    validateAvatarFile,
} from '@workspace/lib'

describe('Валидация файла аватара', () => {
    it('должен принимать JPG, PNG и WebP', () => {
        // Дано/Когда/Тогда: все разрешённые форматы проходят проверку
        for (const type of ['image/jpeg', 'image/png', 'image/webp'] as const) {
            expect(validateAvatarFile({ type, size: 1024 })).toEqual({ ok: true, mimeType: type })
        }
    })

    it('должен отклонять неподдерживаемый формат', () => {
        // Дано/Когда: загружен GIF
        const result = validateAvatarFile({ type: 'image/gif', size: 1024 })

        // Тогда: возвращается ошибка формата
        expect(result).toEqual({ ok: false, message: AVATAR_TYPE_ERROR })
    })

    it('должен отклонять файл больше 2 МБ', () => {
        // Дано/Когда: размер превышает лимит
        const result = validateAvatarFile({ type: 'image/png', size: AVATAR_MAX_SIZE_BYTES + 1 })

        // Тогда: возвращается ошибка размера
        expect(result).toEqual({ ok: false, message: AVATAR_SIZE_ERROR })
    })

    it('должен отклонять пустой файл', () => {
        // Дано/Когда: файл нулевого размера
        const result = validateAvatarFile({ type: 'image/png', size: 0 })

        // Тогда: возвращается ошибка об отсутствии файла
        expect(result).toEqual({ ok: false, message: AVATAR_EMPTY_ERROR })
    })

    it('должен принимать файл ровно 2 МБ', () => {
        // Дано/Когда: размер равен границе лимита
        const result = validateAvatarFile({ type: 'image/jpeg', size: AVATAR_MAX_SIZE_BYTES })

        // Тогда: файл проходит проверку
        expect(result).toEqual({ ok: true, mimeType: 'image/jpeg' })
    })
})

describe('Инициал аватара', () => {
    it('должен возвращать первую букву в верхнем регистре', () => {
        expect(getAvatarInitial('анна')).toBe('А')
    })

    it('должен возвращать знак вопроса для пустого имени', () => {
        expect(getAvatarInitial('   ')).toBe('?')
    })
})
