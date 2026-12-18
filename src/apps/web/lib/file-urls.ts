/** URL аватара пользователя: отдаётся маршрутом `/api/avatars/[userId]` из БД. */
export function avatarUrlFor(userId: string, updatedAt: Date | null): string | null {
    if (!updatedAt) return null
    return `${avatarRoutePrefix(userId)}?v=${updatedAt.getTime()}`
}

/** Префикс маршрута аватара без версии — для проверки и тестов. */
export function avatarRoutePrefix(userId: string): string {
    return `/api/avatars/${encodeURIComponent(userId)}`
}

/** URL PDF документа программы: отдаётся маршрутом `/api/program-documents/[id]` из БД. */
export function programDocumentUrl(documentId: string): string {
    return `/api/program-documents/${encodeURIComponent(documentId)}`
}
