/**
 * Возвращает первую букву имени для плейсхолдера аватара.
 * Корректно обрабатывает суррогатные пары (эмодзи) и пустую строку.
 */
export function getAvatarInitial(name: string): string {
    const trimmed = name.trim()
    const first = Array.from(trimmed)[0]
    return first ? first.toUpperCase() : '?'
}
