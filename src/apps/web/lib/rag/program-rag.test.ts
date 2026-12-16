// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: {
        user: { findUnique: vi.fn() },
        programDocumentChunk: { findMany: vi.fn() },
    },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

import type { AIEmbedder } from '@/lib/ai/provider-types'
import {
    collectRagSources,
    cosineSimilarity,
    getProgramRagContext,
    rankProgramChunks,
} from './program-rag'

const PROGRAM_A = { id: 'pA', programName: 'Информатика и вычислительная техника', year: 2026 }
const PROGRAM_B = { id: 'pB', programName: 'Прикладная математика', year: 2026 }

function fakeEmbedder(vector: number[] = [1, 0]): AIEmbedder & {
    embed: ReturnType<typeof vi.fn>
} {
    return {
        name: 'gigachat',
        model: 'Embeddings',
        embed: vi.fn(async () => [vector]),
    }
}

interface ChunkRow {
    programId: string
    year: number
    content: string
    embedding: number[]
    document: { id: string; title: string }
}

function row(
    programId: string,
    year: number,
    documentId: string,
    title: string,
    content: string,
    embedding: number[]
): ChunkRow {
    return { programId, year, content, embedding, document: { id: documentId, title } }
}

/** Имитация БД: Prisma применяет фильтр по программе и году документа. */
function filterByWhere(rows: ChunkRow[]) {
    return async (args: {
        where: { document: { programId: string; year: number } }
    }): Promise<ChunkRow[]> =>
        rows.filter(
            (item) =>
                item.programId === args.where.document.programId &&
                item.year === args.where.document.year
        )
}

beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.user.findUnique.mockResolvedValue({ programId: PROGRAM_A.id, program: PROGRAM_A })
    prismaMock.programDocumentChunk.findMany.mockResolvedValue([])
})

describe('RAG по документам программы: выбор источников', () => {
    it('должен возвращать no_program и не ходить в индекс, если специальность не выбрана', async () => {
        // Дано: у студента не выбрана программа
        prismaMock.user.findUnique.mockResolvedValue({ programId: null, program: null })
        const embedder = fakeEmbedder()

        // Когда: он задаёт вопрос в общем чате
        const context = await getProgramRagContext({
            userId: 'u1',
            query: 'Какие экзамены?',
            embedder,
        })

        // Тогда: RAG не применяется, фрагменты не ищутся
        expect(context).toEqual({
            status: 'no_program',
            chunks: [],
            sources: [],
        })
        expect(prismaMock.programDocumentChunk.findMany).not.toHaveBeenCalled()
        expect(embedder.embed).not.toHaveBeenCalled()
    })

    it('должен возвращать unavailable, если у программы нет документов или индекс не готов', async () => {
        // Дано: программа выбрана, но фрагментов в индексе нет
        prismaMock.programDocumentChunk.findMany.mockResolvedValue([])
        const embedder = fakeEmbedder()

        // Когда: студент задаёт вопрос
        const context = await getProgramRagContext({
            userId: 'u1',
            query: 'Когда экзамен?',
            embedder,
        })

        // Тогда: ответ без RAG, с названием программы для пояснения
        expect(context).toEqual({
            status: 'unavailable',
            programName: PROGRAM_A.programName,
            programYear: 2026,
            chunks: [],
            sources: []
        })
        expect(embedder.embed).not.toHaveBeenCalled()
    })

    it('должен искать фрагменты строго по программе и году из профиля студента', async () => {
        // Дано: в индексе есть документы программы студента
        prismaMock.programDocumentChunk.findMany.mockResolvedValue([
            row('pA', 2026, 'doc-a', 'Учебный план', 'Экзамен по математике в июне.', [1, 0]),
        ])
        const embedder = fakeEmbedder([1, 0])

        // Когда: студент задаёт вопрос в общем чате
        const context = await getProgramRagContext({
            userId: 'u1',
            query: 'Когда экзамен по математике?',
            embedder,
        })

        // Тогда: запрос к индексу ограничен программой и её годом
        expect(prismaMock.programDocumentChunk.findMany).toHaveBeenCalledWith({
            where: { document: { programId: 'pA', year: 2026 } },
            select: {
                content: true,
                embedding: true,
                document: { select: { id: true, title: true } },
            },
        })
        expect(embedder.embed).toHaveBeenCalledWith(['Когда экзамен по математике?'])

        // Тогда: ответ содержит фрагмент и ссылку на PDF документа
        expect(context.status).toBe('ready')
        expect(context.chunks).toHaveLength(1)
        expect(context.chunks[0]).toMatchObject({
            documentId: 'doc-a',
            title: 'Учебный план',
            url: '/api/program-documents/doc-a',
            content: 'Экзамен по математике в июне.',
        })
        expect(context.sources).toEqual([
            {
                documentId: 'doc-a',
                title: 'Учебный план',
                url: '/api/program-documents/doc-a',
            },
        ])
    })

    it('должен изолировать программы и годы: документы другой программы и другого года не попадают в ответ', async () => {
        // Дано: в БД есть документы программы А (2026 и 2025) и программы Б (2026)
        const allRows: ChunkRow[] = [
            row('pA', 2026, 'doc-a-2026', 'План А 2026', 'Экзамен А в июне.', [1, 0]),
            row('pA', 2025, 'doc-a-2025', 'План А 2025', 'Экзамен А в мае.', [1, 0]),
            row('pB', 2026, 'doc-b-2026', 'План Б 2026', 'Экзамен Б в декабре.', [1, 0]),
        ]
        prismaMock.programDocumentChunk.findMany.mockImplementation(filterByWhere(allRows))

        // Когда: студент программы А (2026) задаёт вопрос
        const context = await getProgramRagContext({
            userId: 'u1',
            query: 'Когда экзамен?',
            embedder: fakeEmbedder([1, 0]),
        })

        // Тогда: использованы только документы программы А текущего года
        expect(context.status).toBe('ready')
        expect(context.chunks.map((chunk) => chunk.documentId)).toEqual(['doc-a-2026'])
        expect(context.sources.map((source) => source.documentId)).toEqual(['doc-a-2026'])
        expect(context.chunks.map((chunk) => chunk.content).join('\n')).not.toContain('Экзамен Б')
        expect(context.chunks.map((chunk) => chunk.content).join('\n')).not.toContain(
            'Экзамен А в мае'
        )
    })

    it('должен использовать документы новой специальности после смены в профиле без переиндексации', async () => {
        // Дано: студент сначала в программе А, затем сменил её на Б
        const allRows: ChunkRow[] = [
            row('pA', 2026, 'doc-a', 'План А', 'Экзамен А в июне.', [1, 0]),
            row('pB', 2026, 'doc-b', 'План Б', 'Экзамен Б в декабре.', [1, 0]),
        ]
        prismaMock.programDocumentChunk.findMany.mockImplementation(filterByWhere(allRows))
        prismaMock.user.findUnique
            .mockResolvedValueOnce({ programId: 'pA', program: PROGRAM_A })
            .mockResolvedValueOnce({ programId: 'pB', program: PROGRAM_B })

        // Когда: он спрашивает до и после смены специальности
        const before = await getProgramRagContext({
            userId: 'u1',
            query: 'Когда экзамен?',
            embedder: fakeEmbedder([1, 0]),
        })
        const after = await getProgramRagContext({
            userId: 'u1',
            query: 'Когда экзамен?',
            embedder: fakeEmbedder([1, 0]),
        })

        // Тогда: следующий вопрос сразу опирается на документы новой программы
        expect(before.sources.map((source) => source.documentId)).toEqual(['doc-a'])
        expect(after.sources.map((source) => source.documentId)).toEqual(['doc-b'])
        expect(prismaMock.programDocumentChunk.findMany).toHaveBeenLastCalledWith(
            expect.objectContaining({
                where: { document: { programId: 'pB', year: 2026 } },
            })
        )
    })

    it('должен возвращать unavailable, если провайдер эмбеддингов недоступен', async () => {
        // Дано: фрагменты есть, но запрос эмбеддингов падает
        prismaMock.programDocumentChunk.findMany.mockResolvedValue([
            row('pA', 2026, 'doc-a', 'План', 'Текст', [1, 0]),
        ])
        const failing: AIEmbedder = {
            name: 'gigachat',
            model: 'Embeddings',
            embed: vi.fn().mockRejectedValue(new Error('network')),
        }

        // Когда: студент задаёт вопрос
        const context = await getProgramRagContext({
            userId: 'u1',
            query: 'Вопрос',
            embedder: failing,
        })

        // Тогда: RAG не применяется, исключение не всплывает
        expect(context).toEqual({
            status: 'unavailable',
            programName: PROGRAM_A.programName,
            programYear: 2026,
            chunks: [],
            sources: [],
        })
    })

    it('должен возвращать ready без фрагментов, если ни один документ не похож на вопрос', async () => {
        // Дано: фрагменты есть, но их близость ниже порога
        prismaMock.programDocumentChunk.findMany.mockResolvedValue([
            row('pA', 2026, 'doc-a', 'План', 'Расписание кружка.', [0, 1]),
        ])

        // Когда: студент задаёт вопрос про другое
        const context = await getProgramRagContext({
            userId: 'u1',
            query: 'Когда экзамен?',
            embedder: fakeEmbedder([1, 0]),
        })

        // Тогда: статус ready без источников — модель ответит из общих знаний с пометкой
        expect(context.status).toBe('ready')
        expect(context.chunks).toEqual([])
        expect(context.sources).toEqual([])
    })
})

describe('Ранжирование фрагментов и источники', () => {
    it('должен считать косинусную близость и отбрасывать несовпадающие/нулевые векторы', () => {
        // Дано/Когда: одинаковые, ортогональные и некорректные векторы
        // Тогда: близость ограничена [-1, 1], а несовпадение размеров даёт 0
        expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1)
        expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0)
        expect(cosineSimilarity([1, 0], [1, 0, 0])).toBe(0)
        expect(cosineSimilarity([0, 0], [1, 0])).toBe(0)
    })

    it('должен отбирать top-K лучших фрагментов выше порога и сортировать по убыванию', () => {
        // Дано: три фрагмента с разной близостью к запросу
        const candidates = [
            { documentId: 'd1', title: 'A', content: 'a', embedding: [0.5, 0.5] },
            { documentId: 'd2', title: 'B', content: 'b', embedding: [1, 0] },
            { documentId: 'd3', title: 'C', content: 'c', embedding: [0, 1] },
        ]

        // Когда: ранжируем с topK = 1
        const ranked = rankProgramChunks(candidates, [1, 0], { topK: 1, minScore: 0.3 })

        // Тогда: выбран самый близкий фрагмент
        expect(ranked).toHaveLength(1)
        expect(ranked[0]?.documentId).toBe('d2')
    })

    it('должен объединять источники по документу в порядке лучших фрагментов', () => {
        // Дано: два фрагмента одного документа и один другого
        const chunks = [
            { documentId: 'd2', title: 'B', content: 'b', url: '/api/program-documents/d2', score: 0.9 },
            { documentId: 'd1', title: 'A', content: 'a1', url: '/api/program-documents/d1', score: 0.8 },
            { documentId: 'd1', title: 'A', content: 'a2', url: '/api/program-documents/d1', score: 0.7 },
        ]

        // Когда/Тогда: документ-источник не дублируется
        expect(collectRagSources(chunks)).toEqual([
            { documentId: 'd2', title: 'B', url: '/api/program-documents/d2' },
            { documentId: 'd1', title: 'A', url: '/api/program-documents/d1' },
        ])
    })
})
