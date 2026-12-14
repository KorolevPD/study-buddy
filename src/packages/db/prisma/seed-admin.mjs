import { randomBytes, scrypt as scryptCallback } from 'node:crypto'
import { promisify } from 'node:util'
import { pathToFileURL } from 'node:url'
import { PrismaClient } from '@prisma/client'

const scrypt = promisify(scryptCallback)

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const KEY_LENGTH = 64
const MAX_MEM = 64 * 1024 * 1024
const SALT_LENGTH = 16
const ALGORITHM = 'scrypt'

export const DEFAULT_ADMIN_EMAIL = 'admin@admin.local'
export const DEFAULT_ADMIN_PASSWORD = 'admin'
export const DEFAULT_ADMIN_NAME = 'Администратор'

/**
 * Хеширует пароль тем же форматом, что и `apps/web/lib/password.ts`:
 * `scrypt$N$r$p$saltBase64$hashBase64`. Скрипт запускается отдельным процессом,
 * поэтому не может импортировать TypeScript-модуль приложения.
 */
export async function hashPassword(password) {
    const salt = randomBytes(SALT_LENGTH)
    const derived = await scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: MAX_MEM,
    })

    return [
        ALGORITHM,
        SCRYPT_N,
        SCRYPT_R,
        SCRYPT_P,
        salt.toString('base64'),
        derived.toString('base64'),
    ].join('$')
}

/**
 * Идемпотентно создаёт стартового администратора.
 *
 * - Если в системе уже есть ADMIN — ничего не делает (повторный запуск безопасен).
 * - Если ADMIN нет, но email занят — повышает существующего пользователя до ADMIN,
 *   не меняя его пароль.
 * - Иначе создаёт пользователя с ролью ADMIN и флагом обязательной смены пароля.
 *
 * @param {object} [options]
 * @param {PrismaClient} [options.prisma] — клиент для тестов; по умолчанию создаётся свой.
 * @param {string} [options.email]
 * @param {string} [options.password]
 * @param {string} [options.name]
 * @returns {Promise<'created' | 'promoted' | 'exists'>}
 */
export async function seedAdmin(options = {}) {
    const {
        prisma: providedPrisma,
        email = process.env.ADMIN_EMAIL ?? DEFAULT_ADMIN_EMAIL,
        password = process.env.ADMIN_PASSWORD ?? DEFAULT_ADMIN_PASSWORD,
        name = DEFAULT_ADMIN_NAME,
    } = options

    const prisma = providedPrisma ?? new PrismaClient()

    try {
        const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } })
        if (adminCount > 0) {
            return 'exists'
        }

        const normalizedEmail = email.trim().toLowerCase()
        const existing = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true },
        })

        if (existing) {
            await prisma.user.update({
                where: { id: existing.id },
                data: { role: 'ADMIN' },
            })
            return 'promoted'
        }

        await prisma.user.create({
            data: {
                name,
                email: normalizedEmail,
                passwordHash: await hashPassword(password),
                role: 'ADMIN',
                mustChangePassword: true,
            },
        })
        return 'created'
    } finally {
        if (!providedPrisma) {
            await prisma.$disconnect()
        }
    }
}

const isMain =
    process.argv[1] !== undefined &&
    import.meta.url === pathToFileURL(process.argv[1]).href

if (isMain) {
    try {
        const result = await seedAdmin()
        const messages = {
            created: 'Стартовый администратор создан. Смените пароль при первом входе.',
            promoted: 'Существующий пользователь назначен администратором.',
            exists: 'Администратор уже существует — изменения не требуются.',
        }
        console.log(messages[result])
    } catch (error) {
        console.error('Не удалось создать стартового администратора:', error)
        process.exitCode = 1
    }
}
