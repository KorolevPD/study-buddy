/**
 * Собирает минимальный корректный PDF с текстовым слоем (шрифт Helvetica,
 * одна страница). Нужен тестам извлечения текста и prompt injection без
 * бинарных фикстур в репозитории. Текст должен быть ASCII: стандартные
 * шрифты PDF не содержат кириллицу.
 */
export function buildTextPdf(lines: readonly string[]): Uint8Array {
    const escapePdfString = (value: string) =>
        value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')

    const content = [
        'BT',
        '/F1 12 Tf',
        '72 720 Td',
        ...lines.map((line, index) => {
            const command = `(${escapePdfString(line)}) Tj`
            return index === 0 ? command : `T* ${command}`
        }),
        'ET',
    ].join('\n')

    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ]

    const header = '%PDF-1.4\n'
    let body = ''
    const offsets: number[] = []

    objects.forEach((object, index) => {
        offsets.push(header.length + body.length)
        body += `${index + 1} 0 obj\n${object}\nendobj\n`
    })

    const xrefOffset = header.length + body.length
    const xrefLines = [
        `xref`,
        `0 ${objects.length + 1}`,
        '0000000000 65535 f ',
        ...offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n `),
    ]
    const trailer = [
        'trailer',
        `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
        'startxref',
        String(xrefOffset),
        '%%EOF',
        '',
    ]

    return new TextEncoder().encode(
        header + body + xrefLines.join('\n') + '\n' + trailer.join('\n')
    )
}
