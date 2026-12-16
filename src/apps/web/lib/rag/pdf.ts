import { extractText } from 'unpdf'

/** Не удалось извлечь текст из PDF (повреждённый или неподдерживаемый файл). */
export class PdfTextExtractionError extends Error {
    constructor(message = 'Не удалось извлечь текст из PDF') {
        super(message)
        this.name = 'PdfTextExtractionError'
    }
}

/**
 * Извлекает текстовый слой PDF (Issue #69). Сканированные PDF без текстового
 * слоя возвращают пустую строку — OCR вне объёма задачи. Страницы склеиваются
 * в один текст; результат дополнительно нормализует `splitIntoChunks`.
 */
export async function extractPdfText(data: Uint8Array): Promise<string> {
    if (data.byteLength === 0) return ''

    try {
        const result = await extractText(data, { mergePages: true })
        return result.text
    } catch {
        throw new PdfTextExtractionError()
    }
}
