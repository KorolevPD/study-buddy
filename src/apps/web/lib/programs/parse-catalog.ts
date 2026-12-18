import * as cheerio from 'cheerio'

/** Ошибка распознавания разметки каталога УрФУ. */
export class CatalogParseError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'CatalogParseError'
    }
}

export interface ParsedProgram {
    /** id программы на сайте УрФУ — единственный уникальный ключ. */
    urfuId: string
    programName: string
    /** Код направления подготовки, например `09.03.01`. Не уникален. */
    directionCode: string
    directionName: string
    year: number
}

const DIRECTION_RE = /^(\d{2}\.\d{2}\.\d{2})\s+(.+)$/
const PROGRAM_HREF_RE = /\/ru\/(\d+)\/?/

/**
 * Разбирает HTML каталога `table.edu-programs-list` в список программ.
 * Бросает `CatalogParseError`, если таблица не найдена или в ней нет валидных строк:
 * в этом случае вызывающий код не должен менять ранее сохранённые программы.
 */
export function parseProgramsCatalog(html: string, year: number): ParsedProgram[] {
    const $ = cheerio.load(html)
    const table = $('table.edu-programs-list')

    if (table.length === 0) {
        throw new CatalogParseError(
            'Разметка каталога не распознана: не найдена таблица table.edu-programs-list'
        )
    }

    const programs: ParsedProgram[] = []
    const seen = new Set<string>()

    table.find('tbody tr').each((_, row) => {
        const cells = $(row).find('td')
        if (cells.length < 3) return

        const link = cells.eq(1).find('a').first()
        const href = link.attr('href') ?? ''
        const match = href.match(PROGRAM_HREF_RE)
        const programName = link.text().trim()

        if (!match || !programName) return

        const urfuId = match[1]
        if (!urfuId || seen.has(urfuId)) return
        seen.add(urfuId)

        const directionCell = cells.eq(2).text().replace(/\s+/g, ' ').trim()
        const directionMatch = directionCell.match(DIRECTION_RE)

        programs.push({
            urfuId,
            programName,
            directionCode: directionMatch?.[1] ?? '',
            directionName: directionMatch?.[2]?.trim() ?? directionCell,
            year,
        })
    })

    if (programs.length === 0) {
        throw new CatalogParseError(
            'Разметка каталога не распознана: в таблице нет строк с программами'
        )
    }

    return programs
}
