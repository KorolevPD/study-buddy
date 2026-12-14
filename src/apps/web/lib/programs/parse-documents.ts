import * as cheerio from 'cheerio'

export interface ParsedDocument {
    /** Относительный путь со страницы УрФУ, например `/media/documents/00109910.pdf`. */
    sourcePath: string
    /** Заголовок файла (не уникален). */
    title: string
    /** Идентификатор файла с сайта (имя без расширения) — для имени объекта в Storage. */
    fileId: string
}

const PDF_RE = /\.pdf$/i

/**
 * Разбирает HTML страницы документов программы.
 * Учитывает только `.pdf`, отбрасывает подписи `.sig` (ЭЦП) и повторяющиеся ссылки:
 * каждая уникальная ссылка даёт ровно один документ.
 */
export function parseProgramDocuments(html: string): ParsedDocument[] {
    const $ = cheerio.load(html)
    const documents: ParsedDocument[] = []
    const seen = new Set<string>()

    $('.file-item').each((_, item) => {
        const link = $(item).find('a.file-name').first()
        const href = (link.attr('href') ?? '').trim()
        const title = link.text().trim()

        // `.sig`-файлы имеют href вида `....pdf.sig` и не проходят проверку на `.pdf`.
        if (!href || !PDF_RE.test(href) || !title) return
        if (seen.has(href)) return

        const fileName = href.split('/').pop() ?? ''
        const fileId = fileName.replace(PDF_RE, '')
        if (!fileId) return

        seen.add(href)
        documents.push({ sourcePath: href, title, fileId })
    })

    return documents
}
