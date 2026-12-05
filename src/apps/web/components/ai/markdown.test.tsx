import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'

import { MarkdownContent } from './markdown'

describe('Безопасный markdown ИИ-помощника', () => {
    it('должен рендерить GFM: заголовки, списки, таблицы, цитаты, зачёркивание и чек-листы', async () => {
        render(
            <MarkdownContent
                content={[
                    '# Заголовок',
                    '',
                    '- пункт',
                    '- [x] готово',
                    '',
                    '| A | B |',
                    '| - | - |',
                    '| 1 | 2 |',
                    '',
                    '> цитата',
                    '',
                    '~~удалено~~',
                ].join('\n')}
            />
        )

        expect(await screen.findByRole('heading', { name: 'Заголовок' })).toBeInTheDocument()
        expect(screen.getByRole('table')).toBeInTheDocument()
        expect(screen.getByText('готово')).toBeInTheDocument()
        expect(screen.getByText('цитата')).toBeInTheDocument()
    })

    it('должен убирать опасный HTML и небезопасные ссылки', async () => {
        const { container } = render(
            <MarkdownContent
                content={[
                    '<script>window.__xss = true</script>',
                    '<img src="x" onerror="window.__xss = true" />',
                    '[опасная](javascript:alert(1))',
                    '![данные](data:image/png;base64,AAAA)',
                ].join('\n')}
            />
        )

        await waitFor(() => {
            expect(container.querySelector('script')).toBeNull()
            expect(container.querySelector('[onerror]')).toBeNull()
        })

        const links = Array.from(container.querySelectorAll('a'))
        for (const link of links) {
            expect(link.getAttribute('href') ?? '').not.toMatch(/^javascript:/i)
        }

        const images = Array.from(container.querySelectorAll('img'))
        for (const image of images) {
            expect(image.getAttribute('src') ?? '').not.toMatch(/^data:/i)
        }
    })

    it('должен открывать разрешённые ссылки с rel="noopener noreferrer"', async () => {
        render(<MarkdownContent content={'[Документация](https://example.com/docs)'} />)

        const link = await screen.findByRole('link', { name: 'Документация' })
        expect(link).toHaveAttribute('rel', 'noopener noreferrer')
        expect(link).toHaveAttribute('target', '_blank')
    })

    it('должен рендерить формулы KaTeX без видимых символов $', async () => {
        const { container } = render(
            <MarkdownContent content={'Формула $E = mc^2$ и блок\n\n$$a^2 + b^2 = c^2$$'} />
        )

        await waitFor(() => {
            expect(container.querySelector('.katex')).not.toBeNull()
        })
        expect(container.textContent ?? '').not.toContain('$')
    })

    it('должен подсвечивать код, давать копирование и прокрутку длинных строк', async () => {
        const { container } = render(
            <MarkdownContent
                content={'```ts\nconst veryLongVariableName = "значение";\n```'}
            />
        )

        await waitFor(() => {
            expect(container.querySelector('[data-streamdown="code-block"]')).not.toBeNull()
        })

        expect(await screen.findByRole('button', { name: /копировать код/i })).toBeInTheDocument()
        const scrollable = container.querySelector('[data-streamdown="code-block-body"]')
        expect(scrollable).not.toBeNull()
        expect(scrollable?.className ?? '').toMatch(/overflow-x-auto/)
    })
})
