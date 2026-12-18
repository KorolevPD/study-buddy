import { z } from 'zod'

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 72
export const NAME_MIN_LENGTH = 2
export const NAME_MAX_LENGTH = 100

export const emailSchema = z
    .string({ message: 'Укажите email' })
    .trim()
    .min(1, 'Укажите email')
    .max(200, 'Email слишком длинный')
    .email('Некорректный email')

export const passwordSchema = z
    .string({ message: 'Укажите пароль' })
    .min(PASSWORD_MIN_LENGTH, `Пароль должен быть не короче ${PASSWORD_MIN_LENGTH} символов`)
    .max(PASSWORD_MAX_LENGTH, `Пароль должен быть не длиннее ${PASSWORD_MAX_LENGTH} символов`)

export const nameSchema = z
    .string({ message: 'Укажите имя' })
    .trim()
    .min(NAME_MIN_LENGTH, `Имя должно быть не короче ${NAME_MIN_LENGTH} символов`)
    .max(NAME_MAX_LENGTH, `Имя должно быть не длиннее ${NAME_MAX_LENGTH} символов`)

export const roleSchema = z.enum(['ADMIN', 'TEACHER', 'HEADMAN', 'STUDENT'])

/** Смена роли пользователя администратором. */
export const updateUserRoleSchema = z.object({
    userId: z.string().trim().min(1, 'Не указан пользователь'),
    role: roleSchema,
})

export const registerSchema = z.object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
})

export const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, 'Укажите пароль'),
})

export const forgotPasswordSchema = z.object({
    email: emailSchema,
})

export const resetPasswordSchema = z.object({
    token: z.string().min(1, 'Отсутствует токен сброса пароля'),
    password: passwordSchema,
})

export const updateNameSchema = z.object({
    name: nameSchema,
})

export const changePasswordSchema = z
    .object({
        currentPassword: z.string().min(1, 'Укажите текущий пароль'),
        newPassword: passwordSchema,
    })
    .refine((data) => data.currentPassword !== data.newPassword, {
        message: 'Новый пароль должен отличаться от текущего',
        path: ['newPassword'],
    })

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
export type UpdateNameInput = z.infer<typeof updateNameSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>

/**
 * Приводит email к каноническому виду: обрезает пробелы и нижний регистр.
 * Используется и в схемах форм, и в Server Actions перед запросом в БД.
 */
export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase()
}
