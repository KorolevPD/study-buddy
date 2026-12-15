import { describe, expect, it } from 'vitest'
import {
    TASK_ATTACHMENT_COUNT_ERROR,
    TASK_ATTACHMENT_SIGNATURE_ERROR,
    TASK_ATTACHMENT_SIZE_ERROR,
    TASK_ATTACHMENT_TOTAL_SIZE_ERROR,
    TASK_ATTACHMENT_TYPE_ERROR,
    sniffImageMimeType,
    validateTaskAttachmentBatch,
    validateTaskAttachmentFile,
    validateTaskAttachmentSignature,
} from '@workspace/lib'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])
const WEBP = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
])

function file(type: string, size: number) {
    return { type, size, name: `file.${type.split('/')[1]}` }
}

describe('Валидация вложений задания (Issue #59)', () => {
    it('должен принимать JPG, PNG и WebP до 5 МБ', () => {
        // Дано/Когда/Тогда: поддерживаемые типы проходят, GIF — нет
        expect(validateTaskAttachmentFile(file('image/jpeg', 1024))).toEqual({
            ok: true,
            mimeType: 'image/jpeg',
        })
        expect(validateTaskAttachmentFile(file('image/png', 1024))).toEqual({
            ok: true,
            mimeType: 'image/png',
        })
        expect(validateTaskAttachmentFile(file('image/webp', 1024))).toEqual({
            ok: true,
            mimeType: 'image/webp',
        })
        expect(validateTaskAttachmentFile(file('image/gif', 1024))).toEqual({
            ok: false,
            message: TASK_ATTACHMENT_TYPE_ERROR,
        })
    })

    it('должен отклонять пустой файл и файл больше 5 МБ', () => {
        // Дано/Когда/Тогда: пустой файл и файл 5 МБ + 1 байт отклоняются
        expect(validateTaskAttachmentFile(file('image/png', 0)).ok).toBe(false)
        expect(validateTaskAttachmentFile(file('image/png', 5 * 1024 * 1024 + 1))).toEqual({
            ok: false,
            message: TASK_ATTACHMENT_SIZE_ERROR,
        })
    })

    it('должен ограничивать задание пятью изображениями', () => {
        // Дано: уже прикреплено 4 изображения
        // Когда: добавляют два новых
        const result = validateTaskAttachmentBatch({
            files: [file('image/png', 10), file('image/png', 10)],
            existingCount: 4,
        })

        // Тогда: ошибка количества, ранее выбранные не затрагиваются
        expect(result).toEqual({ ok: false, message: TASK_ATTACHMENT_COUNT_ERROR })
    })

    it('должен ограничивать суммарный размер 15 МБ', () => {
        // Дано: два файла по 5 МБ и уже прикреплённые 6 МБ
        const result = validateTaskAttachmentBatch({
            files: [file('image/jpeg', 5 * 1024 * 1024), file('image/jpeg', 5 * 1024 * 1024)],
            existingCount: 0,
            existingTotalBytes: 6 * 1024 * 1024,
        })

        // Тогда: ошибка суммарного размера
        expect(result).toEqual({ ok: false, message: TASK_ATTACHMENT_TOTAL_SIZE_ERROR })
    })

    it('должен определять формат по сигнатуре байтов', () => {
        // Дано: байты разных форматов
        // Когда/Тогда: сигнатуры распознаются, мусор — нет
        expect(sniffImageMimeType(PNG)).toBe('image/png')
        expect(sniffImageMimeType(JPEG)).toBe('image/jpeg')
        expect(sniffImageMimeType(WEBP)).toBe('image/webp')
        expect(sniffImageMimeType(new Uint8Array([1, 2, 3]))).toBeNull()
    })

    it('должен отклонять несовпадение MIME и фактического содержимого', () => {
        // Дано: файл объявлен PNG, но содержит JPEG
        // Когда: проверяем сигнатуру
        const result = validateTaskAttachmentSignature('image/png', JPEG)

        // Тогда: сервер отклоняет переименованный файл
        expect(result).toEqual({ ok: false, message: TASK_ATTACHMENT_SIGNATURE_ERROR })
        expect(validateTaskAttachmentSignature('image/png', PNG)).toEqual({
            ok: true,
            mimeType: 'image/png',
        })
    })
})
