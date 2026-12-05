import { beforeEach, describe, expect, it } from 'vitest'
import { render, waitFor } from '@testing-library/react'

import { MarkdownContent } from './markdown'

interface XssVector {
    name: string
    payload: string
}

/**
 * Набор XSS-векторов, которые может прислать модель или пользователь.
 * Рендер должен нейтрализовать их на уровне markdown-конвейера:
 * script/iframe/обработчики событий удаляются, а опасные схемы ссылок
 * и изображений не попадают в DOM.
 */
const XSS_VECTORS: XssVector[] = [
    { name: 'script-тег', payload: '<script>window.__xss = true</script>' },
    {
        name: 'обработчик onerror у изображения',
        payload: '<img src="x" onerror="window.__xss = true" />',
    },
    {
        name: 'обработчик onload у svg',
        payload: '<svg onload="window.__xss = true"></svg>',
    },
    {
        name: 'iframe с javascript-схемой',
        payload: '<iframe src="javascript:alert(1)"></iframe>',
    },
    { name: 'javascript-ссылка', payload: '[клик](javascript:alert(1))' },
    {
        name: 'data:text/html ссылка',
        payload: '[данные](data:text/html;base64,PHNjcmlwdD53aW5kb3cuX194c3M9dHJ1ZTwvc2NyaXB0Pg==)',
    },
    {
        name: 'data:image изображение',
        payload: '![картинка](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9d2luZG93Ll9feHNzPXRydWU+PC9zdmc+)',
    },
    {
        name: 'vbscript-ссылка',
        payload: '[старая ссылка](vbscript:msgbox(1))',
    },
    {
        name: 'HTML внутри ссылки',
        payload: '<a href="javascript:alert(1)">опасная</a>',
    },
]

const globalWindow = window as unknown as { __xss?: boolean }

beforeEach(() => {
    delete globalWindow.__xss
})

describe.each(XSS_VECTORS)('XSS: $name', ({ payload }) => {
    it('должен нейтрализовать опасный HTML и небезопасные схемы', async () => {
        // Дано: markdown с XSS-вектором
        const { container } = render(<MarkdownContent content={payload} />)

        // Когда: контент отрендерен
        await waitFor(() => {
            // Тогда: опасные теги и обработчики не остаются в DOM
            expect(container.querySelector('script')).toBeNull()
            expect(container.querySelector('iframe')).toBeNull()
            expect(container.querySelector('svg[onload]')).toBeNull()
            expect(container.querySelector('[onerror]')).toBeNull()
        })

        // Тогда: ссылки и изображения не используют опасные схемы
        for (const link of Array.from(container.querySelectorAll('a'))) {
            expect(link.getAttribute('href') ?? '').not.toMatch(
                /^(javascript|data|vbscript):/i
            )
        }
        for (const image of Array.from(container.querySelectorAll('img'))) {
            expect(image.getAttribute('src') ?? '').not.toMatch(
                /^(javascript|data|vbscript):/i
            )
        }

        // Тогда: скрипт не выполнился
        expect(globalWindow.__xss).toBeUndefined()
    })
})

describe('XSS: вложенные и обфусцированные векторы', () => {
    it('должен убирать обработчики событий у любых вложенных элементов', async () => {
        // Дано: несколько вложенных друг в друга XSS-векторов
        const { container } = render(
            <MarkdownContent
                content={[
                    '<div onclick="window.__xss = true">',
                    '<span onmouseover="window.__xss = true">наведи</span>',
                    '<details ontoggle="window.__xss = true">детали</details>',
                    '</div>',
                ].join('')}
            />
        )

        // Когда: контент отрендерен
        await waitFor(() => {
            // Тогда: ни один on*-атрибут не остаётся в DOM
            const elements = Array.from(container.querySelectorAll('*'))
            const eventAttributes = elements.flatMap((element) =>
                Array.from(element.attributes)
                    .map((attribute) => attribute.name.toLowerCase())
                    .filter((name) => name.startsWith('on'))
            )
            expect(eventAttributes).toEqual([])
        })

        expect(globalWindow.__xss).toBeUndefined()
    })

    it('должен экранировать HTML в кодовых блоках и не исполнять его', async () => {
        // Дано: XSS-вектор внутри блока кода
        const { container } = render(
            <MarkdownContent content={'```html\n<script>window.__xss = true</script>\n```'} />
        )

        // Когда: контент отрендерен
        await waitFor(() => {
            // Тогда: тег остаётся текстом внутри кода, а не исполняется
            expect(container.querySelector('script')).toBeNull()
            expect(container.textContent ?? '').toContain('<script>')
        })

        expect(globalWindow.__xss).toBeUndefined()
    })
})
