import { createGigaChatProvider } from './gigachat'
import { createGigaChatEmbedder } from './gigachat-embeddings'
import {
    AI_PROVIDER_NAMES,
    AIProviderConfigError,
    DEFAULT_AI_PROVIDER,
    type AIEmbedder,
    type AIProvider,
    type AIProviderName,
} from './provider-types'
import { createRouterAIProvider } from './routerai'

export * from './provider-types'
export * from './usage'
export { createGigaChatProvider, type GigaChatConfig } from './gigachat'
export {
    createGigaChatEmbedder,
    GIGACHAT_DEFAULT_EMBEDDINGS_MODEL,
    type GigaChatEmbedderConfig,
} from './gigachat-embeddings'
export { createRouterAIProvider, type RouterAIConfig } from './routerai'

/** Переменные окружения, от которых зависит выбор провайдера. */
export type AIEnvironment = Record<string, string | undefined>

/**
 * Разбирает `AI_PROVIDER`. Пустое значение трактуется как провайдер по умолчанию,
 * неизвестное — как ошибка конфигурации с перечнем допустимых значений.
 */
export function parseAIProvider(value: string | undefined): AIProviderName {
    const normalized = (value ?? '').trim().toLowerCase()
    if (normalized.length === 0) return DEFAULT_AI_PROVIDER

    if ((AI_PROVIDER_NAMES as readonly string[]).includes(normalized)) {
        return normalized as AIProviderName
    }

    throw new AIProviderConfigError(
        `Неизвестный AI_PROVIDER: "${value}". Допустимые значения: ${AI_PROVIDER_NAMES.join(', ')}`
    )
}

/**
 * Создаёт провайдера по `AI_PROVIDER` и ключам из окружения.
 *
 * Выбрасывает `AIProviderConfigError` при неизвестном провайдере или отсутствии
 * ключей — это ошибка конфигурации, а не отказ внешнего сервиса.
 */
export function resolveAIProvider(env: AIEnvironment = process.env): AIProvider {
    const provider = parseAIProvider(env.AI_PROVIDER)

    switch (provider) {
        case 'gigachat':
            return createGigaChatProvider({
                clientId: env.GIGACHAT_CLIENT_ID,
                clientSecret: env.GIGACHAT_CLIENT_SECRET,
                authKey: env.GIGACHAT_AUTH_KEY,
                scope: env.GIGACHAT_SCOPE,
                model: env.GIGACHAT_MODEL,
                baseUrl: env.GIGACHAT_BASE_URL,
                oauthUrl: env.GIGACHAT_OAUTH_URL,
            })
        case 'routerai':
            return createRouterAIProvider({
                apiKey: env.ROUTERAI_API_KEY,
                baseUrl: env.ROUTERAI_BASE_URL,
                model: env.ROUTERAI_MODEL,
            })
    }
}

/**
 * Провайдер для рантайма приложения. Создаётся из текущего `process.env`;
 * вызывающий код не должен знать, какой именно провайдер выбран.
 */
export function getAIProvider(): AIProvider {
    return resolveAIProvider(process.env)
}

/**
 * Эмбеддер для RAG (Issue #69) — всегда GigaChat: чат-провайдер может быть
 * другим, но векторный индекс строится моделью эмбеддингов GigaChat.
 * Отсутствие ключей — ошибка конфигурации; вызывающий код RAG ловит её и
 * работает без документов программы.
 */
export function resolveAIEmbedder(env: AIEnvironment = process.env): AIEmbedder {
    return createGigaChatEmbedder({
        clientId: env.GIGACHAT_CLIENT_ID,
        clientSecret: env.GIGACHAT_CLIENT_SECRET,
        authKey: env.GIGACHAT_AUTH_KEY,
        scope: env.GIGACHAT_SCOPE,
        model: env.GIGACHAT_EMBEDDINGS_MODEL,
        baseUrl: env.GIGACHAT_BASE_URL,
        oauthUrl: env.GIGACHAT_OAUTH_URL,
    })
}

/** Эмбеддер для рантайма приложения из текущего `process.env`. */
export function getAIEmbedder(): AIEmbedder {
    return resolveAIEmbedder(process.env)
}
