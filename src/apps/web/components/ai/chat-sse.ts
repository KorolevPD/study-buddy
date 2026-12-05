/** Разобранное SSE-событие. */
export interface ParsedSSEEvent {
    event: string
    data: unknown
}

/**
 * Разбирает один SSE-фрейм (без завершающего `\n\n`).
 * Возвращает `null`, если данных нет или JSON некорректен.
 */
export function parseSSEFrame(frame: string): ParsedSSEEvent | null {
    let event = 'message'
    const dataLines: string[] = []

    for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) {
            event = line.slice('event:'.length).trim()
        } else if (line.startsWith('data:')) {
            dataLines.push(line.slice('data:'.length).trimStart())
        }
    }

    if (dataLines.length === 0) return null

    try {
        return { event, data: JSON.parse(dataLines.join('\n')) }
    } catch {
        return null
    }
}

/**
 * Читает SSE-поток и вызывает `onEvent` для каждого события.
 * Буфер склеивает чанки, поэтому дельты можно резать на любых границах.
 */
export async function consumeSSE(
    body: ReadableStream<Uint8Array>,
    onEvent: (event: ParsedSSEEvent) => void
): Promise<void> {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    const flushFrames = () => {
        buffer = buffer.replace(/\r\n/g, '\n')
        let boundary = buffer.indexOf('\n\n')
        while (boundary >= 0) {
            const frame = buffer.slice(0, boundary)
            buffer = buffer.slice(boundary + 2)
            const parsed = parseSSEFrame(frame)
            if (parsed) onEvent(parsed)
            boundary = buffer.indexOf('\n\n')
        }
    }

    while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        flushFrames()
    }

    buffer += decoder.decode()
    flushFrames()

    const tail = parseSSEFrame(buffer)
    if (tail) onEvent(tail)
}
