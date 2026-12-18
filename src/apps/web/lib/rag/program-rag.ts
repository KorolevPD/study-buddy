import {
    PROGRAM_RAG_MIN_SCORE,
    PROGRAM_RAG_TOP_K,
    type AIChatSource,
} from '@workspace/lib'
import { prisma } from '@/lib/prisma'
import { getAIEmbedder } from '@/lib/ai/provider'
import type { AIEmbedder } from '@/lib/ai/provider-types'
import { programDocumentUrl } from '@/lib/file-urls'

export type ProgramRagStatus = 'ready' | 'unavailable' | 'no_program'

export interface ProgramRagChunk {
    documentId: string
    title: string
    url: string
    content: string
    score: number
}

export interface ProgramRagContext {
    status: ProgramRagStatus
    programName?: string
    programYear?: number
    chunks: ProgramRagChunk[]
    sources: AIChatSource[]
}

export interface ProgramChunkCandidate {
    documentId: string
    title: string
    content: string
    embedding: readonly number[]
}

/** Косинусная близость векторов; несовпадающие размеры и нули дают 0. */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
    if (a.length === 0 || a.length !== b.length) return 0

    let dot = 0
    let normA = 0
    let normB = 0
    for (let index = 0; index < a.length; index += 1) {
        const left = a[index] ?? 0
        const right = b[index] ?? 0
        dot += left * right
        normA += left * left
        normB += right * right
    }

    if (normA === 0 || normB === 0) return 0
    return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

/**
 * Отбирает лучшие фрагменты по косинусной близости: не ниже порога, не больше
 * `topK`. Чистая функция — используется в ретривере и тестах изоляции.
 */
export function rankProgramChunks(
    candidates: readonly ProgramChunkCandidate[],
    queryEmbedding: readonly number[],
    options: { topK?: number; minScore?: number } = {}
): ProgramRagChunk[] {
    const topK = options.topK ?? PROGRAM_RAG_TOP_K
    const minScore = options.minScore ?? PROGRAM_RAG_MIN_SCORE

    return candidates
        .map((candidate) => ({
            documentId: candidate.documentId,
            title: candidate.title,
            url: programDocumentUrl(candidate.documentId),
            content: candidate.content,
            score: cosineSimilarity(queryEmbedding, candidate.embedding),
        }))
        .filter((chunk) => chunk.score >= minScore)
        .sort((a, b) => b.score - a.score)
        .slice(0, topK)
}

/** Уникальные документы-источники в порядке лучших фрагментов. */
export function collectRagSources(chunks: readonly ProgramRagChunk[]): AIChatSource[] {
    const seen = new Set<string>()
    const sources: AIChatSource[] = []

    for (const chunk of chunks) {
        if (seen.has(chunk.documentId)) continue
        seen.add(chunk.documentId)
        sources.push({
            documentId: chunk.documentId,
            title: chunk.title,
            url: chunk.url,
        })
    }

    return sources
}

export interface GetProgramRagContextParams {
    userId: string
    query: string
    /** Эмбеддер для тестов; `null` — недоступен. По умолчанию GigaChat из env. */
    embedder?: AIEmbedder | null
}

/**
 * Контекст документов образовательной программы студента для общего чата
 * (Issue #69).
 *
 * Программа берётся из БД по `User.programId` на каждый запрос — смена
 * специальности в профиле сразу переключает источники без переиндексации.
 * Фрагменты фильтруются строго по программе и её году (`StudyProgram.year`),
 * поэтому документы других программ и других лет не подмешиваются.
 */
export async function getProgramRagContext(
    params: GetProgramRagContextParams
): Promise<ProgramRagContext> {
    const { userId, query } = params

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            programId: true,
            program: { select: { id: true, programName: true, year: true } },
        },
    })

    const program = user?.program
    if (!program) {
        return { status: 'no_program', chunks: [], sources: [] }
    }

    const base = {
        programName: program.programName,
        programYear: program.year,
    }

    const rows = await prisma.programDocumentChunk.findMany({
        where: {
            document: {
                programId: program.id,
                year: program.year,
            },
        },
        select: {
            content: true,
            embedding: true,
            document: { select: { id: true, title: true } },
        },
    })

    if (rows.length === 0) {
        return { status: 'unavailable', ...base, chunks: [], sources: [] }
    }

    if (query.trim().length === 0) {
        return { status: 'ready', ...base, chunks: [], sources: [] }
    }

    let queryEmbedding: number[] | undefined
    try {
        const embedder =
            params.embedder === undefined ? getAIEmbedder() : params.embedder
        if (!embedder) throw new Error('Эмбеддер недоступен')
        const [vector] = await embedder.embed([query])
        queryEmbedding = vector
    } catch {
        return { status: 'unavailable', ...base, chunks: [], sources: [] }
    }

    if (!queryEmbedding || queryEmbedding.length === 0) {
        return { status: 'unavailable', ...base, chunks: [], sources: [] }
    }

    const chunks = rankProgramChunks(
        rows.map((row) => ({
            documentId: row.document.id,
            title: row.document.title,
            content: row.content,
            embedding: row.embedding,
        })),
        queryEmbedding
    )

    return {
        status: 'ready',
        ...base,
        chunks,
        sources: collectRagSources(chunks),
    }
}
