import { describe, expect, it } from 'vitest'
import { resolveAIEmbedder, resolveAIProvider } from './provider'

// Живые проверки провайдеров с реальными ключами. Если ключей нет — тесты
// пропускаются, поэтому CI без секретов остаётся зелёным. Запуск только этих
// проверок: `npm run test:ai:live` (ключи должны быть в окружении процесса).
// Для GigaChat нужны GIGACHAT_CLIENT_ID/GIGACHAT_CLIENT_SECRET или GIGACHAT_AUTH_KEY.
// Если GigaChat отвечает 403 (гео-блок) — фиксируем это в PR и переводим
// AI_PROVIDER=routerai как основной провайдер.
const gigachatReady =
    Boolean(process.env.GIGACHAT_AUTH_KEY) ||
    Boolean(process.env.GIGACHAT_CLIENT_ID && process.env.GIGACHAT_CLIENT_SECRET)

const routeraiReady = Boolean(process.env.ROUTERAI_API_KEY)

const describeGigaChat = gigachatReady ? describe : describe.skip
const describeRouterAI = routeraiReady ? describe : describe.skip

describeGigaChat('GigaChat: живой тестовый запрос', () => {
    it(
        'должен получить ответ и зафиксировать usage без вывода ключей',
        async () => {
            // Дано: валидные ключи GigaChat в окружении
            const provider = resolveAIProvider({ ...process.env, AI_PROVIDER: 'gigachat' })

            // Когда: отправляем короткий тестовый запрос
            const result = await provider.chat({
                messages: [{ role: 'user', content: 'Ответь одним словом: тест' }],
                maxTokens: 20,
            })

            // Тогда: ответ непустой, tokensUsed зафиксирован, в лог не попадают ключи
            console.info('[GigaChat] тестовый запрос выполнен', {
                model: result.model,
                tokensUsed: result.tokensUsed,
                estimated: result.usage.estimated,
            })
            expect(result.text.trim().length).toBeGreaterThan(0)
            expect(result.tokensUsed).toBeGreaterThan(0)
            expect(result.provider).toBe('gigachat')
        },
        30_000
    )
})

describeRouterAI('RouterAI: живой тестовый запрос', () => {
    it(
        'должен получить ответ и зафиксировать usage без вывода ключей',
        async () => {
            // Дано: валидный ключ RouterAI в окружении
            const provider = resolveAIProvider({ ...process.env, AI_PROVIDER: 'routerai' })

            // Когда: отправляем короткий тестовый запрос
            const result = await provider.chat({
                messages: [{ role: 'user', content: 'Ответь одним словом: тест' }],
                maxTokens: 20,
            })

            // Тогда: ответ непустой, tokensUsed зафиксирован, контракт не зависит от провайдера
            console.info('[RouterAI] тестовый запрос выполнен', {
                model: result.model,
                tokensUsed: result.tokensUsed,
                estimated: result.usage.estimated,
            })
            expect(result.text.trim().length).toBeGreaterThan(0)
            expect(result.tokensUsed).toBeGreaterThan(0)
            expect(result.provider).toBe('routerai')
        },
        30_000
    )

    it(
        'должен строить эмбеддинги RouterAI для RAG без вывода ключей',
        async () => {
            // Дано: валидный ключ RouterAI в окружении
            const embedder = resolveAIEmbedder({
                ...process.env,
                AI_EMBEDDINGS_PROVIDER: 'routerai',
            })

            // Когда: получаем вектор для короткого текста
            const [vector] = await embedder.embed(['Проверка эмбеддингов для RAG'])

            // Тогда: вектор непустой, в лог не попадают ключи
            console.info('[RouterAI embeddings] тестовый запрос выполнен', {
                model: embedder.model,
                dimensions: vector?.length ?? 0,
            })
            expect(vector?.length ?? 0).toBeGreaterThan(0)
        },
        30_000
    )
})
