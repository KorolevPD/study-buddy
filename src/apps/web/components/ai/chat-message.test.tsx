/* eslint-disable @next/next/no-img-element */
import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

vi.mock('next/image', () => ({
    default: ({ src, alt, className }: { src: string; alt: string; className?: string }) => (
        <img src={src} alt={alt} className={className} />
    ),
}))

import { ChatMessage } from './chat-message'

const ASSISTANT_ENTRY = {
    id: 'm1',
    role: 'assistant' as const,
    content: 'Начните с постановки цели.',
}

describe('Сообщение чата: аватар ИИ-помощника', () => {
    it('должен вписывать маскот внутрь круглой рамки, чтобы он не выходил за её пределы', () => {
        // Дано/Когда: в истории есть ответ ИИ-помощника
        const { container } = render(
            <ChatMessage entry={ASSISTANT_ENTRY} isStreaming={false} />
        )

        // Тогда: аватар — круглая рамка с внутренним отступом, который обрезает край
        const avatar = container.querySelector('[data-slot="message-avatar"]') as HTMLElement
        expect(avatar).toHaveClass('rounded-full')
        expect(avatar).toHaveClass('overflow-hidden')
        expect(avatar).toHaveClass('p-1')

        // Тогда: маскот масштабируется с сохранением пропорций и целиком помещается в рамку
        const mascot = avatar.querySelector('img') as HTMLElement
        expect(mascot).toHaveAttribute('src', '/study-buddy-mascot.png')
        expect(mascot).toHaveClass('size-full')
        expect(mascot).toHaveClass('object-contain')
    })
})
