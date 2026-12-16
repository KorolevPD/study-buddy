import { createHash } from 'node:crypto'
import { PROGRAM_RAG_EMBEDDINGS_BATCH_SIZE } from '@workspace/lib'
import { prisma } from '@/lib/prisma'
import { sanitizeProviderError } from '@/lib/ai/http'
import { getAIEmbedder } from '@/lib/ai/provider'
import type { AIEmbedder } from '@/lib/ai/provider-types'
import { mapWithConcurrency } from '@/lib/programs/concurrency'
import { splitIntoChunks } from './chunk'
import { extractPdfText } from './pdf'

/** Сколько PDF индексируем параллельно: эмбеддинги — сетевые запросы. */
const INDEXING_CONCURRENCY = 2

const EMBEDDER_UNAVAILABLE_MESSAGE =
    'Эмбеддер недоступен: не заданы ключи провайдера эмбеддингов'

export interface ProgramIndexSummary {
    /** Сколько PDF с файлом есть у программы. */
    documents: number
    /** Документы, текст которых разбит на фрагменты и попал в индекс. */
    indexed: number
    /** Документы без текстового слоя (сканы/пустые): OCR не выполняется. */
    empty: number
    /** Документы, не изменившиеся с прошлой индексации. */
    skipped: number
    /** Документы, для которых эмбеддинги получить не удалось. */
    failed: number
    /** Сколько фрагментов записано в индекс. */
    chunks: number
    /** Причина первой ошибки индексации (без секретов), если `failed > 0`. */
    lastError?: string
}

export interface IndexProgramOptions {
    /**
     * Эмбеддер для тестов. `null` — эмбеддер недоступен (нет ключей):
     * текст документов индексом не наполняется, устаревшие фрагменты удаляются.
     */
    embedder?: AIEmbedder | null
    now?: () => Date
}

type DocumentIndexOutcome =
    | { status: 'indexed'; chunks: number }
    | { status: 'empty' }
    | { status: 'skipped' }
    | { status: 'failed'; error: string }

/**
 * Хеш версии индекса: байты PDF + провайдер и модель эмбеддингов. При смене
 * модели (например, GigaChat → RouterAI) старые векторы не смешиваются с
 * новыми, документ переиндексируется автоматически.
 */
function indexHashFor(data: Uint8Array, embedder: AIEmbedder): string {
    return createHash('sha256')
        .update(data)
        .update('\0')
        .update(embedder.name)
        .update('\0')
        .update(embedder.model)
        .digest('hex')
}

/** Безопасное описание ошибки для сводки и логов: без секретов и длины. */
function describeIndexError(error: unknown): string {
    const raw = error instanceof Error ? error.message : String(error ?? '')
    const sanitized = sanitizeProviderError(raw)
    return sanitized.length > 0 ? sanitized : 'неизвестная ошибка'
}

async function embedChunks(embedder: AIEmbedder, chunks: readonly string[]): Promise<number[][]> {
    const vectors: number[][] = []

    for (let offset = 0; offset < chunks.length; offset += PROGRAM_RAG_EMBEDDINGS_BATCH_SIZE) {
        const batch = chunks.slice(offset, offset + PROGRAM_RAG_EMBEDDINGS_BATCH_SIZE)
        const batchVectors = await embedder.embed(batch)
        if (batchVectors.length !== batch.length) {
            throw new Error('Эмбеддер вернул неверное число векторов')
        }
        vectors.push(...batchVectors)
    }

    return vectors
}

/**
 * Индексирует один документ: извлекает текст PDF, режет на фрагменты,
 * получает векторы и заменяет фрагменты документа целиком.
 *
 * Идемпотентность — по sha-256 байтов PDF и идентификатору модели эмбеддингов:
 * неизменившийся документ с готовым индексом пропускается, у изменившегося или
 * после смены модели старые фрагменты удаляются до вставки новых, поэтому дублей,
 * устаревших версий и смешения векторов разных моделей в RAG не остаётся.
 * PDF без текстового слоя помечаются обработанными, но считаются отдельно
 * (`empty`), чтобы не выглядеть успешно проиндексированными.
 */
async function indexDocument(params: {
    documentId: string
    embedder: AIEmbedder | null
    embedderError: string | null
    now: () => Date
}): Promise<DocumentIndexOutcome> {
    const { documentId, embedder, embedderError, now } = params

    const document = await prisma.programDocument.findUnique({
        where: { id: documentId },
        select: { id: true, data: true, indexHash: true, indexedAt: true },
    })

    if (!document?.data) return { status: 'skipped' }

    if (!embedder) {
        // Без ключей не трогаем существующие фрагменты: после восстановления
        // конфигурации актуальный индекс переиспользуется или пересоберётся.
        return {
            status: 'failed',
            error: embedderError ?? EMBEDDER_UNAVAILABLE_MESSAGE,
        }
    }

    const bytes = new Uint8Array(document.data)
    const hash = indexHashFor(bytes, embedder)

    if (document.indexHash === hash && document.indexedAt !== null) {
        return { status: 'skipped' }
    }

    // Файл новый, изменился или сменилась модель эмбеддингов: устаревшие
    // фрагменты сразу убираем, чтобы RAG не опирался на прежнюю версию даже
    // при сбое эмбеддингов.
    await prisma.programDocumentChunk.deleteMany({ where: { documentId } })

    let chunks: string[] = []
    try {
        chunks = splitIntoChunks(await extractPdfText(bytes))
    } catch {
        // Повреждённый PDF или файл без пригодного текста: индекс пустой,
        // повторно индексировать до изменения файла не нужно (OCR вне объёма).
        chunks = []
    }

    if (chunks.length === 0) {
        await prisma.programDocument.update({
            where: { id: documentId },
            data: { indexHash: hash, indexedAt: now() },
        })
        return { status: 'empty' }
    }

    try {
        const embeddings = await embedChunks(embedder, chunks)

        await prisma.programDocumentChunk.createMany({
            data: chunks.map((content, chunkIndex) => ({
                documentId,
                chunkIndex,
                content,
                embedding: embeddings[chunkIndex] ?? [],
            })),
        })
        await prisma.programDocument.update({
            where: { id: documentId },
            data: { indexHash: hash, indexedAt: now() },
        })

        return { status: 'indexed', chunks: chunks.length }
    } catch (error) {
        await prisma.programDocument.update({
            where: { id: documentId },
            data: { indexHash: null, indexedAt: null },
        })
        return { status: 'failed', error: describeIndexError(error) }
    }
}

/**
 * Автоматически индексирует все сохранённые PDF программы (Issue #69).
 * Вызывается из Server Action скачивания документов в админке.
 *
 * Ошибка конфигурации эмбеддера или отдельного запроса не роняет скачивание:
 * документы уже сохранены, счётчики `failed`/`lastError` сообщают о неготовом
 * индексе и причине (например, HTTP 402 от GigaChat embeddings).
 */
export async function indexProgramDocuments(
    programId: string,
    options: IndexProgramOptions = {}
): Promise<ProgramIndexSummary> {
    const documents = await prisma.programDocument.findMany({
        where: { programId },
        select: { id: true },
    })

    const summary: ProgramIndexSummary = {
        documents: documents.length,
        indexed: 0,
        empty: 0,
        skipped: 0,
        failed: 0,
        chunks: 0,
    }

    if (documents.length === 0) return summary

    const now = options.now ?? (() => new Date())
    let embedder: AIEmbedder | null
    let embedderError: string | null = null

    if (options.embedder !== undefined) {
        embedder = options.embedder
    } else {
        try {
            embedder = getAIEmbedder()
        } catch (error) {
            embedder = null
            embedderError = describeIndexError(error)
        }
    }

    const outcomes = await mapWithConcurrency(
        documents,
        INDEXING_CONCURRENCY,
        (document) =>
            indexDocument({
                documentId: document.id,
                embedder,
                embedderError,
                now,
            })
    )

    for (const outcome of outcomes) {
        switch (outcome.status) {
            case 'indexed':
                summary.indexed += 1
                summary.chunks += outcome.chunks
                break
            case 'empty':
                summary.empty += 1
                break
            case 'skipped':
                summary.skipped += 1
                break
            case 'failed':
                summary.failed += 1
                if (!summary.lastError) summary.lastError = outcome.error
                break
        }
    }

    if (summary.failed > 0) {
        console.error(
            `[rag] Индексация программы ${programId}: не проиндексировано документов ${summary.failed} из ${summary.documents}: ${summary.lastError ?? 'неизвестная ошибка'}`
        )
    }

    return summary
}
