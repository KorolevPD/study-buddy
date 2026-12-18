import type { FieldErrors } from 'react-hook-form'

/** Преобразует ошибки Server Action в формат, понятный React Hook Form. */
export function applyServerErrors<T extends Record<string, unknown>>(
    setError: (name: keyof T & string, error: { type: string; message: string }) => void,
    fieldErrors?: Record<string, string>
): void {
    if (!fieldErrors) return
    for (const [field, message] of Object.entries(fieldErrors)) {
        setError(field as keyof T & string, { type: 'server', message })
    }
}

/** Достаёт текст ошибки из `formState.errors` React Hook Form. */
export function getFieldErrorMessage(
    errors: FieldErrors,
    field: string
): string | undefined {
    const error = errors[field]
    return typeof error?.message === 'string' ? error.message : undefined
}
