import { slugifyProgramName } from '@/lib/programs/slug'

/** Канонический адрес каталога образовательных программ УрФУ (Issue #54). */
export const URFU_PROGRAMS_BASE_URL = 'https://programms.edu.urfu.ru'

/** Год набора, который загружает администратор. */
export const URFU_CATALOG_YEAR = 2026

/** Каталог института ИРИТ-РтФ: бакалавриат, очная форма. */
export const URFU_CATALOG_PATH = `/ru/?year=${URFU_CATALOG_YEAR}&lvl=bac&frm=ft&inst=i7`

export const URFU_CATALOG_URL = `${URFU_PROGRAMS_BASE_URL}${URFU_CATALOG_PATH}`

/** Адрес страницы документов программы за конкретный год. */
export function programDocumentsUrl(urfuId: string, year: number): string {
    return `${URFU_PROGRAMS_BASE_URL}/ru/${urfuId}/documents/${year}/`
}

/** Превращает относительный путь со страницы УрФУ в абсолютный URL. */
export function resolveUrfuUrl(path: string): string {
    return new URL(path, URFU_PROGRAMS_BASE_URL).toString()
}

/** Каталог программы в бакете: `<id УрФУ>_<slug названия>`. */
export function programStorageFolder(urfuId: string, programName: string): string {
    return `${urfuId}_${slugifyProgramName(programName)}`
}
