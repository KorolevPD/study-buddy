// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { authMock, prismaMock } = vi.hoisted(() => ({
    authMock: {
        getCurrentUser: vi.fn(),
    },
    prismaMock: {
        task: {
            findFirst: vi.fn(),
        },
        taskAttachment: {
            findFirst: vi.fn(),
        },
    },
}))

vi.mock('@/lib/auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

import { GET } from './route'

const USER = { id: 'u1', role: 'STUDENT' as const, groupId: 'g1' }
const PARAMS = Promise.resolve({ taskId: 't1', attachmentId: 'a1' })
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

function request(): Request {
    return new Request('http://localhost/api/tasks/t1/attachments/a1')
}

beforeEach(() => {
    vi.clearAllMocks()
    authMock.getCurrentUser.mockResolvedValue(USER)
    prismaMock.task.findFirst.mockResolvedValue({ id: 't1' })
    prismaMock.taskAttachment.findFirst.mockResolvedValue({
        data: PNG,
        mimeType: 'image/png',
        sizeBytes: PNG.byteLength,
    })
})

describe('GET /api/tasks/:taskId/attachments/:attachmentId (Issue #59)', () => {
    it('должен отдавать файл с проверкой доступа к заданию', async () => {
        // Дано: задача видна пользователю, вложение существует
        // Когда: запрашивается файл
        const response = await GET(request(), { params: PARAMS })

        // Тогда: отдаётся изображение с заголовками кэша и длины
        expect(response.status).toBe(200)
        expect(response.headers.get('Content-Type')).toBe('image/png')
        expect(response.headers.get('Content-Length')).toBe(String(PNG.byteLength))
        expect(response.headers.get('Cache-Control')).toBe('private, max-age=3600')
        expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG)

        // Тогда: доступ проверяется через видимость задачи, а вложение — по taskId
        expect(prismaMock.task.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    id: 't1',
                    OR: [{ userId: 'u1' }, { groupId: 'g1' }],
                },
            })
        )
        expect(prismaMock.taskAttachment.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: 'a1', taskId: 't1' } })
        )
    })

    it('должен отвечать 404 без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: запрашивается файл
        const response = await GET(request(), { params: PARAMS })

        // Тогда: 404 без чтения БД
        expect(response.status).toBe(404)
        expect(prismaMock.task.findFirst).not.toHaveBeenCalled()
    })

    it('должен отвечать 404 на чужую личную задачу', async () => {
        // Дано: задача не видна пользователю
        prismaMock.task.findFirst.mockResolvedValue(null)

        // Когда: запрашивается файл по прямому URL
        const response = await GET(request(), { params: PARAMS })

        // Тогда: 404, вложение не читается
        expect(response.status).toBe(404)
        expect(prismaMock.taskAttachment.findFirst).not.toHaveBeenCalled()
    })

    it('должен отвечать 404, если вложение удалено', async () => {
        // Дано: задача видна, но вложения уже нет
        prismaMock.taskAttachment.findFirst.mockResolvedValue(null)

        // Когда: запрашивается сохранённая ссылка
        const response = await GET(request(), { params: PARAMS })

        // Тогда: 404 без раскрытия данных
        expect(response.status).toBe(404)
    })
})
