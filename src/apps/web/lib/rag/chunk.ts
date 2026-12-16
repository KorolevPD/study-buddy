import {
    PROGRAM_RAG_CHUNK_MAX_CHARS,
    PROGRAM_RAG_CHUNK_OVERLAP_CHARS,
} from '@workspace/lib'

export interface ChunkOptions {
    /** Максимальная длина фрагмента в символах. */
    maxChars?: number
    /** Перекрытие соседних фрагментов в символах. */
    overlapChars?: number
}

/** Приводит текст PDF к предсказуемому виду: без NUL, лишних пробелов и пустых строк. */
export function normalizeDocumentText(text: string): string {
    return text
        .replace(/\r\n?/g, '\n')
        .replace(/\u0000/g, '')
        .replace(/[ \t]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
}

/** Ищет конец фрагмента рядом с границей предложения/абзаца/слова. */
function findBreakPosition(text: string, start: number, maxEnd: number): number {
    const minEnd = start + Math.floor((maxEnd - start) * 0.5)
    const slice = text.slice(start, maxEnd)

    const separators = ['\n\n', '\n', '. ', '! ', '? ', '; ', ', ', ' ']
    for (const separator of separators) {
        const position = slice.lastIndexOf(separator)
        if (position > 0 && start + position + separator.length > minEnd) {
            return start + position + separator.length
        }
    }

    return maxEnd
}

/**
 * Разбивает текст документа на фрагменты для RAG (Issue #69).
 *
 * Фрагменты детерминированы, не превышают `maxChars` (кроме случая, когда
 * один символ длиннее лимита — невозможно при положительном лимите) и
 * перекрываются на `overlapChars`, чтобы факт на границе не терялся.
 * Пустой текст и текст из одних пробелов дают пустой массив.
 */
export function splitIntoChunks(text: string, options: ChunkOptions = {}): string[] {
    const maxChars = options.maxChars ?? PROGRAM_RAG_CHUNK_MAX_CHARS
    const overlapChars = Math.min(
        options.overlapChars ?? PROGRAM_RAG_CHUNK_OVERLAP_CHARS,
        Math.max(maxChars - 1, 0)
    )

    if (maxChars <= 0) return []

    const normalized = normalizeDocumentText(text)
    if (normalized.length === 0) return []

    const chunks: string[] = []
    let start = 0

    while (start < normalized.length) {
        const maxEnd = Math.min(start + maxChars, normalized.length)
        const end =
            maxEnd < normalized.length
                ? findBreakPosition(normalized, start, maxEnd)
                : normalized.length

        const chunk = normalized.slice(start, end).trim()
        if (chunk.length > 0) chunks.push(chunk)

        if (end >= normalized.length) break

        const nextStart = Math.max(end - overlapChars, start + 1)
        start = nextStart
    }

    return chunks
}
