/**
 * Фиксированные реквизиты демонстрационного аккаунта (Issue #78).
 *
 * Модуль используется только на сервере (Server Action демо-входа и тесты).
 * Пароль демо-аккаунта нельзя импортировать в клиентские компоненты:
 * в UI он не выводится, в логи не пишется и в ответе Server Action не возвращается.
 */
export const DEMO_USER_EMAIL = 'demo@demo.local'
export const DEMO_USER_NAME = 'Демо-пользователь'
export const DEMO_USER_PASSWORD = 'demo-password-2026'

/**
 * Признак существующего демо-аккаунта без отдельного флага в БД:
 * совпадают фиксированный email (поиск по нему) и фиксированное имя.
 * Запись с email демо, но другим именем считается занятой обычным аккаунтом.
 */
export function isDemoAccount(user: { name: string }): boolean {
    return user.name === DEMO_USER_NAME
}
