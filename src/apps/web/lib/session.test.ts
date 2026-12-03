import { describe, it, expect } from 'vitest'
import {
    SESSION_COOKIE,
    signSession,
    verifySessionToken,
    type SessionPayload,
} from './session'

const SECRET = 'test-secret-for-session-signing-1234567890'

function payload(overrides: Partial<SessionPayload> = {}): SessionPayload {
    return {
        userId: 'user-1',
        role: 'STUDENT',
        exp: Math.floor(Date.now() / 1000) + 3600,
        ...overrides,
    }
}

describe('Сессионная cookie', () => {
    it('должен подписывать и проверять корректную сессию', () => {
        // Дано: валидный payload
        const token = signSession(payload(), SECRET)

        // Когда: токен проверяется
        const session = verifySessionToken(token, SECRET)

        // Тогда: возвращается исходный пользователь и роль
        expect(session?.userId).toBe('user-1')
        expect(session?.role).toBe('STUDENT')
        expect(SESSION_COOKIE).toBe('study_buddy_session')
    })

    it('должен отклонять подделанную подпись', () => {
        // Дано: токен, подписанный другим секретом
        const token = signSession(payload(), 'other-secret-1234567890')

        // Когда: он проверяется нашим секретом
        // Тогда: сессия недействительна
        expect(verifySessionToken(token, SECRET)).toBeNull()
    })

    it('должен отклонять истёкшую сессию', () => {
        // Дано: сессия с истёкшим сроком
        const token = signSession(payload({ exp: Math.floor(Date.now() / 1000) - 1 }), SECRET)

        // Когда/Тогда: проверка возвращает null
        expect(verifySessionToken(token, SECRET)).toBeNull()
    })

    it('должен отклонять мусор вместо токена', () => {
        // Дано: случайные строки
        // Когда/Тогда: любая из них не считается сессией
        expect(verifySessionToken(undefined, SECRET)).toBeNull()
        expect(verifySessionToken('', SECRET)).toBeNull()
        expect(verifySessionToken('garbage', SECRET)).toBeNull()
        expect(verifySessionToken('a.b', SECRET)).toBeNull()
    })
})
