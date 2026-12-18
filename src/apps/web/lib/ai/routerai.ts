import {
    AIProviderConfigError,
    AIProviderRequestError,
    assertChatRequest,
    countRequestImages,
    getMessageText,
    toOpenAIMessage,
    type AIChatRequest,
    type AIChatResult,
    type AIProvider,
} from './provider-types'
import { extractOpenAICompatiblePayload, performFetch, readErrorBody, readJson } from './http'
import { resolveTokenUsage } from './usage'

export const ROUTERAI_DEFAULT_BASE_URL = 'https://routerai.ru/api/v1'
export const ROUTERAI_DEFAULT_MODEL = 'openai/gpt-4o-mini'

export interface RouterAIConfig {
    apiKey?: string
    baseUrl?: string
    model?: string
    temperature?: number
    maxTokens?: number
    /** Подмена fetch в тестах. */
    fetchImpl?: typeof fetch
}

function normalizeUrl(value: string): string {
    try {
        const url = new URL(value)
        if (url.protocol !== 'https:' && url.protocol !== 'http:') {
            throw new Error('unsupported protocol')
        }
        return url.toString().replace(/\/$/, '')
    } catch {
        throw new AIProviderConfigError('ROUTERAI_BASE_URL должен быть корректным URL')
    }
}

/**
 * Адаптер RouterAI: OpenAI-совместимый `POST /chat/completions` с Bearer-ключом.
 * Скрывает от приложения отличия провайдера за общим интерфейсом `AIProvider`.
 */
export function createRouterAIProvider(config: RouterAIConfig = {}): AIProvider {
    const apiKey = config.apiKey?.trim()
    if (!apiKey) {
        throw new AIProviderConfigError('Для RouterAI задайте ROUTERAI_API_KEY')
    }

    const baseUrl = normalizeUrl(config.baseUrl?.trim() || ROUTERAI_DEFAULT_BASE_URL)
    const model = config.model?.trim() || ROUTERAI_DEFAULT_MODEL
    const fetchImpl = config.fetchImpl ?? fetch
    const secrets = [apiKey]

    return {
        name: 'routerai',
        model,
        // RouterAI — единственный провайдер изображений в проекте (Issue #59).
        supportsVision: true,
        async chat(request: AIChatRequest): Promise<AIChatResult> {
            assertChatRequest(request)

            const body: Record<string, unknown> = {
                model,
                messages: request.messages.map(toOpenAIMessage),
                temperature: request.temperature ?? config.temperature ?? 0.3,
                stream: false,
            }
            const maxTokens = request.maxTokens ?? config.maxTokens
            if (maxTokens !== undefined) body.max_tokens = maxTokens

            const response = await performFetch(
                fetchImpl,
                `${baseUrl}/chat/completions`,
                {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                    },
                    body: JSON.stringify(body),
                    signal: request.signal,
                },
                'routerai',
                secrets
            )

            if (!response.ok) {
                const errorBody = await readErrorBody(response, secrets)
                throw new AIProviderRequestError(
                    `RouterAI вернул ${response.status}${errorBody ? `: ${errorBody}` : ''}`,
                    { provider: 'routerai', status: response.status }
                )
            }

            const payload = extractOpenAICompatiblePayload(
                await readJson(response, 'routerai'),
                model,
                'routerai'
            )
            const usage = resolveTokenUsage({
                promptTexts: request.messages.map(getMessageText),
                completionText: payload.text,
                usage: payload.usage,
                imageCount: countRequestImages(request.messages),
            })

            return {
                text: payload.text,
                provider: 'routerai',
                model: payload.model,
                usage,
                tokensUsed: usage.totalTokens,
            }
        },
    }
}
