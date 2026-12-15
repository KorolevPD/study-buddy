'use client'

import { useEffect, useState } from 'react'

/**
 * Подписывается на CSS media query.
 *
 * `fallback` используется на сервере и в окружениях без `matchMedia`
 * (например, в jsdom), чтобы первый рендер не зависел от браузера.
 */
export function useMediaQuery(query: string, fallback = true): boolean {
    const [matches, setMatches] = useState(fallback)

    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return
        }

        const mql = window.matchMedia(query)
        const update = () => setMatches(mql.matches)

        update()
        mql.addEventListener?.('change', update)
        return () => mql.removeEventListener?.('change', update)
    }, [query])

    return matches
}

/** Десктопная раскладка календаря: ширина окна от 768px (`md`). */
export function useIsDesktop(): boolean {
    return useMediaQuery('(min-width: 768px)', true)
}

/**
 * Десктопная навигация с боковой панелью: ширина окна от 1024px (`lg`).
 *
 * Меньшая ширина считается мобильным режимом: панель скрыта и открывается
 * кнопкой-гамбургером как выезжающая шторка.
 */
export function useIsLargeScreen(): boolean {
    return useMediaQuery('(min-width: 1024px)', true)
}
