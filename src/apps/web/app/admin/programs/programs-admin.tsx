'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from '@workspace/ui/components/accordion'
import { Button } from '@workspace/ui/components/button'
import {
    downloadProgramDocumentsAction,
    importProgramsAction,
} from '@/actions/programs'

export interface ProgramDocumentView {
    id: string
    title: string
    /** Локальная ссылка на PDF или `null`, если файл ещё не сохранён в БД. */
    url: string | null
}

export interface ProgramView {
    id: string
    urfuId: string
    directionCode: string
    programName: string
    documents: ProgramDocumentView[]
}

interface Feedback {
    kind: 'ok' | 'error'
    text: string
}

function programLabel(program: ProgramView): string {
    return program.directionCode
        ? `(${program.directionCode}) ${program.programName}`
        : program.programName
}

interface ProgramsAdminProps {
    programs: ProgramView[]
}

export function ProgramsAdmin({ programs }: ProgramsAdminProps) {
    const router = useRouter()
    const [importFeedback, setImportFeedback] = useState<Feedback | null>(null)
    const [isImporting, setIsImporting] = useState(false)
    const [downloadingId, setDownloadingId] = useState<string | null>(null)
    const [programFeedback, setProgramFeedback] = useState<Record<string, Feedback>>({})

    async function handleImport() {
        setIsImporting(true)
        setImportFeedback(null)

        const result = await importProgramsAction()
        setIsImporting(false)

        if (!result.ok) {
            setImportFeedback({
                kind: 'error',
                text: result.formError ?? 'Не удалось загрузить программы',
            })
            return
        }

        setImportFeedback({
            kind: 'ok',
            text: result.message ?? 'Список программ загружен',
        })
        router.refresh()
    }

    async function handleDownload(program: ProgramView) {
        setDownloadingId(program.id)
        setProgramFeedback((previous) => {
            const next = { ...previous }
            delete next[program.id]
            return next
        })

        const result = await downloadProgramDocumentsAction(program.id)
        setDownloadingId(null)

        if (!result.ok) {
            setProgramFeedback((previous) => ({
                ...previous,
                [program.id]: {
                    kind: 'error',
                    text: result.formError ?? 'Не удалось скачать документы',
                },
            }))
            return
        }

        setProgramFeedback((previous) => ({
            ...previous,
            [program.id]: { kind: 'ok', text: result.message ?? 'Документы скачаны' },
        }))
        router.refresh()
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Button onClick={handleImport} disabled={isImporting}>
                    {isImporting ? 'Загрузка…' : 'Загрузить список программ'}
                </Button>
                <span className="text-sm text-muted-foreground">
                    Всего программ: {programs.length}
                </span>
            </div>

            {importFeedback ? (
                <Alert
                    variant={importFeedback.kind === 'error' ? 'destructive' : undefined}
                    className={
                        importFeedback.kind === 'error'
                            ? 'border-destructive/30 bg-destructive/10'
                            : undefined
                    }
                >
                    <AlertDescription>{importFeedback.text}</AlertDescription>
                </Alert>
            ) : null}

            {programs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    Программы ещё не загружены. Нажмите «Загрузить список программ».
                </p>
            ) : (
                <Accordion multiple>
                    {programs.map((program) => {
                        const feedback = programFeedback[program.id]
                        const isDownloading = downloadingId === program.id

                        return (
                            <AccordionItem key={program.id} value={program.id}>
                                <AccordionTrigger>
                                    <span>{programLabel(program)}</span>
                                </AccordionTrigger>
                                <AccordionContent>
                                    <div className="flex flex-col gap-3">
                                        {program.documents.length === 0 ? (
                                            <p className="text-sm text-muted-foreground">
                                                Документы не загружены
                                            </p>
                                        ) : (
                                            <ul className="flex list-disc flex-col gap-1 pl-5">
                                                {program.documents.map((document) => (
                                                    <li key={document.id}>
                                                        {document.url ? (
                                                            <a
                                                                href={document.url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                            >
                                                                {document.title}
                                                            </a>
                                                        ) : (
                                                            <span className="text-muted-foreground">
                                                                {document.title} — файл не
                                                                сохранён, скачайте заново
                                                            </span>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}

                                        {feedback ? (
                                            <Alert
                                                variant={
                                                    feedback.kind === 'error'
                                                        ? 'destructive'
                                                        : undefined
                                                }
                                                className={
                                                    feedback.kind === 'error'
                                                        ? 'border-destructive/30 bg-destructive/10'
                                                        : undefined
                                                }
                                            >
                                                <AlertDescription>
                                                    {feedback.text}
                                                </AlertDescription>
                                            </Alert>
                                        ) : null}

                                        <div>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => handleDownload(program)}
                                                disabled={isDownloading}
                                            >
                                                {isDownloading
                                                    ? 'Скачивание…'
                                                    : program.documents.length === 0
                                                      ? 'Скачать документы'
                                                      : 'Скачать заново'}
                                            </Button>
                                        </div>
                                    </div>
                                </AccordionContent>
                            </AccordionItem>
                        )
                    })}
                </Accordion>
            )}
        </div>
    )
}
