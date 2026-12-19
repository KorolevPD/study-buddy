'use client'

// Граница ошибок для всех маршрутов приложения. Обязательно Client Component.
import { useEffect } from 'react'
import { Button } from '@workspace/ui/components/button'

export default function Error({
    error,
    retry,
}: {
    error: unknown
    retry: () => void
}) {
    useEffect(() => {
        // Пока нет сервиса мониторинга — логируем в консоль сервера/браузера.
        console.error(error)
    }, [error])

    return (
        <main
            role="alert"
            className="flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center"
        >
            {/*
             * error.tsx — клиентская граница ошибок, экспорт `metadata` в ней не
             * поддерживается, поэтому заголовок вкладки задаём React-компонентом
             * `<title>` (рекомендация Next.js для client error boundaries).
             */}
            <title>Ошибка | Study-Buddy</title>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">
                Что-то пошло не так
            </h1>
            <p className="max-w-md text-muted-foreground">
                Произошла непредвиденная ошибка. Попробуйте ещё раз или вернитесь на
                главную страницу.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
                <Button onClick={() => retry()}>Попробовать снова</Button>
                <Button variant="outline" onClick={() => (window.location.href = '/')}>
                    На главную
                </Button>
            </div>
        </main>
    )
}
