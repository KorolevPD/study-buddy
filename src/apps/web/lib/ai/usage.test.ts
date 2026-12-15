import { describe, expect, it } from 'vitest'
import {
    TOKEN_FALLBACK_CHARS_PER_TOKEN,
    VISION_IMAGE_FALLBACK_TOKENS,
    estimateTokens,
    estimateTokensForTexts,
    resolveTokenUsage,
} from './usage'

describe('Fallback-оценка токенов', () => {
    it('должен считать токены как ceil(символы / 3.5)', () => {
        // Дано: константа fallback — 3.5 символа на токен
        // Когда: оцениваем тексты разной длины
        // Тогда: результат округляется вверх
        expect(TOKEN_FALLBACK_CHARS_PER_TOKEN).toBe(3.5)
        expect(estimateTokens('')).toBe(0)
        expect(estimateTokens('a')).toBe(1)
        expect(estimateTokens('abcd')).toBe(2)
        expect(estimateTokens('abcdefg')).toBe(2)
        expect(estimateTokens('abcdefgh')).toBe(3)
    })

    it('должен считать суммарные символы набора текстов, а не сумму округлений', () => {
        // Дано: два текста по 3 и 4 символа
        // Когда: оцениваем их вместе
        // Тогда: ceil(7 / 3.5) = 2, а не 1 + 2
        expect(estimateTokensForTexts(['abc', 'defg'])).toBe(2)
        expect(estimateTokensForTexts([])).toBe(0)
    })
})

describe('resolveTokenUsage', () => {
    it('должен использовать usage провайдера, если он отдал total_tokens', () => {
        // Дано: провайдер вернул total_tokens = 42
        // Когда: считаем токены
        // Тогда: fallback не применяется, estimated = false
        const usage = resolveTokenUsage({
            promptTexts: ['длинный запрос'],
            completionText: 'ответ',
            usage: { prompt_tokens: 30, completion_tokens: 12, total_tokens: 42 },
        })

        expect(usage).toEqual({
            promptTokens: 30,
            completionTokens: 12,
            totalTokens: 42,
            estimated: false,
        })
    })

    it('должен складывать prompt_tokens и completion_tokens, если total_tokens отсутствует', () => {
        // Дано: провайдер вернул только prompt/completion
        // Когда: считаем токены
        // Тогда: итог — их сумма
        const usage = resolveTokenUsage({
            promptTexts: ['запрос'],
            completionText: 'ответ',
            usage: { prompt_tokens: 10, completion_tokens: 5 },
        })

        expect(usage).toEqual({
            promptTokens: 10,
            completionTokens: 5,
            totalTokens: 15,
            estimated: false,
        })
    })

    it('должен применять fallback ceil(chars / 3.5), если провайдер не отдал usage', () => {
        // Дано: usage отсутствует, запрос 4 символа и ответ 3 символа
        // Когда: считаем токены
        // Тогда: ceil(7 / 3.5) = 2, estimated = true
        const usage = resolveTokenUsage({
            promptTexts: ['abcd'],
            completionText: 'efg',
        })

        expect(usage).toEqual({
            promptTokens: 2,
            completionTokens: 1,
            totalTokens: 2,
            estimated: true,
        })
    })

    it('должен применять fallback, если usage нулевой или некорректный', () => {
        // Дано: нулевой и строковый usage
        // Когда: считаем токены
        // Тогда: оба случая уходят в fallback
        const zero = resolveTokenUsage({
            promptTexts: ['abcd'],
            completionText: 'efg',
            usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        })
        const invalid = resolveTokenUsage({
            promptTexts: ['abcd'],
            completionText: 'efg',
            usage: { total_tokens: 'много' },
        })

        expect(zero).toMatchObject({ totalTokens: 2, estimated: true })
        expect(invalid).toMatchObject({ totalTokens: 2, estimated: true })
    })

    it('должен возвращать нули для пустого запроса и ответа', () => {
        // Дано: пустые тексты
        // Когда: считаем токены
        // Тогда: totalTokens = 0
        const usage = resolveTokenUsage({ promptTexts: [], completionText: '' })
        expect(usage.totalTokens).toBe(0)
        expect(usage.estimated).toBe(true)
    })

    it('должен учитывать изображения в fallback-оценке vision-запроса', () => {
        // Дано: тексты 4+3 символа и два изображения без provider usage
        // Когда: считаем токены
        // Тогда: к текстовым токенам добавляется резерв на изображения
        const usage = resolveTokenUsage({
            promptTexts: ['abcd'],
            completionText: 'efg',
            imageCount: 2,
        })

        expect(usage.promptTokens).toBe(2 + 2 * VISION_IMAGE_FALLBACK_TOKENS)
        expect(usage.totalTokens).toBe(2 + 2 * VISION_IMAGE_FALLBACK_TOKENS)
        expect(usage.estimated).toBe(true)
    })
})
