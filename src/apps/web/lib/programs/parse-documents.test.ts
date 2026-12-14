import { describe, expect, it } from 'vitest'
import { parseProgramDocuments } from './parse-documents'

const DOCUMENTS_HTML = `
<div id="documents-container">
  <div class="documents-group">
    <h3>Аннотация:</h3>
    <div class="file-with-signature">
      <div>
        <div class="file-item">
          <a href="/media/documents/00109910.pdf" class="file-img-href"></a>
          <a class="file-name" href="/media/documents/00109910.pdf">Аннотации модулей.pdf</a>
        </div>
      </div>
      <div>
        <div class="file-item">
          <a href="/media/documents/00109910.pdf.sig" class="file-img-href"></a>
          <a class="file-name" href="/media/documents/00109910.pdf.sig">ЭЦП</a>
        </div>
      </div>
    </div>
  </div>
  <div class="documents-group">
    <h3>Рабочие программы:</h3>
    <div class="file-item">
      <a class="file-name" href="/media/rpm/00106803.pdf">Адаптационный модуль.pdf</a>
    </div>
    <div class="file-item">
      <a class="file-name" href="/media/em/00106804.pdf">Алгоритмы и анализ сложности.pdf</a>
    </div>
  </div>
</div>
`

describe('Парсинг документов программы', () => {
    it('должен возвращать уникальные PDF без файлов .sig (ЭЦП)', () => {
        // Дано: страница с тремя PDF и подписью .sig
        // Когда: разбираем документы
        const documents = parseProgramDocuments(DOCUMENTS_HTML)

        // Тогда: .sig отброшен, PDF из documents/rpm/em сохранены
        expect(documents).toHaveLength(3)
        expect(documents.map((document) => document.sourcePath)).toEqual([
            '/media/documents/00109910.pdf',
            '/media/rpm/00106803.pdf',
            '/media/em/00106804.pdf',
        ])
        expect(documents.every((document) => !document.sourcePath.endsWith('.sig'))).toBe(true)
    })

    it('должен извлекать заголовок и id файла', () => {
        // Дано: страница документов
        // Когда: разбираем документы
        const documents = parseProgramDocuments(DOCUMENTS_HTML)

        // Тогда: у первого документа корректные заголовок и id файла
        expect(documents[0]).toEqual({
            sourcePath: '/media/documents/00109910.pdf',
            title: 'Аннотации модулей.pdf',
            fileId: '00109910',
        })
    })

    it('должен отбрасывать повторяющиеся ссылки', () => {
        // Дано: одна и та же ссылка встречается дважды
        const html = `
            <div class="file-item"><a class="file-name" href="/media/documents/00109910.pdf">Первый</a></div>
            <div class="file-item"><a class="file-name" href="/media/documents/00109910.pdf">Второй</a></div>
        `

        // Когда: разбираем документы
        const documents = parseProgramDocuments(html)

        // Тогда: каждая уникальная ссылка даёт ровно один документ
        expect(documents).toHaveLength(1)
        expect(documents[0]?.title).toBe('Первый')
    })

    it('должен возвращать пустой список, если документов нет', () => {
        // Дано: страница без файлов
        // Когда/Тогда: результат пустой
        expect(parseProgramDocuments('<div id="documents-container"></div>')).toEqual([])
    })
})
