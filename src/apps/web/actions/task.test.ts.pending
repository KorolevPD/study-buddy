import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createTaskAction } from './task'
// Мокаем Prisma и авторизацию, чтобы тест был быстрым
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'

vi.mock('@/lib/prisma', () => ({
    prisma: {
        task: {
            create: vi.fn(),
        },
    },
}))

vi.mock('@/lib/auth', () => ({
    getCurrentUser: vi.fn(),
}))

describe('createTaskAction', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('должен сохранять задание со статусом PENDING, если староста указал баллы', async () => {
        // Дано: пользователь - староста
        vi.mocked(getCurrentUser).mockResolvedValue({ id: '1', role: 'HEADMAN' } as any)
        vi.mocked(prisma.task.create).mockResolvedValue({ id: 'task-1', status: 'PENDING' } as any)

        // Когда: он создает задание с баллами
        const formData = new FormData()
        formData.append('title', 'Контрольная')
        formData.append('points', '10')

        // Тогда: задание создается со статусом PENDING
        const result = await createTaskAction(formData)

        expect(prisma.task.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ status: 'PENDING' })
            })
        )
        expect(result.status).toBe('PENDING')
    })
})