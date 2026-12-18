import { describe, expect, it } from 'vitest'

import { consumeSSE, parseSSEFrame } from './chat-sse'

describe('Разбор SSE-потока ИИ-чата', () => {
    it('должен разбирать имя события и JSON-данные', () => {
        const parsed = parseSSEFrame('event: delta\ndata: {"delta":"Привет"}')

        expect(parsed).toEqual({ event: 'delta', data: { delta: 'Привет' } })
    })

    it('должен возвращать null для фрейма без данных и битого JSON', () => {
        expect(parseSSEFrame('event: ping')).toBeNull()
        expect(parseSSEFrame('event: delta\ndata: {oops')).toBeNull()
    })

    it('должен склеивать события, разрезанные между чанками', async () => {
        const encoder = new TextEncoder()
        const body = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(encoder.encode('event: delta\ndata: {"delta":"Нач'))
                controller.enqueue(encoder.encode('ните"}\n\nevent: done\ndata: {"assistantMessageId":"a1"}'))
                controller.close()
            },
        })

        const events: Array<{ event: string; data: unknown }> = []
        await consumeSSE(body, (event) => events.push(event))

        expect(events).toEqual([
            { event: 'delta', data: { delta: 'Начните' } },
            { event: 'done', data: { assistantMessageId: 'a1' } },
        ])
    })
})
