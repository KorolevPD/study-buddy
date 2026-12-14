/**
 * Выполняет асинхронную функцию для всех элементов с ограничением параллелизма.
 * Порядок результатов совпадает с порядком входных элементов.
 * Используется при скачивании документов программы (Issue #54).
 */
export async function mapWithConcurrency<T, R>(
    items: readonly T[],
    limit: number,
    fn: (item: T) => Promise<R>
): Promise<R[]> {
    const results: R[] = new Array(items.length)
    let nextIndex = 0

    async function worker(): Promise<void> {
        while (nextIndex < items.length) {
            const current = nextIndex
            nextIndex += 1
            results[current] = await fn(items[current] as T)
        }
    }

    const workers = Array.from(
        { length: Math.min(Math.max(limit, 1), items.length) },
        () => worker()
    )
    await Promise.all(workers)
    return results
}
