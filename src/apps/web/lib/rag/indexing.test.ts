// @vitest-environment node
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: {
        programDocument: {
            findMany: vi.fn(),
            findUnique: vi.fn(),
            update: vi.fn(),
        },
        programDocumentChunk: {
            deleteMany: vi.fn(),
            createMany: vi.fn(),
        },
    },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

import type { AIEmbedder } from '@/lib/ai/provider-types'
import { buildTextPdf } from './__fixtures__/pdf-fixture'
import { indexProgramDocuments } from './indexing'

const NOW = new Date('2026-12-16T10:00:00.000Z')

function indexHash(
    bytes: Uint8Array,
    name: AIEmbedder['name'] = 'gigachat',
    model = 'Embeddings'
): string {
    return createHash('sha256')
        .update(bytes)
        .update('\0')
        .update(name)
        .update('\0')
        .update(model)
        .digest('hex')
}

function fakeEmbedder(
    params: { name?: AIEmbedder['name']; model?: string } = {}
): AIEmbedder & { embed: ReturnType<typeof vi.fn> } {
    return {
        name: params.name ?? 'gigachat',
        model: params.model ?? 'Embeddings',
        embed: vi.fn(async (texts: readonly string[]) =>
            texts.map((_, index) => [1, index + 1])
        ),
    }
}

const SHORT_PDF = buildTextPdf([
    'Study program 09.03.01',
    'Program requires passing the exam in June.',
])

function documentRow(id: string, data: Uint8Array, indexHash: string | null = null, indexedAt: Date | null = null) {
    return { id, data: Buffer.from(data), indexHash, indexedAt }
}

beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    prismaMock.programDocument.findUnique.mockResolvedValue(null)
    prismaMock.programDocument.update.mockResolvedValue({})
    prismaMock.programDocumentChunk.deleteMany.mockResolvedValue({ count: 0 })
    prismaMock.programDocumentChunk.createMany.mockResolvedValue({ count: 0 })
})

describe('Автоматическая индексация документов программы', () => {
    it('должен извлекать текст PDF, резать на фрагменты и сохранять эмбеддинги', async () => {
        // Дано: у программы есть сохранённый PDF без индекса
        prismaMock.programDocument.findMany.mockResolvedValue([{ id: 'd1' }])
        prismaMock.programDocument.findUnique.mockResolvedValue(
            documentRow('d1', SHORT_PDF)
        )
        const embedder = fakeEmbedder()

        // Когда: после скачивания запускается индексация
        const summary = await indexProgramDocuments('p1', {
            embedder,
            now: () => NOW,
        })

        // Тогда: текст разбит на фрагменты, для них получены векторы
        expect(summary).toEqual({
            documents: 1,
            indexed: 1,
            empty: 0,
            skipped: 0,
            failed: 0,
            chunks: 1,
        })
        expect(embedder.embed).toHaveBeenCalledTimes(1)
        const [texts] = embedder.embed.mock.calls[0] as [string[]]
        expect(texts).toHaveLength(1)
        expect(texts[0]).toContain('Program requires passing the exam in June')

        // Тогда: фрагмент записан с вектором, документ помечен проиндексированным
        expect(prismaMock.programDocumentChunk.createMany).toHaveBeenCalledWith({
            data: [
                {
                    documentId: 'd1',
                    chunkIndex: 0,
                    content: expect.stringContaining('Study program 09.03.01'),
                    embedding: [1, 1],
                },
            ],
        })
        expect(prismaMock.programDocument.update).toHaveBeenCalledWith({
            where: { id: 'd1' },
            data: { indexHash: indexHash(SHORT_PDF), indexedAt: NOW },
        })
    })

    it('должен пропускать неизменившиеся документы при повторном скачивании без дублей', async () => {
        // Дано: PDF уже проиндексирован, хеш и время индексации совпадают
        prismaMock.programDocument.findMany.mockResolvedValue([{ id: 'd1' }])
        prismaMock.programDocument.findUnique.mockResolvedValue(
            documentRow('d1', SHORT_PDF, indexHash(SHORT_PDF), NOW)
        )
        const embedder = fakeEmbedder()

        // Когда: админ скачивает документы повторно
        const summary = await indexProgramDocuments('p1', {
            embedder,
            now: () => new Date('2026-12-17T10:00:00.000Z'),
        })

        // Тогда: фрагменты не пересоздаются и не дублируются
        expect(summary).toEqual({
            documents: 1,
            indexed: 0,
            empty: 0,
            skipped: 1,
            failed: 0,
            chunks: 0,
        })
        expect(embedder.embed).not.toHaveBeenCalled()
        expect(prismaMock.programDocumentChunk.deleteMany).not.toHaveBeenCalled()
        expect(prismaMock.programDocumentChunk.createMany).not.toHaveBeenCalled()
        expect(prismaMock.programDocument.update).not.toHaveBeenCalled()
    })

    it('должен заменять фрагменты изменившегося PDF, не оставляя старую версию', async () => {
        // Дано: PDF изменился — хеш отличается от сохранённого в индексе
        prismaMock.programDocument.findMany.mockResolvedValue([{ id: 'd1' }])
        prismaMock.programDocument.findUnique.mockResolvedValue(
            documentRow('d1', SHORT_PDF, 'hash-of-old-version', NOW)
        )
        const embedder = fakeEmbedder()

        // Когда: документы скачаны заново
        const summary = await indexProgramDocuments('p1', {
            embedder,
            now: () => NOW,
        })

        // Тогда: старые фрагменты удалены до вставки новых — дублей нет
        expect(summary.indexed).toBe(1)
        expect(prismaMock.programDocumentChunk.deleteMany).toHaveBeenCalledWith({
            where: { documentId: 'd1' },
        })
        expect(prismaMock.programDocumentChunk.createMany).toHaveBeenCalledTimes(1)
        expect(
            prismaMock.programDocumentChunk.deleteMany.mock.invocationCallOrder[0]
        ).toBeLessThan(
            prismaMock.programDocumentChunk.createMany.mock.invocationCallOrder[0] ??
                Infinity
        )
        expect(prismaMock.programDocument.update).toHaveBeenCalledWith({
            where: { id: 'd1' },
            data: { indexHash: indexHash(SHORT_PDF), indexedAt: NOW },
        })
    })

    it('должен переиндексировать неизменившийся PDF после смены модели эмбеддингов', async () => {
        // Дано: PDF не менялся, но в индексе хеш от другой модели эмбеддингов
        prismaMock.programDocument.findMany.mockResolvedValue([{ id: 'd1' }])
        prismaMock.programDocument.findUnique.mockResolvedValue(
            documentRow('d1', SHORT_PDF, indexHash(SHORT_PDF), NOW)
        )
        const embedder = fakeEmbedder({ name: 'routerai', model: 'baai/bge-m3' })

        // Когда: программа индексируется новым провайдером/моделью
        const summary = await indexProgramDocuments('p1', {
            embedder,
            now: () => NOW,
        })

        // Тогда: документ не пропущен, старые векторы заменены новыми
        expect(summary).toMatchObject({ indexed: 1, skipped: 0, failed: 0 })
        expect(embedder.embed).toHaveBeenCalledTimes(1)
        expect(prismaMock.programDocumentChunk.deleteMany).toHaveBeenCalledWith({
            where: { documentId: 'd1' },
        })
        expect(prismaMock.programDocument.update).toHaveBeenCalledWith({
            where: { id: 'd1' },
            data: {
                indexHash: indexHash(SHORT_PDF, 'routerai', 'baai/bge-m3'),
                indexedAt: NOW,
            },
        })
    })

    it('должен считать PDF без текстового слоя отдельным статусом empty, не вызывая эмбеддер', async () => {
        // Дано: PDF без текста (как скан без OCR)
        const emptyPdf = buildTextPdf([])
        prismaMock.programDocument.findMany.mockResolvedValue([{ id: 'd1' }])
        prismaMock.programDocument.findUnique.mockResolvedValue(
            documentRow('d1', emptyPdf)
        )
        const embedder = fakeEmbedder()

        // Когда: запускается индексация
        const summary = await indexProgramDocuments('p1', { embedder, now: () => NOW })

        // Тогда: документ не ломает индексацию, но не выдаётся за проиндексированный
        expect(summary).toEqual({
            documents: 1,
            indexed: 0,
            empty: 1,
            skipped: 0,
            failed: 0,
            chunks: 0,
        })
        expect(embedder.embed).not.toHaveBeenCalled()
        expect(prismaMock.programDocumentChunk.createMany).not.toHaveBeenCalled()
        expect(prismaMock.programDocument.update).toHaveBeenCalledWith({
            where: { id: 'd1' },
            data: { indexHash: indexHash(emptyPdf), indexedAt: NOW },
        })
    })

    it('должен убирать устаревшие фрагменты и не оставлять частичный индекс при сбое эмбеддера', async () => {
        // Дано: PDF изменился, но провайдер эмбеддингов недоступен
        prismaMock.programDocument.findMany.mockResolvedValue([{ id: 'd1' }])
        prismaMock.programDocument.findUnique.mockResolvedValue(
            documentRow('d1', SHORT_PDF, 'hash-of-old-version', NOW)
        )
        const failingEmbedder: AIEmbedder = {
            name: 'gigachat',
            model: 'Embeddings',
            embed: vi.fn().mockRejectedValue(new Error('provider is down')),
        }

        // Когда: запускается индексация
        const summary = await indexProgramDocuments('p1', {
            embedder: failingEmbedder,
            now: () => NOW,
        })

        // Тогда: старые фрагменты удалены, новые не записаны, индекс помечен неготовым и передана причина
        expect(summary).toEqual({
            documents: 1,
            indexed: 0,
            empty: 0,
            skipped: 0,
            failed: 1,
            chunks: 0,
            lastError: 'provider is down',
        })
        expect(prismaMock.programDocumentChunk.deleteMany).toHaveBeenCalledWith({
            where: { documentId: 'd1' },
        })
        expect(prismaMock.programDocumentChunk.createMany).not.toHaveBeenCalled()
        expect(prismaMock.programDocument.update).toHaveBeenCalledWith({
            where: { id: 'd1' },
            data: { indexHash: null, indexedAt: null },
        })
    })

    it('должен считать документ неиндексированным, если эмбеддер не настроен', async () => {
        // Дано: ключей эмбеддера нет (embedder = null), документ новый
        prismaMock.programDocument.findMany.mockResolvedValue([{ id: 'd1' }])
        prismaMock.programDocument.findUnique.mockResolvedValue(
            documentRow('d1', SHORT_PDF)
        )

        // Когда: запускается индексация
        const summary = await indexProgramDocuments('p1', { embedder: null, now: () => NOW })

        // Тогда: индекс не готов, но скачивание не падает; существующие фрагменты не трогаем
        expect(summary.failed).toBe(1)
        expect(summary.indexed).toBe(0)
        expect(summary.empty).toBe(0)
        expect(summary.lastError).toBe(
            'Эмбеддер недоступен: не заданы ключи провайдера эмбеддингов'
        )
        expect(prismaMock.programDocumentChunk.deleteMany).not.toHaveBeenCalled()
        expect(prismaMock.programDocumentChunk.createMany).not.toHaveBeenCalled()
        expect(prismaMock.programDocument.update).not.toHaveBeenCalled()
    })

    it('должен возвращать пустую сводку для программы без документов', async () => {
        // Дано: у программы нет сохранённых PDF
        prismaMock.programDocument.findMany.mockResolvedValue([])

        // Когда: запускается индексация
        const summary = await indexProgramDocuments('p1', {
            embedder: fakeEmbedder(),
        })

        // Тогда: ничего не индексируется
        expect(summary).toEqual({
            documents: 0,
            indexed: 0,
            empty: 0,
            skipped: 0,
            failed: 0,
            chunks: 0,
        })
        expect(prismaMock.programDocument.findUnique).not.toHaveBeenCalled()
    })
})
