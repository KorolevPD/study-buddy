import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { buttonVariants } from '@workspace/ui/components/button'
import { programDocumentUrl } from '@/lib/file-urls'
import { ProgramsAdmin, type ProgramView } from './programs-admin'

/** Заголовок вкладки: «Образовательные программы». */
export const metadata = { title: 'Образовательные программы' }

/**
 * Скачивание документов одной программы может занимать длительное время
 * (125–156 PDF). Увеличиваем лимит времени функции (Issue #54).
 */
export const maxDuration = 300

export default async function AdminProgramsPage() {
    await requireRole(['ADMIN'], '/admin/programs')

    const programs = await prisma.studyProgram.findMany({
        orderBy: [{ directionCode: 'asc' }, { programName: 'asc' }],
        include: {
            // Байты файлов не читаем: для списка достаточно метаданных.
            documents: {
                orderBy: { title: 'asc' },
                select: { id: true, title: true, sizeBytes: true },
            },
        },
    })

    const data: ProgramView[] = programs.map((program) => ({
        id: program.id,
        urfuId: program.urfuId,
        directionCode: program.directionCode,
        programName: program.programName,
        documents: program.documents.map((document) => ({
            id: document.id,
            title: document.title,
            // Записи без файла (до Issue #56) не показываем как рабочие ссылки.
            url: document.sizeBytes === null ? null : programDocumentUrl(document.id),
        })),
    }))

    return (
        <main className="mx-auto flex min-h-svh w-full max-w-4xl flex-col gap-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="font-heading text-3xl font-semibold tracking-tight">
                        Образовательные программы
                    </h1>
                    <p className="text-muted-foreground">
                        Загрузка каталога УрФУ и документов программ.
                    </p>
                </div>
                <Link
                    href="/admin"
                    className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                >
                    Назад в админку
                </Link>
            </div>

            <ProgramsAdmin programs={data} />
        </main>
    )
}
