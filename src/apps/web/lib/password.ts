import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback) as (
    password: string,
    salt: Buffer,
    keylen: number,
    options: { N: number; r: number; p: number; maxmem: number }
) => Promise<Buffer>

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const KEY_LENGTH = 64
const MAX_MEM = 64 * 1024 * 1024
const SALT_LENGTH = 16
const ALGORITHM = 'scrypt'

/**
 * Хеширует пароль алгоритмом scrypt (встроенный `node:crypto`, без внешних зависимостей).
 * Формат хранения: `scrypt$N$r$p$saltBase64$hashBase64`.
 */
export async function hashPassword(password: string): Promise<string> {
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
 * Проверяет пароль по сохранённому хешу. Сравнение — через `timingSafeEqual`.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split('$')
    if (parts.length !== 6) return false

    const [algorithm, nRaw, rRaw, pRaw, saltRaw, hashRaw] = parts as [
        string,
        string,
        string,
        string,
        string,
        string
    ]
    if (algorithm !== ALGORITHM) return false

    const n = Number(nRaw)
    const r = Number(rRaw)
    const p = Number(pRaw)
    if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p)) return false
    if (n <= 0 || r <= 0 || p <= 0) return false

    const salt = Buffer.from(saltRaw, 'base64')
    const expected = Buffer.from(hashRaw, 'base64')
    if (salt.length === 0 || expected.length === 0) return false

    try {
        const derived = await scrypt(password.normalize('NFKC'), salt, expected.length, {
            N: n,
            r,
            p,
            maxmem: MAX_MEM,
        })
        return derived.length === expected.length && timingSafeEqual(derived, expected)
    } catch {
        return false
    }
}

/** Хеш токена сброса пароля: в БД не попадает исходный токен из письма/ссылки. */
export function hashResetToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex')
}

/** Генерирует криптостойкий токен для ссылки сброса пароля. */
export function generateResetToken(): string {
    return randomBytes(32).toString('base64url')
}
