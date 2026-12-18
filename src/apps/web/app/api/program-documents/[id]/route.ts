import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

interface RouteContext {
    params: Promise<{ id: string }>
}

function notFound(): Response {
    return new Response('Документ не найден', { status: 404 })
}

/**
 * Отдаёт PDF документа программы из БД (Issue #56).
 * Документы программ публичны по прямой ссылке, как и прежний публичный bucket.
 */
export async function GET(_request: Request, { params }: RouteContext): Promise<Response> {
    const { id } = await params
    if (!id) {
        return notFound()
    }

    const document = await prisma.programDocument.findUnique({
        where: { id },
        select: { data: true },
    })

    // Записи, созданные до Issue #56, не содержат файла — ссылка не должна выглядеть рабочей.
    if (!document?.data) {
        return notFound()
    }

    return new Response(new Blob([new Uint8Array(document.data)], { type: 'application/pdf' }), {
        status: 200,
        headers: {
            'Content-Type': 'application/pdf',
            'Content-Length': String(document.data.byteLength),
            'Content-Disposition': 'inline',
            'Cache-Control': 'public, max-age=0, must-revalidate',
            'X-Content-Type-Options': 'nosniff',
        },
    })
}
