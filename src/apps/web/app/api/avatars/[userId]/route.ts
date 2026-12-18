import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

interface RouteContext {
    params: Promise<{ userId: string }>
}

function notFound(): Response {
    return new Response('Аватар не найден', { status: 404 })
}

/**
 * Отдаёт аватар пользователя из БД (Issue #56).
 * URL версионируется параметром `?v=<время обновления>`, поэтому ответ можно кэшировать надолго.
 */
export async function GET(_request: Request, { params }: RouteContext): Promise<Response> {
    const { userId } = await params
    if (!userId) {
        return notFound()
    }

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { avatarData: true, avatarMimeType: true },
    })

    if (!user?.avatarData || !user.avatarMimeType) {
        return notFound()
    }

    return new Response(new Blob([new Uint8Array(user.avatarData)], { type: user.avatarMimeType }), {
        status: 200,
        headers: {
            'Content-Type': user.avatarMimeType,
            'Content-Length': String(user.avatarData.byteLength),
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
        },
    })
}
