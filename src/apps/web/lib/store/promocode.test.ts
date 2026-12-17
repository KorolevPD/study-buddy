import { describe, expect, it } from 'vitest'

import { generatePromocode } from './promocode'

describe('Генерация промокода', () => {
    it('должен возвращать ровно 8 символов A-Z0-9', () => {
        // Дано/Когда: промокод генерируется многократно
        // Тогда: каждый код состоит из 8 заглавных латинских букв или цифр
        for (let attempt = 0; attempt < 200; attempt += 1) {
            expect(generatePromocode()).toMatch(/^[A-Z0-9]{8}$/)
        }
    })

    it('должен выдавать разные коды при повторных вызовах', () => {
        // Дано/Когда: генерируем набор кодов
        const codes = new Set(Array.from({ length: 50 }, () => generatePromocode()))

        // Тогда: повторов практически нет (36^8 — колоссальное пространство)
        expect(codes.size).toBeGreaterThan(45)
    })
})
