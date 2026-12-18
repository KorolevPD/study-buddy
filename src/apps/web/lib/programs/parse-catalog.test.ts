import { describe, expect, it } from 'vitest'
import { CatalogParseError, parseProgramsCatalog } from './parse-catalog'

const CATALOG_HTML = `
<table class="edu-programs-list">
  <thead>
    <tr><th>№</th><th>Образовательная программа</th><th>Направление подготовки</th></tr>
  </thead>
  <tbody>
    <tr>
      <td></td>
      <td><a href="/ru/10591/" target="_blank">Алгоритмы искусственного интеллекта</a></td>
      <td>09.03.01 Информатика и вычислительная техника</td>
    </tr>
    <tr>
      <td></td>
      <td><a href="/ru/9795/" target="_blank">Информатика и вычислительная техника</a></td>
      <td>09.03.01 Информатика и вычислительная техника</td>
    </tr>
  </tbody>
</table>
`

describe('Парсинг каталога программ УрФУ', () => {
    it('должен извлекать id, название и код направления', () => {
        // Дано: HTML каталога с двумя программами
        // Когда: разбираем каталог
        const programs = parseProgramsCatalog(CATALOG_HTML, 2026)

        // Тогда: обе программы разобраны с нужными полями
        expect(programs).toHaveLength(2)
        expect(programs[0]).toMatchObject({
            urfuId: '10591',
            programName: 'Алгоритмы искусственного интеллекта',
            directionCode: '09.03.01',
            directionName: 'Информатика и вычислительная техника',
            year: 2026,
        })
        expect(programs[1]?.urfuId).toBe('9795')
    })

    it('должен допускать одинаковый код направления у разных программ', () => {
        // Дано: две программы с не уникальным кодом 09.03.01
        const programs = parseProgramsCatalog(CATALOG_HTML, 2026)

        // Когда/Тогда: обе сохранены, ключом служит urfuId, а не код
        expect(programs.map((program) => program.directionCode)).toEqual([
            '09.03.01',
            '09.03.01',
        ])
        expect(new Set(programs.map((program) => program.urfuId)).size).toBe(2)
    })

    it('должен схлопывать строки с повторяющимся id УрФУ', () => {
        // Дано: таблица с дублирующейся строкой той же программы
        const html = CATALOG_HTML.replace(
            '</tbody>',
            `<tr><td></td><td><a href="/ru/10591/">Дубль</a></td><td>09.03.01 …</td></tr></tbody>`
        )

        // Когда: разбираем каталог
        const programs = parseProgramsCatalog(html, 2026)

        // Тогда: дубликат по urfuId не появляется
        expect(programs).toHaveLength(2)
    })

    it('должен бросать CatalogParseError без таблицы edu-programs-list', () => {
        // Дано: разметка без ожидаемой таблицы
        // Когда/Тогда: парсер сигнализирует об ошибке распознавания
        expect(() => parseProgramsCatalog('<main>Нет данных</main>', 2026)).toThrow(
            CatalogParseError
        )
    })

    it('должен бросать CatalogParseError, если в таблице нет программ', () => {
        // Дано: таблица с пустым tbody
        const html = '<table class="edu-programs-list"><tbody></tbody></table>'

        // Когда/Тогда: парсер сигнализирует об ошибке распознавания
        expect(() => parseProgramsCatalog(html, 2026)).toThrow(CatalogParseError)
    })
})
