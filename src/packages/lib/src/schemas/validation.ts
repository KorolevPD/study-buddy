import { z } from 'zod'

/** Тип результата Server Action: успех с редиректом/сообщением либо ошибки формы. */
export type FieldErrors = Record<string, string>

export type ActionResult =
    | {
          ok: true
          redirectTo?: string
          message?: string
          /** Ссылка сброса пароля для ручной проверки в dev (в production не отдаётся). */
          devResetUrl?: string
      }
    | {
          ok: false
          formError?: string
          fieldErrors?: FieldErrors
      }

/** Собирает первые ошибки Zod по полям формы: `{ email: 'Некорректный email' }`. */
export function fieldErrorsFromZod(error: z.ZodError): FieldErrors {
    const errors: FieldErrors = {}
    for (const issue of error.issues) {
        const field = issue.path[0]
        if (typeof field === 'string' && !errors[field]) {
            errors[field] = issue.message
        }
    }
    return errors
}
