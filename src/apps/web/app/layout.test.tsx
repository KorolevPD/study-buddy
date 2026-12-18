import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/font/google', () => {
    const font = () => ({ variable: '--font' })
    return {
        Geist: font,
        Geist_Mono: font,
        Instrument_Sans: font,
        Manrope: font,
    }
})

import { metadata } from './layout'

const APP_DIR = path.join(process.cwd(), 'app')
const FAVICON_PATH = path.join(APP_DIR, 'favicon.ico')
const MASCOT_PATH = path.join(process.cwd(), 'public', 'study-buddy-mascot.png')

describe('Корневой layout: заголовки вкладок и favicon (Issue #98)', () => {
    it('должен задавать заголовок по умолчанию «Study-Buddy» и шаблон «%s | Study-Buddy»', () => {
        // Дано/Когда: читаются метаданные корневого layout
        const title = metadata.title as { default?: string; template?: string }

        // Тогда: главная страница без своего title получает ровно «Study-Buddy»,
        //         а внутренние страницы — суффикс «| Study-Buddy»
        expect(title.default).toBe('Study-Buddy')
        expect(title.template).toBe('%s | Study-Buddy')
    })

    it('должен использовать маскот Study-Buddy как favicon', () => {
        // Дано/Когда: читаются иконки из метаданных корневого layout
        const icons = metadata.icons as {
            icon: Array<{ url: string; type?: string }>
            apple: Array<{ url: string; type?: string }>
        }

        // Тогда: иконка вкладки — маскот из публичной папки
        expect(icons.icon[0]?.url).toBe('/study-buddy-mascot.png')
        expect(icons.icon[0]?.type).toBe('image/png')
        expect(icons.apple[0]?.url).toBe('/study-buddy-mascot.png')
    })

    it('должен убирать стандартный favicon.ico, чтобы он не подменял маскот', () => {
        // Дано/Когда: проверяется файловая конвенция favicon в app
        // Тогда: файла favicon.ico больше нет, а сам маскот на месте
        expect(existsSync(FAVICON_PATH)).toBe(false)
        expect(existsSync(MASCOT_PATH)).toBe(true)
    })
})
