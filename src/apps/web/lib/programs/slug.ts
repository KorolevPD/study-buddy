const TRANSLIT: Record<string, string> = {
    а: 'a',
    б: 'b',
    в: 'v',
    г: 'g',
    д: 'd',
    е: 'e',
    ё: 'e',
    ж: 'zh',
    з: 'z',
    и: 'i',
    й: 'y',
    к: 'k',
    л: 'l',
    м: 'm',
    н: 'n',
    о: 'o',
    п: 'p',
    р: 'r',
    с: 's',
    т: 't',
    у: 'u',
    ф: 'f',
    х: 'h',
    ц: 'ts',
    ч: 'ch',
    ш: 'sh',
    щ: 'sch',
    ъ: '',
    ы: 'y',
    ь: '',
    э: 'e',
    ю: 'yu',
    я: 'ya',
}

/**
 * Готовит имя каталога в Storage из названия программы: транслит в нижнем регистре,
 * всё неалфавитное заменяется на дефис. Ограничение длины — чтобы не упереться в лимит пути.
 */
export function slugifyProgramName(name: string): string {
    let result = ''
    for (const char of name.toLowerCase().trim()) {
        if (char in TRANSLIT) {
            result += TRANSLIT[char]
        } else if (/[a-z0-9]/.test(char)) {
            result += char
        } else {
            result += '-'
        }
    }

    const slug = result.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80)
    return slug || 'program'
}
