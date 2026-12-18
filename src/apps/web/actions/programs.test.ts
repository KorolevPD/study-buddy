import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, authMock, revalidatePathMock, indexingMock } = vi.hoisted(() => ({
    prismaMock: {
        $transaction: vi.fn(),
        studyProgram: { upsert: vi.fn(), findUnique: vi.fn() },
        programDocument: { upsert: vi.fn() },
        user: { update: vi.fn() },
    },
    authMock: { getCurrentUser: vi.fn() },
    revalidatePathMock: vi.fn(),
    indexingMock: { indexProgramDocuments: vi.fn() },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/auth', () => authMock)
vi.mock('next/cache', () => ({ revalidatePath: revalidatePathMock }))
vi.mock('@/lib/rag/indexing', () => indexingMock)

import {
    downloadProgramDocumentsAction,
    importProgramsAction,
    updateProgramAction,
} from './programs'

const ADMIN = {
    id: 'admin1',
    email: 'admin@urfu.ru',
    name: 'Админ',
    role: 'ADMIN' as const,
    avatarUrl: null,
    groupId: null,
    programId: null,
    pointsBalance: 0,
}

const STUDENT = { ...ADMIN, id: 'stud1', role: 'STUDENT' as const }

const CATALOG_HTML = `
<table class="edu-programs-list">
  <tbody>
    <tr><td></td><td><a href="/ru/10591/">Алгоритмы искусственного интеллекта</a></td><td>09.03.01 Информатика и вычислительная техника</td></tr>
    <tr><td></td><td><a href="/ru/9795/">Информатика и вычислительная техника</a></td><td>09.03.01 Информатика и вычислительная техника</td></tr>
  </tbody>
</table>
`

const DOCUMENTS_HTML = `
<div id="documents-container">
  <div class="file-item"><a class="file-name" href="/media/documents/00109910.pdf">Аннотации модулей.pdf</a></div>
  <div class="file-item"><a class="file-name" href="/media/documents/00109910.pdf.sig">ЭЦП</a></div>
  <div class="file-item"><a class="file-name" href="/media/rpm/00106803.pdf">Адаптационный модуль.pdf</a></div>
  <div class="file-item"><a class="file-name" href="/media/rpm/00106803.pdf">Повтор ссылки</a></div>
</div>
`

function htmlResponse(html: string): Response {
    return { ok: true, status: 200, text: async () => html } as unknown as Response
}

function binaryResponse(headers: Record<string, string> = {}): Response {
    return {
        ok: true,
        status: 200,
        headers: new Headers(headers),
        arrayBuffer: async () => new ArrayBuffer(16),
    } as unknown as Response
}

beforeEach(() => {
    vi.clearAllMocks()
    authMock.getCurrentUser.mockResolvedValue(ADMIN)
    prismaMock.$transaction.mockResolvedValue([])
    prismaMock.studyProgram.upsert.mockResolvedValue({})
    prismaMock.programDocument.upsert.mockResolvedValue({})
    indexingMock.indexProgramDocuments.mockResolvedValue({
        documents: 2,
        indexed: 2,
        empty: 0,
        skipped: 0,
        failed: 0,
        chunks: 5,
    })
})

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('Импорт каталога программ', () => {
    it('не должен отдавать данные студенту', async () => {
        // Дано: пользователь со ролью STUDENT
        authMock.getCurrentUser.mockResolvedValue(STUDENT)
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)

        // Когда: он вызывает импорт напрямую
        const result = await importProgramsAction()

        // Тогда: доступ запрещён, сеть и БД не затронуты
        expect(result).toEqual({ ok: false, formError: 'Доступ запрещён' })
        expect(fetchMock).not.toHaveBeenCalled()
        expect(prismaMock.studyProgram.upsert).not.toHaveBeenCalled()
    })

    it('должен сохранять программы по urfuId и показывать количество', async () => {
        // Дано: админ и доступный каталог
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(htmlResponse(CATALOG_HTML))
        )

        // Когда: он нажимает «Загрузить список программ»
        const result = await importProgramsAction()

        // Тогда: обе программы сохранены через upsert по urfuId
        expect(result).toEqual({ ok: true, message: 'Загружено программ: 2' })
        expect(prismaMock.studyProgram.upsert).toHaveBeenCalledTimes(2)
        expect(prismaMock.studyProgram.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { urfuId: '10591' },
                create: expect.objectContaining({
                    urfuId: '10591',
                    directionCode: '09.03.01',
                    programName: 'Алгоритмы искусственного интеллекта',
                }),
            })
        )
    })

    it('должен обновлять записи по urfuId без дубликатов при повторном импорте', async () => {
        // Дано: каталог уже загружен один раз
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(htmlResponse(CATALOG_HTML))
        )
        await importProgramsAction()

        // Когда: админ нажимает кнопку повторно
        await importProgramsAction()

        // Тогда: каждый раз используется upsert по urfuId, а не создание новых записей
        expect(prismaMock.studyProgram.upsert).toHaveBeenCalledTimes(4)
        for (const call of prismaMock.studyProgram.upsert.mock.calls) {
            expect(call[0]).toHaveProperty('where.urfuId')
        }
    })

    it('должен сообщать об ошибке разметки и не менять сохранённые программы', async () => {
        // Дано: сайт отвечает без ожидаемой таблицы
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(htmlResponse('<main>Недоступно</main>'))
        )

        // Когда: админ запускает импорт
        const result = await importProgramsAction()

        // Тогда: понятная ошибка, запись в БД не выполняется
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toContain('распознать разметку')
        expect(prismaMock.studyProgram.upsert).not.toHaveBeenCalled()
    })

    it('должен сообщать об ошибке сети и не менять сохранённые программы', async () => {
        // Дано: каталог недоступен
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')))

        // Когда: админ запускает импорт
        const result = await importProgramsAction()

        // Тогда: ошибка загрузки, запись в БД не выполняется
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toContain('Не удалось загрузить каталог')
        expect(prismaMock.studyProgram.upsert).not.toHaveBeenCalled()
    })
})

describe('Скачивание документов программы', () => {
    const PROGRAM = {
        id: 'p1',
        urfuId: '10591',
        directionCode: '09.03.01',
        programName: 'Алгоритмы искусственного интеллекта',
        directionName: 'Информатика и вычислительная техника',
        year: 2026,
    }

    beforeEach(() => {
        prismaMock.studyProgram.findUnique.mockResolvedValue(PROGRAM)
        vi.stubGlobal(
            'fetch',
            vi.fn(async (input: unknown) => {
                const url = String(input)
                if (url.endsWith('/documents/2026/')) return htmlResponse(DOCUMENTS_HTML)
                return binaryResponse()
            }) as unknown as typeof fetch
        )
    })

    it('не должен скачивать документы для студента', async () => {
        // Дано: пользователь со ролью STUDENT
        authMock.getCurrentUser.mockResolvedValue(STUDENT)

        // Когда: он вызывает скачивание напрямую
        const result = await downloadProgramDocumentsAction('p1')

        // Тогда: доступ запрещён, документы не загружаются
        expect(result).toEqual({ ok: false, formError: 'Доступ запрещён' })
        expect(prismaMock.programDocument.upsert).not.toHaveBeenCalled()
    })

    it('должен сохранять только уникальные PDF без .sig в БД', async () => {
        // Дано: программа с документами (есть .sig и повтор ссылки)
        // Когда: админ скачивает документы
        const result = await downloadProgramDocumentsAction('p1')

        // Тогда: сохранены два уникальных PDF с байтами, размером и годом программы
        expect(result).toEqual({
            ok: true,
            message: 'Скачано документов: 2. Проиндексировано: 2.',
        })
        expect(prismaMock.programDocument.upsert).toHaveBeenCalledTimes(2)

        const savedPaths = prismaMock.programDocument.upsert.mock.calls.map(
            (call) => call[0].create.sourcePath
        )
        expect(new Set(savedPaths)).toEqual(
            new Set(['/media/documents/00109910.pdf', '/media/rpm/00106803.pdf'])
        )

        for (const call of prismaMock.programDocument.upsert.mock.calls) {
            expect(call[0]).toHaveProperty('where.programId_sourcePath')
            expect(call[0].create.data).toBeInstanceOf(Buffer)
            expect(call[0].create.sizeBytes).toBe(16)
            expect(call[0].create.year).toBe(2026)
            expect(call[0].update).toMatchObject({ sizeBytes: 16, year: 2026 })
            expect(call[0].update.data).toBeInstanceOf(Buffer)
        }
    })

    it('должен автоматически запускать индексацию PDF после скачивания', async () => {
        // Дано: программа с документами
        // Когда: админ скачивает документы
        await downloadProgramDocumentsAction('p1')

        // Тогда: индексация запускается автоматически для этой программы,
        // без отдельного ручного действия
        expect(indexingMock.indexProgramDocuments).toHaveBeenCalledTimes(1)
        expect(indexingMock.indexProgramDocuments).toHaveBeenCalledWith('p1')
    })

    it('должен сообщать, если индекс уже актуален при повторном скачивании', async () => {
        // Дано: PDF не изменились, все документы пропущены индексацией
        indexingMock.indexProgramDocuments.mockResolvedValue({
            documents: 2,
            indexed: 0,
            empty: 0,
            skipped: 2,
            failed: 0,
            chunks: 0,
        })

        // Когда: админ скачивает документы повторно
        const result = await downloadProgramDocumentsAction('p1')

        // Тогда: сообщение говорит, что индекс актуален
        expect(result).toEqual({
            ok: true,
            message: 'Скачано документов: 2. Индекс актуален.',
        })
    })

    it('должен сообщать об ошибках индексации и их причине, не отменяя скачанные документы', async () => {
        // Дано: эмбеддер не смог обработать часть документов
        indexingMock.indexProgramDocuments.mockResolvedValue({
            documents: 2,
            indexed: 1,
            empty: 0,
            skipped: 0,
            failed: 1,
            chunks: 3,
            lastError: 'GigaChat embeddings вернул 402: Payment Required',
        })

        // Когда: админ скачивает документы
        const result = await downloadProgramDocumentsAction('p1')

        // Тогда: скачивание успешно, но видно число ошибок индексации и причину
        expect(result).toEqual({
            ok: true,
            message:
                'Скачано документов: 2. Проиндексировано: 1, ошибок индексации: 1 (GigaChat embeddings вернул 402: Payment Required).',
        })
    })

    it('должен отдельно сообщать о PDF без текстового слоя', async () => {
        // Дано: два документа без текстового слоя (сканы), эмбеддинги не вызывались
        indexingMock.indexProgramDocuments.mockResolvedValue({
            documents: 2,
            indexed: 0,
            empty: 2,
            skipped: 0,
            failed: 0,
            chunks: 0,
        })

        // Когда: админ скачивает документы
        const result = await downloadProgramDocumentsAction('p1')

        // Тогда: они не выдаются за проиндексированные
        expect(result).toEqual({
            ok: true,
            message: 'Скачано документов: 2. Без текстового слоя: 2.',
        })
    })

    it('должен перезаписывать документы при повторном скачивании без удвоения', async () => {
        // Дано: документы программы уже скачаны один раз
        await downloadProgramDocumentsAction('p1')

        // Когда: админ запускает скачивание повторно
        await downloadProgramDocumentsAction('p1')

        // Тогда: те же записи обновляются через upsert по уникальному ключу
        expect(prismaMock.programDocument.upsert).toHaveBeenCalledTimes(4)
        for (const call of prismaMock.programDocument.upsert.mock.calls) {
            expect(call[0]).toHaveProperty('where.programId_sourcePath')
        }
        const uniqueKeys = prismaMock.programDocument.upsert.mock.calls.map((call) =>
            JSON.stringify(call[0].where.programId_sourcePath)
        )
        expect(new Set(uniqueKeys).size).toBe(2)
    })

    it('должен отклонять PDF больше 20 МБ и не сохранять его', async () => {
        // Дано: сервер УрФУ заявляет размер файла больше лимита
        vi.stubGlobal(
            'fetch',
            vi.fn(async (input: unknown) => {
                const url = String(input)
                if (url.endsWith('/documents/2026/')) return htmlResponse(DOCUMENTS_HTML)
                return binaryResponse({ 'content-length': String(21 * 1024 * 1024) })
            }) as unknown as typeof fetch
        )

        // Когда: админ запускает скачивание
        const result = await downloadProgramDocumentsAction('p1')

        // Тогда: понятная ошибка, файл в БД не записан
        expect(result.ok).toBe(false)
        if (result.ok) throw new Error('ожидалась ошибка')
        expect(result.formError).toBe(
            'Не удалось скачать документы программы. Попробуйте снова.'
        )
        expect(prismaMock.programDocument.upsert).not.toHaveBeenCalled()
    })

    it('должен сообщать, если программа не найдена', async () => {
        // Дано: программы с таким id нет
        prismaMock.studyProgram.findUnique.mockResolvedValue(null)

        // Когда: админ запускает скачивание
        const result = await downloadProgramDocumentsAction('missing')

        // Тогда: понятная ошибка, БД не затронута
        expect(result).toEqual({ ok: false, formError: 'Программа не найдена' })
        expect(prismaMock.programDocument.upsert).not.toHaveBeenCalled()
    })
})

describe('Выбор образовательной программы в профиле', () => {
    it('не должен сохранять выбор без авторизации', async () => {
        // Дано: сессии нет
        authMock.getCurrentUser.mockResolvedValue(null)

        // Когда: клиент вызывает действие напрямую
        const result = await updateProgramAction('p1')

        // Тогда: действие отклонено, БД не меняется
        expect(result).toEqual({ ok: false, formError: 'Требуется авторизация' })
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен сохранять существующую программу за пользователем', async () => {
        // Дано: авторизованный пользователь и существующая программа
        authMock.getCurrentUser.mockResolvedValue(STUDENT)
        prismaMock.studyProgram.findUnique.mockResolvedValue({ id: 'p1' })

        // Когда: он сохраняет выбор
        const result = await updateProgramAction('p1')

        // Тогда: programId записан в БД
        expect(result).toEqual({ ok: true, message: 'Специальность сохранена' })
        expect(prismaMock.user.update).toHaveBeenCalledWith({
            where: { id: 'stud1' },
            data: { programId: 'p1' },
        })
    })

    it('должен отклонять несуществующую программу', async () => {
        // Дано: авторизованный пользователь, но программы нет
        authMock.getCurrentUser.mockResolvedValue(STUDENT)
        prismaMock.studyProgram.findUnique.mockResolvedValue(null)

        // Когда: он сохраняет выбор
        const result = await updateProgramAction('missing')

        // Тогда: ошибка, в БД не пишем
        expect(result).toEqual({ ok: false, formError: 'Выбранная программа не найдена' })
        expect(prismaMock.user.update).not.toHaveBeenCalled()
    })

    it('должен сбрасывать выбор при null', async () => {
        // Дано: авторизованный пользователь с выбранной программой
        authMock.getCurrentUser.mockResolvedValue({ ...STUDENT, programId: 'p1' })

        // Когда: он сбрасывает выбор
        const result = await updateProgramAction(null)

        // Тогда: programId очищен, проверка существования не требуется
        expect(result).toEqual({ ok: true, message: 'Специальность сохранена' })
        expect(prismaMock.studyProgram.findUnique).not.toHaveBeenCalled()
        expect(prismaMock.user.update).toHaveBeenCalledWith({
            where: { id: 'stud1' },
            data: { programId: null },
        })
    })
})
