'use server'

import { revalidatePath } from 'next/cache'
import { PROGRAM_DOCUMENT_MAX_SIZE_BYTES, type ActionResult } from '@workspace/lib'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { mapWithConcurrency } from '@/lib/programs/concurrency'
import { CatalogParseError, parseProgramsCatalog } from '@/lib/programs/parse-catalog'
import { parseProgramDocuments } from '@/lib/programs/parse-documents'
import {
    indexProgramDocuments,
    type ProgramIndexSummary,
} from '@/lib/rag/indexing'
import {
    URFU_CATALOG_URL,
    URFU_CATALOG_YEAR,
    programDocumentsUrl,
    resolveUrfuUrl,
} from '@/lib/programs/urfu'

const ADMIN_ONLY_ERROR = 'Доступ запрещён'
const CATALOG_FETCH_ERROR =
    'Не удалось загрузить каталог УрФУ. Проверьте соединение и попробуйте снова.'
const CATALOG_PARSE_ERROR =
    'Не удалось распознать разметку каталога программ. Ранее сохранённые программы не изменены.'
const DOCUMENTS_FETCH_ERROR =
    'Не удалось загрузить страницу документов программы. Попробуйте снова.'
const DOCUMENTS_DOWNLOAD_ERROR = 'Не удалось скачать документы программы. Попробуйте снова.'
const PROGRAM_NOT_FOUND_ERROR = 'Программа не найдена'
const PROGRAM_SELECT_ERROR = 'Выбранная программа не найдена'

/** Сколько PDF качаем одновременно: компромисс между скоростью и лимитами. */
const DOWNLOAD_CONCURRENCY = 6

async function requireAdmin(): Promise<boolean> {
    const user = await getCurrentUser()
    return Boolean(user && user.role === 'ADMIN')
}

/**
 * Загружает каталог образовательных программ УрФУ и сохраняет его в БД.
 * Идемпотентно: программы обновляются по `urfuId`, дубликаты не появляются.
 * При ошибке сети или разметки ранее сохранённые программы не меняются.
 */
export async function importProgramsAction(): Promise<ActionResult> {
    if (!(await requireAdmin())) {
        return { ok: false, formError: ADMIN_ONLY_ERROR }
    }

    let html: string
    try {
        const response = await fetch(URFU_CATALOG_URL, { cache: 'no-store' })
        if (!response.ok) {
            return { ok: false, formError: CATALOG_FETCH_ERROR }
        }
        html = await response.text()
    } catch {
        return { ok: false, formError: CATALOG_FETCH_ERROR }
    }

    let programs
    try {
        programs = parseProgramsCatalog(html, URFU_CATALOG_YEAR)
    } catch (error) {
        if (error instanceof CatalogParseError) {
            return { ok: false, formError: CATALOG_PARSE_ERROR }
        }
        throw error
    }

    await prisma.$transaction(
        programs.map((program) =>
            prisma.studyProgram.upsert({
                where: { urfuId: program.urfuId },
                create: {
                    urfuId: program.urfuId,
                    directionCode: program.directionCode,
                    programName: program.programName,
                    directionName: program.directionName,
                    year: program.year,
                },
                update: {
                    directionCode: program.directionCode,
                    programName: program.programName,
                    directionName: program.directionName,
                    year: program.year,
                },
            })
        )
    )

    revalidatePath('/admin/programs')
    revalidatePath('/profile')

    return { ok: true, message: `Загружено программ: ${programs.length}` }
}

/**
 * Скачивает PDF одной программы со страницы документов УрФУ в БД и сохраняет
 * список документов. `.sig` пропускаются, повторные ссылки схлопываются,
 * повторный запуск перезаписывает файлы и записи без удвоения количества.
 */
export async function downloadProgramDocumentsAction(programId: unknown): Promise<ActionResult> {
    if (!(await requireAdmin())) {
        return { ok: false, formError: ADMIN_ONLY_ERROR }
    }

    if (typeof programId !== 'string' || programId.length === 0) {
        return { ok: false, formError: PROGRAM_NOT_FOUND_ERROR }
    }

    const program = await prisma.studyProgram.findUnique({ where: { id: programId } })
    if (!program) {
        return { ok: false, formError: PROGRAM_NOT_FOUND_ERROR }
    }

    let documentsHtml: string
    try {
        const response = await fetch(programDocumentsUrl(program.urfuId, program.year), {
            cache: 'no-store',
        })
        if (!response.ok) {
            return { ok: false, formError: DOCUMENTS_FETCH_ERROR }
        }
        documentsHtml = await response.text()
    } catch {
        return { ok: false, formError: DOCUMENTS_FETCH_ERROR }
    }

    const documents = parseProgramDocuments(documentsHtml)
    if (documents.length === 0) {
        revalidatePath('/admin/programs')
        return { ok: true, message: 'На странице программы не найдено документов' }
    }

    try {
        await mapWithConcurrency(documents, DOWNLOAD_CONCURRENCY, async (document) => {
            const response = await fetch(resolveUrfuUrl(document.sourcePath), {
                cache: 'no-store',
            })
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`)
            }

            // Проверяем заявленный размер до чтения тела, чтобы не держать большой файл в памяти.
            const declaredLength = Number(response.headers.get('content-length'))
            if (
                Number.isFinite(declaredLength) &&
                declaredLength > PROGRAM_DOCUMENT_MAX_SIZE_BYTES
            ) {
                throw new Error('PDF больше допустимого размера')
            }

            const bytes = Buffer.from(await response.arrayBuffer())
            if (bytes.byteLength > PROGRAM_DOCUMENT_MAX_SIZE_BYTES) {
                throw new Error('PDF больше допустимого размера')
            }

            await prisma.programDocument.upsert({
                where: {
                    programId_sourcePath: {
                        programId: program.id,
                        sourcePath: document.sourcePath,
                    },
                },
                create: {
                    programId: program.id,
                    title: document.title,
                    sourcePath: document.sourcePath,
                    year: program.year,
                    sizeBytes: bytes.byteLength,
                    data: bytes,
                },
                update: {
                    title: document.title,
                    year: program.year,
                    sizeBytes: bytes.byteLength,
                    data: bytes,
                },
            })
        })
    } catch {
        return { ok: false, formError: DOCUMENTS_DOWNLOAD_ERROR }
    }

    // Автоматическая индексация всех сохранённых PDF программы (Issue #69):
    // без отдельного ручного запуска. Неизменившиеся файлы пропускаются по хешу.
    let indexSummary: ProgramIndexSummary | null = null
    try {
        indexSummary = await indexProgramDocuments(program.id)
    } catch {
        indexSummary = null
    }

    revalidatePath('/admin/programs')

    return { ok: true, message: programDocumentsDownloadedMessage(documents.length, indexSummary) }
}

function programDocumentsDownloadedMessage(
    documentsCount: number,
    summary: ProgramIndexSummary | null
): string {
    const base = `Скачано документов: ${documentsCount}`
    if (!summary) return `${base}. Индексация не выполнена.`

    const parts: string[] = []
    if (summary.indexed > 0) {
        parts.push(`Проиндексировано: ${summary.indexed}`)
    }
    if (summary.empty > 0) {
        parts.push(`без текстового слоя: ${summary.empty}`)
    }
    if (summary.failed > 0) {
        const reason = summary.lastError ? ` (${summary.lastError})` : ''
        parts.push(`ошибок индексации: ${summary.failed}${reason}`)
    }

    if (parts.length === 0) {
        return summary.skipped > 0
            ? `${base}. Индекс актуален.`
            : `${base}. Индексация не выполнена.`
    }

    const details = parts.join(', ')
    return `${base}. ${details[0]?.toUpperCase() ?? ''}${details.slice(1)}.`
}

/**
 * Сохраняет выбранную образовательную программу в профиле пользователя.
 * `null` сбрасывает выбор. Убеждается, что программа существует.
 */
export async function updateProgramAction(programId: unknown): Promise<ActionResult> {
    const user = await getCurrentUser()
    if (!user) {
        return { ok: false, formError: 'Требуется авторизация' }
    }

    if (programId !== null && (typeof programId !== 'string' || programId.length === 0)) {
        return { ok: false, formError: PROGRAM_SELECT_ERROR }
    }

    if (typeof programId === 'string') {
        const program = await prisma.studyProgram.findUnique({
            where: { id: programId },
            select: { id: true },
        })
        if (!program) {
            return { ok: false, formError: PROGRAM_SELECT_ERROR }
        }
    }

    await prisma.user.update({
        where: { id: user.id },
        data: { programId: typeof programId === 'string' ? programId : null },
    })

    revalidatePath('/profile')

    return { ok: true, message: 'Специальность сохранена' }
}
