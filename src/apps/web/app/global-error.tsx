'use client'

// Глобальная граница ошибок — срабатывает, когда падает корневой layout.
// Обязательно Client Component и должен содержать собственные <html>/<body>.
// Глобальные стили сюда не подключаются, поэтому используем инлайн-стили,
// чтобы пользователь никогда не увидел пустой белый экран.
export default function GlobalError({
    error,
    retry,
}: {
    error: unknown
    retry: () => void
}) {
    return (
        <html lang="ru">
            <body
                style={{
                    margin: 0,
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: 'system-ui, sans-serif',
                    color: '#111827',
                    background: '#ffffff',
                    padding: '24px',
                }}
            >
                <main style={{ maxWidth: '28rem', textAlign: 'center' }}>
                    {/*
                     * global-error заменяет корневой layout и обязан быть клиентским
                     * компонентом, поэтому `metadata` здесь недоступна — заголовок
                     * вкладки задаём React-компонентом `<title>`.
                     */}
                    <title>Критическая ошибка | Study-Buddy</title>
                    <h1 style={{ fontSize: '1.5rem', fontWeight: 600, margin: '0 0 12px' }}>
                        Что-то пошло не так
                    </h1>
                    <p style={{ margin: '0 0 20px', color: '#4b5563' }}>
                        Произошла непредвиденная ошибка при загрузке приложения.
                        Попробуйте ещё раз.
                    </p>
                    <button
                        type="button"
                        onClick={() => retry()}
                        style={{
                            padding: '10px 18px',
                            borderRadius: '8px',
                            border: 'none',
                            background: '#111827',
                            color: '#ffffff',
                            fontSize: '0.95rem',
                            cursor: 'pointer',
                        }}
                    >
                        Попробовать снова
                    </button>
                </main>
            </body>
        </html>
    )
}
