// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: {
        user: { findUnique: vi.fn() },
    },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

import { GET } from './route'

function context(userId: string) {
    return { params: Promise.resolve({ userId }) }
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('Отдача аватара из БД', () => {
    it('должен отдавать сохранённые байты с корректным типом', async () => {
        // Дано: у пользователя сохранён PNG-аватар
        const data = new Uint8Array([137, 80, 78, 71])
        prismaMock.user.findUnique.mockResolvedValue({
            avatarData: data,
            avatarMimeType: 'image/png',
        })

        // Когда: браузер запрашивает аватар
        const response = await GET(new Request('http://localhost/api/avatars/u1'), context('u1'))

        // Тогда: возвращается изображение с версионным кэшем
        expect(response.status).toBe(200)
        expect(response.headers.get('Content-Type')).toBe('image/png')
        expect(response.headers.get('Cache-Control')).toContain('immutable')
        await expect(response.arrayBuffer()).resolves.toHaveProperty('byteLength', 4)
    })

    it('должен возвращать 404, если аватар не загружен', async () => {
        // Дано: у пользователя нет файла аватара
        prismaMock.user.findUnique.mockResolvedValue({
            avatarData: null,
            avatarMimeType: null,
        })

        // Когда: браузер запрашивает аватар
        const response = await GET(new Request('http://localhost/api/avatars/u1'), context('u1'))

        // Тогда: вместо битого изображения — 404, UI покажет инициалы
        expect(response.status).toBe(404)
    })

    it('должен возвращать 404, если пользователя нет', async () => {
        // Дано: пользователь не найден
        prismaMock.user.findUnique.mockResolvedValue(null)

        // Когда: браузер запрашивает аватар
        const response = await GET(new Request('http://localhost/api/avatars/x'), context('x'))

        // Тогда: 404, битое изображение не отдаётся
        expect(response.status).toBe(404)
    })
})
