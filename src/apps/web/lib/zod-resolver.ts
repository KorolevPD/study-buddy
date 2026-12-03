import type { FieldErrors, Resolver } from 'react-hook-form'

interface ZodIssue {
    path: (string | number)[]
    message: string
}

type SafeParseResult<T> =
    | { success: true; data: T }
    | { success: false; error: { issues: ZodIssue[] } }

/**
 * Минимальный адаптер Zod → React Hook Form без внешней зависимости
 * `@hookform/resolvers`: схемы живут в `@workspace/lib`, а версия Zod там своя.
 */
export function createZodResolver<TValues extends Record<string, unknown>>(schema: {
    safeParse: (input: unknown) => SafeParseResult<unknown>
}): Resolver<TValues> {
    const resolver = async (values: TValues) => {
        const result = schema.safeParse(values)
        if (result.success) {
            return { values: result.data as TValues, errors: {} as FieldErrors<TValues> }
        }

        const errors: Record<string, { type: 'validation'; message: string }> = {}
        for (const issue of result.error.issues) {
            const field = issue.path[0]
            if (typeof field !== 'string' || errors[field]) continue
            errors[field] = { type: 'validation', message: issue.message }
        }

        return {
            values: {} as TValues,
            errors: errors as unknown as FieldErrors<TValues>,
        }
    }

    return resolver as unknown as Resolver<TValues>
}
