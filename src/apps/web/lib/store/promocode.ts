import { randomInt } from 'node:crypto'
import { PROMOCODE_ALPHABET, PROMOCODE_LENGTH } from '@workspace/lib'

/**
 * Генерирует промокод из 8 символов `A-Z0-9` (Issue #79).
 *
 * Равномерное распределение обеспечивает `randomInt` (криптостойкий источник):
 * `Math.random()` не подходит для награды. Уникальность проверяет БД
 * (`Redemption.promocode` — unique), а Server Action повторяет попытку при коллизии.
 */
export function generatePromocode(): string {
    let code = ''
    for (let index = 0; index < PROMOCODE_LENGTH; index += 1) {
        code += PROMOCODE_ALPHABET[randomInt(PROMOCODE_ALPHABET.length)]
    }
    return code
}
