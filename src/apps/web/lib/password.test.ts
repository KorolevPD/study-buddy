import { describe, it, expect } from 'vitest'
import { hashPassword, verifyPassword, hashResetToken, generateResetToken } from './password'

describe('Хеширование паролей', () => {
    it('должен хранить пароль только в виде хеша, а не открытым текстом', async () => {
        // Дано: пароль пользователя
        const password = 'SuperSecret123'

        // Когда: пароль хешируется
        const hash = await hashPassword(password)

        // Тогда: в хеше нет исходного пароля и используется алгоритм scrypt
        expect(hash).not.toContain(password)
        expect(hash.startsWith('scrypt$')).toBe(true)
    })

    it('должен подтверждать верный пароль и отклонять неверный', async () => {
        // Дано: сохранённый хеш пароля
        const hash = await hashPassword('SuperSecret123')

        // Когда/Тогда: верный пароль проходит проверку, неверный — нет
        await expect(verifyPassword('SuperSecret123', hash)).resolves.toBe(true)
        await expect(verifyPassword('SuperSecret124', hash)).resolves.toBe(false)
    })

    it('должен выдавать разные хеши для одинаковых паролей (случайная соль)', async () => {
        // Дано: один и тот же пароль
        // Когда: он хешируется дважды
        const first = await hashPassword('SuperSecret123')
        const second = await hashPassword('SuperSecret123')

        // Тогда: хеши различаются, но оба валидны
        expect(first).not.toBe(second)
        await expect(verifyPassword('SuperSecret123', first)).resolves.toBe(true)
        await expect(verifyPassword('SuperSecret123', second)).resolves.toBe(true)
    })

    it('должен безопасно отклонять повреждённый формат хеша', async () => {
        // Дано: некорректная строка вместо хеша
        // Когда: выполняется проверка
        // Тогда: возвращается false, без исключения
        await expect(verifyPassword('any', 'not-a-hash')).resolves.toBe(false)
        await expect(verifyPassword('any', 'scrypt$1$2$3$bad$bad')).resolves.toBe(false)
    })
})

describe('Токены сброса пароля', () => {
    it('должен генерировать случайный токен и стабильный sha-256 хеш', () => {
        // Дано/Когда: создаются два токена и их хеши
        const first = generateResetToken()
        const second = generateResetToken()

        // Тогда: токены различаются, хеш детерминирован и не содержит токен
        expect(first).not.toBe(second)
        expect(hashResetToken(first)).toBe(hashResetToken(first))
        expect(hashResetToken(first)).toHaveLength(64)
        expect(hashResetToken(first)).not.toContain(first)
    })
})
