// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: {
        programDocument: { findUnique: vi.fn() },
    },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

import { GET } from './route'

function context(id: string) {
    return { params: Promise.resolve({ id }) }
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Отдача PDF документа программы из БД', () => {
    it('должен отдавать PDF с типом application/pdf', async () => {
        // Дано: документ сохранён в БД
        prismaMock.programDocument.findUnique.mockResolvedValue({
            data: new Uint8Array([37, 80, 68, 70]),
        })

        // Когда: пользователь открывает ссылку на документ
        const response = await GET(
            new Request('http://localhost/api/program-documents/d1'),
            context('d1')
        )

        // Тогда: браузер открывает PDF, а не скачивает файл
        expect(response.status).toBe(200)
        expect(response.headers.get('Content-Type')).toBe('application/pdf')
        expect(response.headers.get('Content-Disposition')).toBe('inline')
        await expect(response.arrayBuffer()).resolves.toHaveProperty('byteLength', 4)
    })

    it('должен возвращать 404 для записи без файла', async () => {
        // Дано: запись осталась с прежних времён и не содержит файла
        prismaMock.programDocument.findUnique.mockResolvedValue({ data: null })

        // Когда: открывается старая ссылка
        const response = await GET(
            new Request('http://localhost/api/program-documents/old'),
            context('old')
        )

        // Тогда: мёртвая ссылка не выглядит рабочей
        expect(response.status).toBe(404)
    })

    it('должен возвращать 404, если документа нет', async () => {
        // Дано: документа с таким id нет
        prismaMock.programDocument.findUnique.mockResolvedValue(null)

        // Когда: открывается ссылка
        const response = await GET(
            new Request('http://localhost/api/program-documents/missing'),
            context('missing')
        )

        // Тогда: 404
        expect(response.status).toBe(404)
    })
})
