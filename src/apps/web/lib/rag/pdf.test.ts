// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildTextPdf } from './__fixtures__/pdf-fixture'
import { extractPdfText, PdfTextExtractionError } from './pdf'

describe('Извлечение текста из PDF документа программы', () => {
    it('должен извлекать текстовый слой PDF', async () => {
        // Дано: PDF с текстом о правилах программы
        const pdf = buildTextPdf([
            'Study program 09.03.01',
            'Program requires passing the exam.',
        ])

        // Когда: извлекаем текст
        const text = await extractPdfText(pdf)

        // Тогда: текст извлечён
        expect(text).toContain('Study program 09.03.01')
        expect(text).toContain('Program requires passing the exam.')
    })

    it('должен возвращать пустую строку для пустых байтов', async () => {
        // Дано/Когда: пустой файл
        // Тогда: текста нет, ошибка не выбрасывается
        await expect(extractPdfText(new Uint8Array())).resolves.toBe('')
    })

    it('должен выбрасывать PdfTextExtractionError для повреждённого PDF', async () => {
        // Дано: не PDF, а случайные байты
        const broken = new TextEncoder().encode('not a pdf')

        // Когда/Тогда: ошибка извлечения без подробностей файла
        await expect(extractPdfText(broken)).rejects.toBeInstanceOf(PdfTextExtractionError)
    })
})
