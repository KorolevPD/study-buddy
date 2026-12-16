import { describe, expect, it } from 'vitest'
import { normalizeDocumentText, splitIntoChunks } from './chunk'

describe('Разбиение текста PDF на фрагменты', () => {
    it('должен возвращать пустой массив для пустого текста и пробелов', () => {
        // Дано/Когда: текст пустой или из пробелов и переводов строк
        // Тогда: фрагментов нет
        expect(splitIntoChunks('')).toEqual([])
        expect(splitIntoChunks('   \n\n\t  ')).toEqual([])
    })

    it('должен оставлять короткий текст одним фрагментом', () => {
        // Дано: короткий текст с лишними пробелами
        const text = 'Правила   приёма\n\n\n\nна 2026 год.'

        // Когда: режем на фрагменты
        const chunks = splitIntoChunks(text, { maxChars: 100, overlapChars: 10 })

        // Тогда: один нормализованный фрагмент
        expect(chunks).toEqual(['Правила приёма\n\nна 2026 год.'])
        expect(normalizeDocumentText(text)).toBe('Правила приёма\n\nна 2026 год.')
    })

    it('должен резать длинный текст на фрагменты не длиннее лимита с перекрытием', () => {
        // Дано: длинный текст из уникальных слов
        const words = Array.from({ length: 120 }, (_, index) => `слово${index}`)
        const text = words.join(' ')

        // Когда: режем на фрагменты с лимитом 200 и перекрытием 40
        const chunks = splitIntoChunks(text, { maxChars: 200, overlapChars: 40 })

        // Тогда: фрагментов несколько, ни один не длиннее лимита
        expect(chunks.length).toBeGreaterThan(1)
        for (const chunk of chunks) {
            expect(chunk.length).toBeGreaterThan(0)
            expect(chunk.length).toBeLessThanOrEqual(200)
        }

        // Тогда: соседние фрагменты перекрываются — начало следующего есть в конце предыдущего
        for (let index = 1; index < chunks.length; index += 1) {
            const previous = chunks[index - 1] as string
            const current = chunks[index] as string
            const firstToken = current.split(' ')[0] ?? ''
            expect(firstToken.length).toBeGreaterThan(0)
            expect(previous).toContain(firstToken)
        }

        // Тогда: все слова текста попали хотя бы в один фрагмент
        const joined = chunks.join(' ')
        for (const word of words) {
            expect(joined).toContain(word)
        }
    })

    it('должен резать текст без пробелов по жёсткой границе', () => {
        // Дано: одна длинная строка без пробелов
        const text = 'а'.repeat(25)

        // Когда: режем с лимитом 10 и перекрытием 2
        const chunks = splitIntoChunks(text, { maxChars: 10, overlapChars: 2 })

        // Тогда: фрагменты не длиннее лимита и покрывают весь текст
        expect(chunks.every((chunk) => chunk.length <= 10)).toBe(true)
        expect(chunks.length).toBeGreaterThan(2)
        expect(chunks.at(-1)).toContain('а')
    })
})
