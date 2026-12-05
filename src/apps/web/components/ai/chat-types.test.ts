import { describe, expect, it } from 'vitest'

import { countWords, isDescriptionEmpty, isDescriptionShort } from './chat-types'

describe('Проверки описания задачи для ИИ-чата', () => {
    it('должен считать пустыми null, пустую строку и строку из пробелов', () => {
        expect(isDescriptionEmpty(null)).toBe(true)
        expect(isDescriptionEmpty(undefined)).toBe(true)
        expect(isDescriptionEmpty('')).toBe(true)
        expect(isDescriptionEmpty('   \n\t ')).toBe(true)
        expect(isDescriptionEmpty('Подготовиться')).toBe(false)
    })

    it('должен считать слова, игнорируя лишние пробелы', () => {
        expect(countWords('  Решить   задачи 1–5 ')).toBe(3)
        expect(countWords('')).toBe(0)
    })

    it('должен считать описание коротким при 1–3 словах', () => {
        expect(isDescriptionShort('Контрольная')).toBe(true)
        expect(isDescriptionShort('Решить контрольную работу')).toBe(true)
        expect(isDescriptionShort('Решить все задачи из контрольной')).toBe(false)
        expect(isDescriptionShort('')).toBe(false)
    })
})
