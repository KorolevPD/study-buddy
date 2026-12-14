import type { PrismaClient } from '@prisma/client'

export declare const DEFAULT_ADMIN_EMAIL: string
export declare const DEFAULT_ADMIN_PASSWORD: string
export declare const DEFAULT_ADMIN_NAME: string

export declare function hashPassword(password: string): Promise<string>

export interface SeedAdminOptions {
    prisma?: PrismaClient
    email?: string
    password?: string
    name?: string
}

export declare function seedAdmin(
    options?: SeedAdminOptions
): Promise<'created' | 'promoted' | 'exists'>
