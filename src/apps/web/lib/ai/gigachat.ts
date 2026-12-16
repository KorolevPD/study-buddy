import {
    AIProviderConfigError,
    AIProviderRequestError,
    assertChatRequest,
    countRequestImages,
    getMessageText,
    hasImageParts,
    toOpenAIMessage,
    type AIChatRequest,
    type AIChatResult,
    type AIProvider,
} from './provider-types'
import {
    GIGACHAT_DEFAULT_BASE_URL,
    GIGACHAT_DEFAULT_OAUTH_URL,
    GIGACHAT_DEFAULT_SCOPE,
    createGigaChatConnection,
    type GigaChatAuthConfig,
} from './gigachat-auth'
import {
    extractOpenAICompatiblePayload,
    performFetch,
    readErrorBody,
    readJson,
    sanitizeProviderError,
} from './http'
import { resolveTokenUsage } from './usage'

export {
    GIGACHAT_DEFAULT_BASE_URL,
    GIGACHAT_DEFAULT_OAUTH_URL,
    GIGACHAT_DEFAULT_SCOPE,
} from './gigachat-auth'

export const GIGACHAT_DEFAULT_MODEL = 'GigaChat'

export interface GigaChatConfig extends GigaChatAuthConfig {
    model?: string
    temperature?: number
    maxTokens?: number
}

/**
 * Собственный адаптер GigaChat на `fetch`: OAuth `client_id`/`client_secret`,
 * Bearer-токен и OpenAI-совместимый `POST /v1/chat/completions`.
 *
 * Российский корневой сертификат подключается на уровне процесса:
 * `NODE_EXTRA_CA_CERTS=/path/to/russian_trusted_root_ca.pem`.
 */
export function createGigaChatProvider(config: GigaChatConfig = {}): AIProvider {
    const { baseUrl, fetchImpl, secrets, getAccessToken } = createGigaChatConnection(config)
    const model = config.model?.trim() || GIGACHAT_DEFAULT_MODEL

    async function sendChat(request: AIChatRequest, accessToken: string): Promise<Response> {
        const body: Record<string, unknown> = {
            model,
            messages: request.messages.map(toOpenAIMessage),
            temperature: request.temperature ?? config.temperature ?? 0.3,
            stream: false,
        }
        const maxTokens = request.maxTokens ?? config.maxTokens
        if (maxTokens !== undefined) body.max_tokens = maxTokens

        return performFetch(
            fetchImpl,
            `${baseUrl}/v1/chat/completions`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify(body),
                signal: request.signal,
            },
            'gigachat',
            [...secrets, accessToken]
        )
    }

    return {
        name: 'gigachat',
        model,
        // GigaChat не поддерживает изображения в рамках Issue #59.
        supportsVision: false,
        async chat(request: AIChatRequest): Promise<AIChatResult> {
            assertChatRequest(request)

            if (request.messages.some(hasImageParts)) {
                throw new AIProviderConfigError(
                    'GigaChat не поддерживает изображения. Для работы с изображениями выберите провайдера RouterAI (AI_PROVIDER=routerai).'
                )
            }

            let accessToken = await getAccessToken()
            let response = await sendChat(request, accessToken)

            // Токен мог истечь между кешем и вызовом — обновляем один раз.
            if (response.status === 401) {
                accessToken = await getAccessToken(true)
                response = await sendChat(request, accessToken)
            }

            if (!response.ok) {
                const body = await readErrorBody(response, [...secrets, accessToken])
                throw new AIProviderRequestError(
                    `GigaChat вернул ${response.status}${body ? `: ${body}` : ''}`,
                    { provider: 'gigachat', status: response.status }
                )
            }

            const payload = extractOpenAICompatiblePayload(
                await readJson(response, 'gigachat'),
                model,
                'gigachat'
            )
            const usage = resolveTokenUsage({
                promptTexts: request.messages.map(getMessageText),
                completionText: payload.text,
                usage: payload.usage,
                imageCount: countRequestImages(request.messages),
            })

            return {
                text: payload.text,
                provider: 'gigachat',
                model: payload.model,
                usage,
                tokensUsed: usage.totalTokens,
            }
        },
    }
}

/** Очищает текст ошибки от ключей; экспортируется для проверок и логов. */
export function sanitizeGigaChatError(text: string, secrets: readonly string[] = []): string {
    return sanitizeProviderError(text, secrets)
}
